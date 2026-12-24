using Hisraa.Modules.Modules.Audit.Domain;
using Hisraa.SharedKernel.Results;
using Microsoft.EntityFrameworkCore;

namespace Hisraa.Modules.Modules.Academic.Application;

/// <summary>
/// Eliminación de estructura académica. Solo se permite borrar elementos sin datos dependientes:
/// el historial académico (matrículas, asistencia, calificaciones) nunca se borra en cascada.
/// </summary>
internal sealed partial class AcademicStructureService
{
    public async Task<Result<Guid>> DeleteAcademicYearAsync(
        Guid actorUserId,
        Guid academicYearId,
        CancellationToken cancellationToken = default)
    {
        var scope = tenantContextAccessor.Current;
        if (scope.TenantId is null)
        {
            return Result.Failure<Guid>(Error.Forbidden("Tenant.NotResolved", "No existe un contexto institucional activo."));
        }

        var tenantId = scope.TenantId.Value;
        // Misma serialización que las demás escrituras académicas: ninguna fila dependiente
        // puede aparecer entre la verificación y el borrado (evita un 500 por la FK restrictiva).
        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);
        await dbContext.LockCommercialTenantAsync(tenantId, cancellationToken);
        var year = await dbContext.AcademicYears
            .SingleOrDefaultAsync(y => y.TenantId == tenantId && y.Id == academicYearId, cancellationToken);
        if (year is null)
        {
            return Result.Failure<Guid>(Error.NotFound("AcademicYear.NotFound", "El año escolar no existe en esta institución."));
        }

        var blockers = new List<string>();
        if (await dbContext.SchoolSections.AnyAsync(s => s.TenantId == tenantId && s.AcademicYearId == year.Id, cancellationToken))
        {
            blockers.Add("secciones");
        }
        if (await dbContext.AcademicPeriods.AnyAsync(p => p.TenantId == tenantId && p.AcademicYearId == year.Id, cancellationToken))
        {
            blockers.Add("periodos de evaluación");
        }
        if (await dbContext.StudentEnrollments.AnyAsync(e => e.TenantId == tenantId && e.AcademicYearId == year.Id, cancellationToken))
        {
            blockers.Add("matrículas");
        }
        if (await dbContext.TeacherAssignments.AnyAsync(a => a.TenantId == tenantId && a.AcademicYearId == year.Id && a.SectionId != null, cancellationToken))
        {
            blockers.Add("asignaciones docentes");
        }
        if (await dbContext.TeacherAssignments.AnyAsync(a => a.TenantId == tenantId && a.AcademicYearId == year.Id && a.TechnicalGroupId != null, cancellationToken))
        {
            blockers.Add(TechnicalClassesBlocker);
        }
        if (await dbContext.EvaluationPolicyVersions.AnyAsync(p => p.TenantId == tenantId && p.AcademicYearId == year.Id, cancellationToken))
        {
            blockers.Add("políticas de evaluación");
        }

        if (blockers.Count > 0)
        {
            return Result.Failure<Guid>(Error.Conflict(
                "AcademicYear.HasDependencies",
                $"No se puede eliminar el año escolar '{year.Name}' porque tiene {JoinSpanish(blockers)}. " +
                "Si el año ya terminó, ciérrelo en lugar de eliminarlo; si fue un error, elimine primero sus secciones y periodos."));
        }

        dbContext.AcademicYears.Remove(year);
        AddDeleteAudit(actorUserId, tenantId, "academic.year_deleted", "AcademicYear", year.Id,
            $"Año escolar '{year.Name}' ({year.Code}) eliminado.");
        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return Result.Success(year.Id);
    }

    public async Task<Result<Guid>> DeleteGradeLevelAsync(
        Guid actorUserId,
        Guid gradeLevelId,
        CancellationToken cancellationToken = default)
    {
        var scope = tenantContextAccessor.Current;
        if (scope.TenantId is null)
        {
            return Result.Failure<Guid>(Error.Forbidden("Tenant.NotResolved", "No existe un contexto institucional activo."));
        }

        var tenantId = scope.TenantId.Value;
        // Misma serialización que las demás escrituras académicas: ninguna fila dependiente
        // puede aparecer entre la verificación y el borrado (evita un 500 por la FK restrictiva).
        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);
        await dbContext.LockCommercialTenantAsync(tenantId, cancellationToken);
        var grade = await dbContext.GradeLevels
            .SingleOrDefaultAsync(g => g.TenantId == tenantId && g.Id == gradeLevelId, cancellationToken);
        if (grade is null)
        {
            return Result.Failure<Guid>(Error.NotFound("GradeLevel.NotFound", "El grado no existe en esta institución."));
        }

        var sectionsCount = await dbContext.SchoolSections
            .CountAsync(s => s.TenantId == tenantId && s.GradeLevelId == grade.Id, cancellationToken);
        if (sectionsCount > 0)
        {
            return Result.Failure<Guid>(Error.Conflict(
                "GradeLevel.HasSections",
                $"No se puede eliminar el grado '{grade.DisplayName}' porque tiene {sectionsCount} sección(es). " +
                "Elimine primero sus secciones."));
        }

        // Las clases técnicas del grado solo existen mientras tengan docente: basta con retirarlos en Carga docente.
        if (await dbContext.TechnicalGroups.AnyAsync(g => g.TenantId == tenantId && g.GradeLevelId == grade.Id, cancellationToken))
        {
            return Result.Failure<Guid>(Error.Conflict(
                "GradeLevel.HasTechnicalClasses",
                $"No se puede eliminar el grado '{grade.DisplayName}' porque tiene docentes asignados en sus técnicas. " +
                "Retírelos primero en Carga docente → Técnicas (requiere el módulo de técnicas activo)."));
        }

        dbContext.GradeLevels.Remove(grade);
        AddDeleteAudit(actorUserId, tenantId, "academic.grade_level_deleted", "GradeLevel", grade.Id,
            $"Grado '{grade.DisplayName}' ({grade.Code}) eliminado.");
        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return Result.Success(grade.Id);
    }

    public async Task<Result<Guid>> DeleteSectionAsync(
        Guid actorUserId,
        Guid sectionId,
        CancellationToken cancellationToken = default)
    {
        var scope = tenantContextAccessor.Current;
        if (scope.TenantId is null)
        {
            return Result.Failure<Guid>(Error.Forbidden("Tenant.NotResolved", "No existe un contexto institucional activo."));
        }

        var tenantId = scope.TenantId.Value;
        // Misma serialización que las demás escrituras académicas: ninguna fila dependiente
        // puede aparecer entre la verificación y el borrado (evita un 500 por la FK restrictiva).
        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);
        await dbContext.LockCommercialTenantAsync(tenantId, cancellationToken);
        var section = await dbContext.SchoolSections
            .SingleOrDefaultAsync(s => s.TenantId == tenantId && s.Id == sectionId, cancellationToken);
        if (section is null)
        {
            return Result.Failure<Guid>(Error.NotFound("Section.NotFound", "La sección no existe en esta institución."));
        }

        var blockers = new List<string>();
        if (await dbContext.StudentEnrollments.AnyAsync(e => e.TenantId == tenantId && e.SectionId == section.Id, cancellationToken))
        {
            blockers.Add("matrículas");
        }
        if (await dbContext.TeacherAssignments.AnyAsync(a => a.TenantId == tenantId && a.SectionId == section.Id, cancellationToken))
        {
            blockers.Add("asignaciones docentes");
        }
        if (await dbContext.AttendanceRecords.AnyAsync(a => a.TenantId == tenantId && a.SectionId == section.Id, cancellationToken) ||
            await dbContext.CourseAttendanceRecords.AnyAsync(a => a.TenantId == tenantId && a.SectionId == section.Id, cancellationToken))
        {
            blockers.Add("registros de asistencia");
        }
        if (await dbContext.GradePeriodPublications.AnyAsync(p => p.TenantId == tenantId && p.SectionId == section.Id, cancellationToken) ||
            await dbContext.SectionFinalReviews.AnyAsync(r => r.TenantId == tenantId && r.SectionId == section.Id, cancellationToken))
        {
            blockers.Add("calificaciones");
        }

        if (blockers.Count > 0)
        {
            return Result.Failure<Guid>(Error.Conflict(
                "Section.HasDependencies",
                $"No se puede eliminar la sección '{section.Code}' porque tiene {JoinSpanish(blockers)}. " +
                "El historial académico se conserva; si la sección ya no se usa, déjela sin cambios o cierre el año escolar."));
        }

        // El tutor es configuración de la propia sección: se retira junto con ella.
        var tutors = await dbContext.SectionTutorAssignments
            .Where(t => t.TenantId == tenantId && t.SectionId == section.Id)
            .ToListAsync(cancellationToken);
        dbContext.SectionTutorAssignments.RemoveRange(tutors);
        dbContext.SchoolSections.Remove(section);
        AddDeleteAudit(actorUserId, tenantId, "academic.section_deleted", "SchoolSection", section.Id,
            $"Sección '{section.Code}' eliminada.");
        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return Result.Success(section.Id);
    }

    public async Task<Result<Guid>> DeleteSubjectAsync(
        Guid actorUserId,
        Guid subjectId,
        CancellationToken cancellationToken = default)
    {
        var scope = tenantContextAccessor.Current;
        if (scope.TenantId is null)
        {
            return Result.Failure<Guid>(Error.Forbidden("Tenant.NotResolved", "No existe un contexto institucional activo."));
        }

        var tenantId = scope.TenantId.Value;
        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);
        await dbContext.LockCommercialTenantAsync(tenantId, cancellationToken);
        var subject = await dbContext.Subjects
            .SingleOrDefaultAsync(s => s.TenantId == tenantId && s.Id == subjectId, cancellationToken);
        if (subject is null)
        {
            return Result.Failure<Guid>(Error.NotFound("Subject.NotFound", "La materia no existe en esta institución."));
        }

        var blockers = new List<string>();
        if (await dbContext.TeacherAssignments.AnyAsync(a => a.TenantId == tenantId && a.SubjectId == subject.Id && a.SectionId != null, cancellationToken))
        {
            blockers.Add("asignaciones docentes");
        }
        if (await dbContext.TeacherAssignments.AnyAsync(a => a.TenantId == tenantId && a.SubjectId == subject.Id && a.TechnicalGroupId != null, cancellationToken))
        {
            blockers.Add(TechnicalClassesBlocker);
        }
        if (await dbContext.GradeEntries.AnyAsync(g => g.TenantId == tenantId && g.SubjectId == subject.Id, cancellationToken))
        {
            blockers.Add("calificaciones");
        }

        if (blockers.Count > 0)
        {
            return Result.Failure<Guid>(Error.Conflict(
                "Subject.HasDependencies",
                $"No se puede eliminar la materia '{subject.Name}' porque tiene {JoinSpanish(blockers)}. " +
                "Retira primero sus asignaciones en Carga docente; si ya tiene calificaciones, el historial se conserva."));
        }

        dbContext.Subjects.Remove(subject);
        AddDeleteAudit(actorUserId, tenantId, "academic.subject_deleted", "Subject", subject.Id,
            $"Materia '{subject.Name}' eliminada.");
        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return Result.Success(subject.Id);
    }

    public async Task<Result<Guid>> DeleteTeacherAssignmentAsync(
        Guid actorUserId,
        Guid teacherAssignmentId,
        CancellationToken cancellationToken = default)
    {
        var scope = tenantContextAccessor.Current;
        if (scope.TenantId is null)
        {
            return Result.Failure<Guid>(Error.Forbidden("Tenant.NotResolved", "No existe un contexto institucional activo."));
        }

        var tenantId = scope.TenantId.Value;
        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);
        await dbContext.LockCommercialTenantAsync(tenantId, cancellationToken);
        var assignment = await dbContext.TeacherAssignments
            .SingleOrDefaultAsync(a => a.TenantId == tenantId && a.Id == teacherAssignmentId, cancellationToken);
        if (assignment is null)
        {
            return Result.Failure<Guid>(Error.NotFound("TeacherAssignment.NotFound", "La asignación no existe en esta institución."));
        }

        var blockers = new List<string>();
        if (await dbContext.CourseAttendanceRecords.AnyAsync(a => a.TenantId == tenantId && a.TeacherAssignmentId == assignment.Id, cancellationToken))
        {
            blockers.Add("asistencia registrada");
        }
        if (await dbContext.GradeEntries.AnyAsync(g => g.TenantId == tenantId && g.TeacherAssignmentId == assignment.Id, cancellationToken) ||
            await dbContext.GradePeriodPublications.AnyAsync(p => p.TenantId == tenantId && p.TeacherAssignmentId == assignment.Id, cancellationToken))
        {
            blockers.Add("calificaciones");
        }

        if (blockers.Count > 0)
        {
            return Result.Failure<Guid>(Error.Conflict(
                "TeacherAssignment.HasRecords",
                $"No se puede retirar esta materia porque ya tiene {JoinSpanish(blockers)}. " +
                "El historial del docente se conserva para no perder la asistencia ni las notas."));
        }

        dbContext.TeacherAssignments.Remove(assignment);
        if (assignment.TechnicalGroupId is { } groupId &&
            !await dbContext.TeacherAssignments.AnyAsync(
                a => a.TenantId == tenantId && a.TechnicalGroupId == groupId && a.Id != assignment.Id, cancellationToken))
        {
            // Sin docentes el grupo no representa ninguna clase; se vuelve a crear con la próxima asignación.
            var group = await dbContext.TechnicalGroups.SingleAsync(g => g.TenantId == tenantId && g.Id == groupId, cancellationToken);
            dbContext.TechnicalGroups.Remove(group);
        }

        AddDeleteAudit(actorUserId, tenantId, "academic.teacher_assignment_deleted", "TeacherAssignment", assignment.Id,
            "Materia retirada de la carga docente.");
        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return Result.Success(assignment.Id);
    }

    // Con el módulo de técnicas apagado estas clases no se ven: el mensaje debe decir qué bloquea y dónde se retira.
    private const string TechnicalClassesBlocker = "docentes en clases técnicas (se retiran con el módulo de técnicas activo)";

    private void AddDeleteAudit(Guid actorUserId, Guid tenantId, string action, string resourceType, Guid resourceId, string summary)
    {
        var scope = tenantContextAccessor.Current;
        dbContext.AuditLogs.Add(AuditLogEntry.Create(
            tenantId: tenantId,
            actorUserId: actorUserId,
            actorAccessType: scope.AccessType.ToString(),
            supportAccessGrantId: scope.SupportAccessGrantId,
            action: action,
            resourceType: resourceType,
            resourceId: resourceId.ToString(),
            summary: summary));
    }

    private static string JoinSpanish(List<string> items) => items.Count switch
    {
        1 => items[0],
        _ => string.Join(", ", items.Take(items.Count - 1)) + " y " + items[^1]
    };
}

using Hisraa.Modules.Modules.Academic.Contracts;
using Hisraa.Modules.Modules.Academic.Domain;
using Hisraa.Modules.Modules.Audit.Domain;
using Hisraa.SharedKernel.Results;
using Microsoft.EntityFrameworkCore;

namespace Hisraa.Modules.Modules.Academic.Application;

internal sealed partial class AcademicStructureService
{
    public async Task<Result<GradeLevelDto>> UpdateGradeLevelAsync(
        Guid actorUserId,
        Guid gradeLevelId,
        UpdateGradeLevelCommand command,
        CancellationToken cancellationToken = default)
    {
        var scope = tenantContextAccessor.Current;
        if (scope.TenantId is null)
        {
            return Result.Failure<GradeLevelDto>(Error.Forbidden("Tenant.NotResolved", "No existe un contexto institucional activo."));
        }

        if (!Enum.TryParse<EducationalStage>(command.Stage, ignoreCase: true, out var stage))
        {
            return Result.Failure<GradeLevelDto>(Error.Validation("GradeLevel.InvalidStage", "Nivel educativo inválido."));
        }

        var cycle = Enum.TryParse<EducationalCycle>(command.Cycle, ignoreCase: true, out var parsedCycle)
            ? parsedCycle
            : EducationalCycle.FirstCycle;
        var modality = Enum.TryParse<SecondaryModality>(command.Modality, ignoreCase: true, out var parsedModality)
            ? parsedModality
            : SecondaryModality.General;

        var tenantId = scope.TenantId.Value;
        var grade = await dbContext.GradeLevels
            .SingleOrDefaultAsync(g => g.TenantId == tenantId && g.Id == gradeLevelId, cancellationToken);

        if (grade is null)
        {
            return Result.Failure<GradeLevelDto>(Error.NotFound("GradeLevel.NotFound", "El grado no existe en esta institución."));
        }

        var normalizedCode = command.Code.Trim().ToUpperInvariant();
        var duplicateCode = await dbContext.GradeLevels
            .AsNoTracking()
            .AnyAsync(g => g.TenantId == tenantId && g.Id != gradeLevelId && g.Code == normalizedCode, cancellationToken);

        if (duplicateCode)
        {
            return Result.Failure<GradeLevelDto>(Error.Conflict("GradeLevel.DuplicateCode", $"Ya existe otro grado con el código '{normalizedCode}'."));
        }

        var updateResult = grade.Update(stage, command.OfficialGradeNumber, normalizedCode, command.DisplayName, cycle, modality);
        if (updateResult.IsFailure)
        {
            return Result.Failure<GradeLevelDto>(updateResult.Error);
        }

        dbContext.AuditLogs.Add(AuditLogEntry.Create(
            tenantId: tenantId,
            actorUserId: actorUserId,
            actorAccessType: scope.AccessType.ToString(),
            supportAccessGrantId: scope.SupportAccessGrantId,
            action: "academic.grade_level_updated",
            resourceType: "GradeLevel",
            resourceId: grade.Id.ToString(),
            summary: $"Grado '{grade.DisplayName}' ({grade.Code}) actualizado."));

        await dbContext.SaveChangesAsync(cancellationToken);

        var sectionsCount = await dbContext.SchoolSections
            .AsNoTracking()
            .CountAsync(s => s.TenantId == tenantId && s.GradeLevelId == grade.Id, cancellationToken);

        return Result.Success(new GradeLevelDto(
            grade.Id,
            grade.Stage.ToString(),
            grade.OfficialGradeNumber,
            grade.Code,
            grade.DisplayName,
            sectionsCount,
            grade.CreatedAtUtc,
            grade.Cycle.ToString(),
            grade.Modality.ToString()));
    }

    public async Task<Result<SchoolSectionDto>> UpdateSectionAsync(
        Guid actorUserId,
        Guid sectionId,
        UpdateSchoolSectionCommand command,
        CancellationToken cancellationToken = default)
    {
        var scope = tenantContextAccessor.Current;
        if (scope.TenantId is null)
        {
            return Result.Failure<SchoolSectionDto>(Error.Forbidden("Tenant.NotResolved", "No existe un contexto institucional activo."));
        }

        if (!Enum.TryParse<SchoolShift>(command.Shift, ignoreCase: true, out var shift))
        {
            return Result.Failure<SchoolSectionDto>(Error.Validation("Section.InvalidShift", "Tanda inválida. Valores permitidos: Morning, Afternoon, FullDay."));
        }

        var tenantId = scope.TenantId.Value;
        var section = await dbContext.SchoolSections
            .SingleOrDefaultAsync(s => s.TenantId == tenantId && s.Id == sectionId, cancellationToken);

        if (section is null)
        {
            return Result.Failure<SchoolSectionDto>(Error.NotFound("Section.NotFound", "La sección no existe en esta institución."));
        }

        var normalizedCode = command.Code.Trim().ToUpperInvariant();
        var duplicate = await dbContext.SchoolSections
            .AsNoTracking()
            .AnyAsync(
                s => s.TenantId == tenantId &&
                     s.Id != sectionId &&
                     s.AcademicYearId == section.AcademicYearId &&
                     s.GradeLevelId == section.GradeLevelId &&
                     s.Code == normalizedCode,
                cancellationToken);

        if (duplicate)
        {
            return Result.Failure<SchoolSectionDto>(Error.Conflict("Section.DuplicateCode", $"Ya existe otra sección '{normalizedCode}' en este grado y año escolar."));
        }

        var updateResult = section.Update(normalizedCode, shift, command.Capacity);
        if (updateResult.IsFailure)
        {
            return Result.Failure<SchoolSectionDto>(updateResult.Error);
        }

        dbContext.AuditLogs.Add(AuditLogEntry.Create(
            tenantId: tenantId,
            actorUserId: actorUserId,
            actorAccessType: scope.AccessType.ToString(),
            supportAccessGrantId: scope.SupportAccessGrantId,
            action: "academic.section_updated",
            resourceType: "SchoolSection",
            resourceId: section.Id.ToString(),
            summary: $"Sección '{section.Code}' actualizada (tanda {section.Shift}, cupo {section.Capacity})."));

        await dbContext.SaveChangesAsync(cancellationToken);

        var refreshed = (await ListSectionsAsync(section.AcademicYearId, section.GradeLevelId, cancellationToken))
            .FirstOrDefault(s => s.Id == section.Id);

        return Result.Success(refreshed!);
    }

    public async Task<Result<SubjectDto>> UpdateSubjectAsync(
        Guid actorUserId,
        Guid subjectId,
        UpdateSubjectCommand command,
        CancellationToken cancellationToken = default)
    {
        var scope = tenantContextAccessor.Current;
        if (scope.TenantId is null)
        {
            return Result.Failure<SubjectDto>(Error.Forbidden("Tenant.NotResolved", "No existe un contexto institucional activo."));
        }

        var tenantId = scope.TenantId.Value;
        var subject = await dbContext.Subjects
            .SingleOrDefaultAsync(s => s.TenantId == tenantId && s.Id == subjectId, cancellationToken);

        if (subject is null)
        {
            return Result.Failure<SubjectDto>(Error.NotFound("Subject.NotFound", "La materia no existe en esta institución."));
        }

        var normalizedCode = command.Code.Trim().ToUpperInvariant();
        var duplicate = await dbContext.Subjects
            .AsNoTracking()
            .AnyAsync(s => s.TenantId == tenantId && s.Id != subjectId && s.Code == normalizedCode, cancellationToken);

        if (duplicate)
        {
            return Result.Failure<SubjectDto>(Error.Conflict("Subject.DuplicateCode", $"Ya existe otra materia con el código '{normalizedCode}'."));
        }

        var updateResult = subject.Update(normalizedCode, command.Name, command.IsTechnical);
        if (updateResult.IsFailure)
        {
            return Result.Failure<SubjectDto>(updateResult.Error);
        }

        dbContext.AuditLogs.Add(AuditLogEntry.Create(
            tenantId: tenantId,
            actorUserId: actorUserId,
            actorAccessType: scope.AccessType.ToString(),
            supportAccessGrantId: scope.SupportAccessGrantId,
            action: "academic.subject_updated",
            resourceType: "Subject",
            resourceId: subject.Id.ToString(),
            summary: $"Materia '{subject.Name}' ({subject.Code}) actualizada."));

        await dbContext.SaveChangesAsync(cancellationToken);

        var assignedCount = await dbContext.TeacherAssignments
            .AsNoTracking()
            .CountAsync(a => a.TenantId == tenantId && a.SubjectId == subject.Id && a.SectionId != null, cancellationToken);

        return Result.Success(new SubjectDto(subject.Id, subject.Code, subject.Name, assignedCount, subject.CreatedAtUtc, subject.IsTechnical));
    }
}

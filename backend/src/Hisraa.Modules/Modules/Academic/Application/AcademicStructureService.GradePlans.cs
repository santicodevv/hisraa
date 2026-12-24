using Hisraa.Modules.Modules.Academic.Contracts;
using Hisraa.Modules.Modules.Academic.Domain;
using Hisraa.Modules.Modules.Audit.Domain;
using Hisraa.Modules.Modules.Enrollments.Domain;
using Hisraa.SharedKernel.Results;
using Hisraa.SharedKernel.Tenancy;
using Microsoft.EntityFrameworkCore;

namespace Hisraa.Modules.Modules.Academic.Application;

internal sealed partial class AcademicStructureService
{
    private const int MaxGradePlanSubjects = 60;
    private const int MaxTeacherLoadPageSize = 50;
    private static readonly string[] TeacherLoadStatuses = ["all", "incomplete", "complete"];

    public async Task<IReadOnlyList<GradePlanDto>> ListGradePlansAsync(CancellationToken cancellationToken = default)
    {
        var tenantId = tenantContextAccessor.Current.TenantId;
        if (tenantId is null)
        {
            return [];
        }

        var grades = await dbContext.GradeLevels.AsNoTracking()
            .Where(g => g.TenantId == tenantId.Value)
            .OrderBy(g => g.Stage).ThenBy(g => g.OfficialGradeNumber).ThenBy(g => g.Code)
            .Select(g => new
            {
                g.Id,
                g.DisplayName,
                Sections = dbContext.SchoolSections.Count(s => s.TenantId == g.TenantId && s.GradeLevelId == g.Id)
            })
            .ToListAsync(cancellationToken);

        var plan = (await dbContext.GradeLevelSubjects.AsNoTracking()
                .Where(p => p.TenantId == tenantId.Value)
                .Select(p => new { p.GradeLevelId, p.SubjectId })
                .ToListAsync(cancellationToken))
            .ToLookup(p => p.GradeLevelId, p => p.SubjectId);

        return grades
            .Select(g => new GradePlanDto(g.Id, g.DisplayName, g.Sections, plan[g.Id].ToList()))
            .ToList();
    }

    public async Task<Result<GradePlanDto>> UpdateGradePlanAsync(
        Guid actorUserId,
        Guid gradeLevelId,
        UpdateGradePlanCommand command,
        CancellationToken cancellationToken = default)
    {
        var scope = tenantContextAccessor.Current;
        if (scope.ExecutionMode != DatabaseExecutionMode.Tenant || scope.TenantId is null || scope.UserId != actorUserId)
        {
            return Result.Failure<GradePlanDto>(Error.Forbidden("Tenant.Required", "Se requiere un colegio y un actor activos."));
        }

        var subjectIds = (command.SubjectIds ?? []).Distinct().ToList();
        if (subjectIds.Count > MaxGradePlanSubjects || subjectIds.Contains(Guid.Empty))
        {
            return Result.Failure<GradePlanDto>(Error.Validation(
                "GradePlan.InvalidSubjects",
                $"Elige hasta {MaxGradePlanSubjects} materias válidas para el grado."));
        }

        var tenantId = scope.TenantId.Value;
        await using var tx = await dbContext.Database.BeginTransactionAsync(cancellationToken);
        await dbContext.LockCommercialTenantAsync(tenantId, cancellationToken);

        var grade = await dbContext.GradeLevels.AsNoTracking()
            .Where(g => g.TenantId == tenantId && g.Id == gradeLevelId)
            .Select(g => new { g.Id, g.DisplayName })
            .SingleOrDefaultAsync(cancellationToken);
        if (grade is null)
        {
            return Result.Failure<GradePlanDto>(Error.NotFound("GradeLevel.NotFound", "El grado no existe en este colegio."));
        }

        var chosen = await dbContext.Subjects.AsNoTracking()
            .Where(s => s.TenantId == tenantId && subjectIds.Contains(s.Id))
            .Select(s => new { s.Id, s.IsTechnical })
            .ToListAsync(cancellationToken);
        if (chosen.Count != subjectIds.Count)
        {
            return Result.Failure<GradePlanDto>(Error.Validation(
                "GradePlan.UnknownSubject",
                "Una de las materias elegidas no existe en este colegio."));
        }

        // Con el módulo de técnicas, las materias técnicas se planifican en su técnica y no en el grado.
        // Las que ya estaban en el plan se conservan para no romper la carga docente existente.
        var currentIds = await dbContext.GradeLevelSubjects.AsNoTracking()
            .Where(p => p.TenantId == tenantId && p.GradeLevelId == gradeLevelId)
            .Select(p => p.SubjectId)
            .ToListAsync(cancellationToken);
        if (chosen.Any(s => s.IsTechnical && !currentIds.Contains(s.Id)) && await HasTechnicalModuleAsync(cancellationToken))
        {
            return Result.Failure<GradePlanDto>(Error.Validation(
                "GradePlan.TechnicalSubject",
                "Las materias técnicas se planifican en Académico → Técnicas, dentro del plan de cada técnica."));
        }

        var current = await dbContext.GradeLevelSubjects
            .Where(p => p.TenantId == tenantId && p.GradeLevelId == gradeLevelId)
            .ToListAsync(cancellationToken);
        var removed = current.Where(p => !subjectIds.Contains(p.SubjectId)).ToList();
        dbContext.GradeLevelSubjects.RemoveRange(removed);

        var existing = current.Select(p => p.SubjectId).ToHashSet();
        foreach (var subjectId in subjectIds.Where(id => !existing.Contains(id)))
        {
            var created = GradeLevelSubject.Create(tenantId, gradeLevelId, subjectId);
            if (created.IsFailure)
            {
                return Result.Failure<GradePlanDto>(created.Error);
            }

            dbContext.GradeLevelSubjects.Add(created.Value);
        }

        dbContext.AuditLogs.Add(AuditLogEntry.Create(scope.TenantId, actorUserId, scope.AccessType.ToString(), scope.SupportAccessGrantId,
            "academic.grade_plan_updated", nameof(GradeLevel), gradeLevelId.ToString(),
            $"Plan de materias del grado actualizado: {subjectIds.Count} materias."));
        await dbContext.SaveChangesAsync(cancellationToken);
        await tx.CommitAsync(cancellationToken);

        var sections = await dbContext.SchoolSections.AsNoTracking()
            .CountAsync(s => s.TenantId == tenantId && s.GradeLevelId == gradeLevelId, cancellationToken);
        return Result.Success(new GradePlanDto(grade.Id, grade.DisplayName, sections, subjectIds));
    }

    /// <summary>
    /// Tablero de carga docente: cada curso del año con las materias del plan de su grado,
    /// el docente asignado a cada una y las materias asignadas fuera del plan.
    /// </summary>
    public async Task<Result<TeacherLoadBoardDto>> GetTeacherLoadBoardAsync(
        TeacherLoadQuery query,
        CancellationToken cancellationToken = default)
    {
        var status = string.IsNullOrWhiteSpace(query.Status) ? "all" : query.Status.Trim().ToLowerInvariant();
        if (query.Page < 1 || query.PageSize < 1 || query.PageSize > MaxTeacherLoadPageSize ||
            (query.Search?.Length ?? 0) > MaxTeacherGroupSearchLength || !TeacherLoadStatuses.Contains(status))
        {
            return Result.Failure<TeacherLoadBoardDto>(Error.Validation(
                "TeacherLoad.InvalidQuery",
                "Revise los filtros y la paginación."));
        }

        var empty = new TeacherLoadBoardDto(null, null, false, 0, query.Page, query.PageSize, 0, 0, 0, 0, []);
        var tenantId = tenantContextAccessor.Current.TenantId;
        if (tenantId is null)
        {
            return Result.Success(empty);
        }

        var year = await FindLoadYearAsync(tenantId.Value, query.AcademicYearId, cancellationToken);
        if (year is null)
        {
            return query.AcademicYearId is null
                ? Result.Success(empty)
                : Result.Failure<TeacherLoadBoardDto>(Error.NotFound("AcademicYear.NotFound", "El año escolar no existe en este colegio."));
        }

        var sections = await (
            from s in dbContext.SchoolSections.AsNoTracking()
            join g in dbContext.GradeLevels.AsNoTracking()
                on new { s.TenantId, Id = s.GradeLevelId } equals new { g.TenantId, g.Id }
            where s.TenantId == tenantId.Value && s.AcademicYearId == year.Id
            orderby g.Stage, g.OfficialGradeNumber, g.Code, s.Code
            select new { s.Id, s.GradeLevelId, GradeName = g.DisplayName, s.Code, s.Shift }).ToListAsync(cancellationToken);
        if (sections.Count == 0)
        {
            return Result.Success(empty with { AcademicYearId = year.Id, AcademicYearCode = year.Code, YearClosed = year.IsClosed });
        }

        var gradeIds = sections.Select(s => s.GradeLevelId).Distinct().ToList();
        var subjects = (await dbContext.Subjects.AsNoTracking()
                .Where(s => s.TenantId == tenantId.Value)
                .Select(s => new { s.Id, s.Code, s.Name, s.IsTechnical })
                .ToListAsync(cancellationToken))
            .ToDictionary(s => s.Id);
        var plans = (await dbContext.GradeLevelSubjects.AsNoTracking()
                .Where(p => p.TenantId == tenantId.Value && gradeIds.Contains(p.GradeLevelId))
                .Select(p => new { p.GradeLevelId, p.SubjectId })
                .ToListAsync(cancellationToken))
            .ToLookup(p => p.GradeLevelId, p => p.SubjectId);
        var assignments = (await (
                from a in dbContext.TeacherAssignments.AsNoTracking()
                join m in dbContext.TenantMemberships.AsNoTracking()
                    on new { a.TenantId, Id = a.TeacherMembershipId } equals new { m.TenantId, m.Id }
                join u in dbContext.Users.AsNoTracking() on m.UserId equals u.Id
                where a.TenantId == tenantId.Value && a.AcademicYearId == year.Id && a.SectionId != null
                select new { a.Id, SectionId = a.SectionId!.Value, a.SubjectId, a.TeacherMembershipId, u.DisplayName }).ToListAsync(cancellationToken))
            .ToLookup(a => a.SectionId);
        var tutors = await (
                from t in dbContext.SectionTutorAssignments.AsNoTracking()
                join s in dbContext.SchoolSections.AsNoTracking()
                    on new { t.TenantId, Id = t.SectionId } equals new { s.TenantId, s.Id }
                join m in dbContext.TenantMemberships.AsNoTracking()
                    on new { t.TenantId, Id = t.TutorMembershipId } equals new { m.TenantId, m.Id }
                join u in dbContext.Users.AsNoTracking() on m.UserId equals u.Id
                where t.TenantId == tenantId.Value && s.AcademicYearId == year.Id
                select new { t.SectionId, u.DisplayName })
            .ToDictionaryAsync(t => t.SectionId, t => t.DisplayName, cancellationToken);
        var students = await dbContext.StudentEnrollments.AsNoTracking()
            .Where(e => e.TenantId == tenantId.Value && e.AcademicYearId == year.Id && e.Status == EnrollmentStatus.Active)
            .GroupBy(e => e.SectionId)
            .Select(g => new { SectionId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.SectionId, x => x.Count, cancellationToken);

        var rows = sections.Select(section =>
        {
            var planned = plans[section.GradeLevelId].Where(subjects.ContainsKey).ToHashSet();
            var assigned = assignments[section.Id].Where(a => subjects.ContainsKey(a.SubjectId)).ToDictionary(a => a.SubjectId);
            var slots = planned.Union(assigned.Keys)
                .Select(subjectId =>
                {
                    var subject = subjects[subjectId];
                    var assignment = assigned.GetValueOrDefault(subjectId);
                    return new TeacherLoadSlotDto(
                        subject.Id,
                        subject.Code,
                        subject.Name,
                        subject.IsTechnical,
                        planned.Contains(subjectId),
                        assignment?.Id,
                        assignment?.TeacherMembershipId,
                        assignment?.DisplayName);
                })
                .OrderByDescending(slot => slot.InPlan)
                .ThenBy(slot => slot.SubjectName, StringComparer.CurrentCulture)
                .ToList();
            return new TeacherLoadSectionDto(
                section.Id,
                section.GradeLevelId,
                section.GradeName,
                section.Code,
                section.Shift.ToString(),
                tutors.GetValueOrDefault(section.Id),
                students.GetValueOrDefault(section.Id),
                planned.Count,
                slots.Count(slot => slot.InPlan && slot.AssignmentId is not null),
                slots);
        }).ToList();

        static bool IsComplete(TeacherLoadSectionDto row) => row.PlannedCount > 0 && row.CoveredCount == row.PlannedCount;

        var filtered = rows.Where(row => status switch
        {
            "incomplete" => !IsComplete(row),
            "complete" => IsComplete(row),
            _ => true
        });
        foreach (var term in SplitSearchTerms(query.Search))
        {
            filtered = filtered.Where(row =>
                row.GradeLevelName.Contains(term, StringComparison.CurrentCultureIgnoreCase) ||
                row.SectionCode.Contains(term, StringComparison.CurrentCultureIgnoreCase) ||
                (row.TutorDisplayName?.Contains(term, StringComparison.CurrentCultureIgnoreCase) ?? false) ||
                row.Slots.Any(slot =>
                    slot.SubjectName.Contains(term, StringComparison.CurrentCultureIgnoreCase) ||
                    (slot.TeacherDisplayName?.Contains(term, StringComparison.CurrentCultureIgnoreCase) ?? false)));
        }

        var matching = filtered.ToList();
        var items = matching.Skip((query.Page - 1) * query.PageSize).Take(query.PageSize).ToList();
        return Result.Success(new TeacherLoadBoardDto(
            year.Id,
            year.Code,
            year.IsClosed,
            matching.Count,
            query.Page,
            query.PageSize,
            rows.Count,
            rows.Count(IsComplete),
            rows.Sum(row => row.PlannedCount - row.CoveredCount),
            gradeIds.Count(id => !plans[id].Any()),
            items));
    }

    /// <summary>El año pedido o, si no se indica, el año abierto más reciente.</summary>
    private Task<LoadYear?> FindLoadYearAsync(Guid tenantId, Guid? academicYearId, CancellationToken cancellationToken) =>
        dbContext.AcademicYears.AsNoTracking()
            .Where(y => y.TenantId == tenantId && (academicYearId == null || y.Id == academicYearId))
            .OrderBy(y => y.IsClosed).ThenByDescending(y => y.StartDate)
            .Select(y => new LoadYear(y.Id, y.Code, y.IsClosed))
            .FirstOrDefaultAsync(cancellationToken);

    private sealed record LoadYear(Guid Id, string Code, bool IsClosed);

    private async Task<bool> HasTechnicalModuleAsync(CancellationToken cancellationToken)
    {
        var access = await entitlementService.GetCurrentAsync(cancellationToken);
        return access.Modules.Any(m => m.Code == "technical" && m.CanRead);
    }
}

using Hisraa.Modules.Modules.Enrollments.Contracts;
using Hisraa.Modules.Modules.Enrollments.Domain;
using Hisraa.SharedKernel.Authorization;
using Hisraa.SharedKernel.Results;
using Microsoft.EntityFrameworkCore;

namespace Hisraa.Modules.Modules.Enrollments.Application;

/// <summary>Decisión de promoción del encargado del curso sobre la sugerencia del sistema.</summary>
internal sealed partial class ReinscriptionService
{
    public async Task<Result<CoursePromotionDto>> GetCoursePromotionAsync(Guid sectionId, CancellationToken cancellationToken = default)
    {
        var context = await ResolveCourseAsync(sectionId, cancellationToken);
        if (context.IsFailure)
        {
            return Result.Failure<CoursePromotionDto>(context.Error);
        }

        var course = context.Value;
        var overview = await BuildOverviewAsync(course.TenantId, course.YearId, course.YearId, cancellationToken, sectionId);
        var enrollmentIds = overview.Rows.Select(x => x.SourceEnrollmentId).ToArray();
        var decisions = await (
            from d in dbContext.PromotionDecisions.AsNoTracking()
            join u in dbContext.Users.AsNoTracking() on d.DecidedByUserId equals u.Id into users
            from u in users.DefaultIfEmpty()
            where d.TenantId == course.TenantId && enrollmentIds.Contains(d.StudentEnrollmentId)
            select new { d.StudentEnrollmentId, d.Outcome, d.Note, d.DecidedAt, DecidedByName = u == null ? null : u.DisplayName })
            .ToDictionaryAsync(x => x.StudentEnrollmentId, cancellationToken);

        var rows = overview.Rows.Select(row =>
        {
            var failed = row.Subjects.Where(x => x.IsFailed)
                .Select(x => new PromotionFailedSubjectDto(x.SubjectId, x.SubjectName, x.IsTechnical, x.FinalScore, x.RecoveryStatus))
                .ToList();
            var decision = decisions.TryGetValue(row.SourceEnrollmentId, out var d)
                ? new PromotionDecisionDto(d.Outcome.ToString(), d.Note, d.DecidedByName, d.DecidedAt)
                : null;
            var autoRepeats = row.CarriedSubjects.Any(x => x.Status == nameof(PendingSubjectStatus.Failed));
            return new CoursePromotionRowDto(row.SourceEnrollmentId, row.StudentId, row.StudentCode, row.StudentFullName,
                row.SuggestedResult, row.SuggestionReason, failed, autoRepeats ? null : decision, row.CarriedSubjects, autoRepeats);
        }).ToList();

        return Result.Success(new CoursePromotionDto(sectionId, course.SectionName, course.GradeName, course.YearCode,
            course.YearClosed, course.CanDecide, overview.Rule, rows));
    }

    public async Task<Result> SetPromotionDecisionAsync(Guid actorUserId, SetPromotionDecisionCommand command, CancellationToken cancellationToken = default)
    {
        var context = await ResolveCourseAsync(command.SectionId, cancellationToken);
        if (context.IsFailure)
        {
            return Result.Failure(context.Error);
        }

        var course = context.Value;
        if (!course.CanDecide)
        {
            return Result.Failure(DecisionForbidden());
        }

        if (!Enum.TryParse<PromotionResult>(command.Result, ignoreCase: true, out var result) || !PromotionDecision.AllowedResults.Contains(result))
        {
            return Result.Failure(Error.Validation("PromotionDecision.InvalidResult",
                "El resultado debe ser Promoted, PromotedWithPending, SpecialEvaluation o Repeats."));
        }

        var overview = await BuildOverviewAsync(course.TenantId, course.YearId, course.YearId, cancellationToken, command.SectionId);
        var row = overview.Rows.SingleOrDefault(x => x.SourceEnrollmentId == command.EnrollmentId);
        if (row is null)
        {
            return Result.Failure(EnrollmentNotFound());
        }

        var suggestion = Enum.Parse<PromotionResult>(row.SuggestedResult);
        if (row.CarriedSubjects.Any(x => x.Status == nameof(PendingSubjectStatus.Failed)))
        {
            return Result.Failure(Error.Conflict("PromotionDecision.CarriedSubjectFailed",
                "El estudiante reprobó el examen de una asignatura pendiente y no tiene otra oportunidad: repite automáticamente."));
        }

        if (row.CarriedSubjects.Any(x => x.Status == nameof(PendingSubjectStatus.Pending)))
        {
            return Result.Failure(Error.Conflict("PromotionDecision.PendingExam",
                "El estudiante tiene exámenes de asignaturas pendientes sin aprobar: no se puede decidir su promoción todavía."));
        }

        if (suggestion is PromotionResult.Incomplete or PromotionResult.PendingRecovery)
        {
            return Result.Failure(Error.Conflict("PromotionDecision.GradesIncomplete",
                "Las notas o recuperaciones del estudiante están incompletas: no se puede decidir su promoción todavía."));
        }

        if ((result == PromotionResult.PromotedWithPending && !overview.Rule.AllowPendingSubjects)
            || (result == PromotionResult.SpecialEvaluation && !overview.Rule.UseSpecialEvaluation))
        {
            return Result.Failure(Error.Conflict("PromotionDecision.OptionDisabled", "El colegio no tiene habilitada esa opción de promoción."));
        }

        var decision = await dbContext.PromotionDecisions
            .FirstOrDefaultAsync(x => x.TenantId == course.TenantId && x.StudentEnrollmentId == command.EnrollmentId, cancellationToken);
        Result saved;
        if (decision is null)
        {
            var created = PromotionDecision.Create(course.TenantId, command.EnrollmentId, result, command.Note, actorUserId);
            saved = created.IsSuccess ? Result.Success() : Result.Failure(created.Error);
            if (created.IsSuccess)
            {
                decision = created.Value;
                dbContext.PromotionDecisions.Add(decision);
            }
        }
        else
        {
            saved = decision.Change(result, command.Note, actorUserId);
        }

        if (saved.IsFailure)
        {
            return saved;
        }

        AddAudit(course.TenantId, actorUserId, "promotion_decision.set", nameof(PromotionDecision), decision!.Id,
            $"Decisión de promoción de {row.StudentCode} en {course.SectionName}: {result} (sugerido {suggestion}).");
        await dbContext.SaveChangesAsync(cancellationToken);
        await SyncReinscriptionAsync(course, row, actorUserId, cancellationToken);
        return Result.Success();
    }

    public async Task<Result> ClearPromotionDecisionAsync(Guid actorUserId, Guid sectionId, Guid enrollmentId, CancellationToken cancellationToken = default)
    {
        var context = await ResolveCourseAsync(sectionId, cancellationToken);
        if (context.IsFailure)
        {
            return Result.Failure(context.Error);
        }

        var course = context.Value;
        if (!course.CanDecide)
        {
            return Result.Failure(DecisionForbidden());
        }

        var inSection = await dbContext.StudentEnrollments.AsNoTracking()
            .AnyAsync(e => e.TenantId == course.TenantId && e.Id == enrollmentId && e.SectionId == sectionId, cancellationToken);
        if (!inSection)
        {
            return Result.Failure(EnrollmentNotFound());
        }

        var decision = await dbContext.PromotionDecisions
            .FirstOrDefaultAsync(x => x.TenantId == course.TenantId && x.StudentEnrollmentId == enrollmentId, cancellationToken);
        if (decision is null)
        {
            return Result.Success();
        }

        dbContext.PromotionDecisions.Remove(decision);
        AddAudit(course.TenantId, actorUserId, "promotion_decision.cleared", nameof(PromotionDecision), decision.Id,
            $"Decisión de promoción retirada en {course.SectionName}: vuelve a la sugerencia del sistema.");
        await dbContext.SaveChangesAsync(cancellationToken);

        var overview = await BuildOverviewAsync(course.TenantId, course.YearId, course.YearId, cancellationToken, sectionId);
        if (overview.Rows.SingleOrDefault(x => x.SourceEnrollmentId == enrollmentId) is { } row)
        {
            await SyncReinscriptionAsync(course, row, actorUserId, cancellationToken);
        }

        return Result.Success();
    }

    /// <summary>Si la matrícula ya tenía reinscripción guardada, su resultado sigue a la decisión (o sugerencia) vigente.</summary>
    private async Task SyncReinscriptionAsync(CourseContext course, ReinscriptionRowDto previousRow, Guid actorUserId, CancellationToken cancellationToken)
    {
        var reinscription = await dbContext.StudentReinscriptions
            .FirstOrDefaultAsync(x => x.TenantId == course.TenantId && x.SourceEnrollmentId == previousRow.SourceEnrollmentId, cancellationToken);
        if (reinscription is null)
        {
            return;
        }

        var refreshed = await BuildOverviewAsync(course.TenantId, course.YearId, course.YearId, cancellationToken, course.SectionId);
        var row = refreshed.Rows.Single(x => x.SourceEnrollmentId == previousRow.SourceEnrollmentId);
        var computed = Enum.Parse<PromotionResult>(row.ComputedResult);
        if (reinscription.ApplyRecoveryOutcome(computed, row.SuggestedGradeLevelId, row.FailedSubjectsCount, PendingSubjectIdsOf(row)))
        {
            AddAudit(course.TenantId, actorUserId, "reinscription.result_updated_by_decision", nameof(StudentReinscription), reinscription.Id,
                $"Resultado de {row.StudentCode} actualizado por la decisión de promoción: {reinscription.FinalResult}.");
            await dbContext.SaveChangesAsync(cancellationToken);
        }
    }

    private async Task<Result<CourseContext>> ResolveCourseAsync(Guid sectionId, CancellationToken cancellationToken)
    {
        var scope = tenantContextAccessor.Current;
        if (RequireTenant() is not { } tenantId || scope.UserId is not { } userId)
        {
            return Result.Failure<CourseContext>(TenantRequired());
        }

        var section = await (
            from s in dbContext.SchoolSections.AsNoTracking()
            join y in dbContext.AcademicYears.AsNoTracking() on s.AcademicYearId equals y.Id
            join g in dbContext.GradeLevels.AsNoTracking() on s.GradeLevelId equals g.Id
            where s.TenantId == tenantId && s.Id == sectionId
            select new { s.Id, s.Code, YearId = y.Id, YearCode = y.Code, y.IsClosed, GradeName = g.DisplayName })
            .FirstOrDefaultAsync(cancellationToken);
        if (section is null)
        {
            return Result.Failure<CourseContext>(Error.NotFound("Course.NotFound", "El curso no existe o no tienes acceso a él."));
        }

        var access = await authorization.ResolveUserAccessInCurrentTenantAsync(userId, false, cancellationToken);
        if (!access.HasAccess)
        {
            return Result.Failure<CourseContext>(TenantRequired());
        }

        var isLeader = access.MembershipId is { } membershipId && await dbContext.SectionTutorAssignments.AsNoTracking()
            .AnyAsync(t => t.TenantId == tenantId && t.SectionId == sectionId && t.TutorMembershipId == membershipId, cancellationToken);
        var isAdmin = access.EffectivePermissions.Contains(PermissionCatalog.InstitutionStudentsManage);
        var canView = isLeader || isAdmin
            || access.EffectivePermissions.Contains(PermissionCatalog.InstitutionEnrollmentsRead)
            || access.EffectivePermissions.Contains(PermissionCatalog.InstitutionAcademicGradesRead);
        if (!canView)
        {
            return Result.Failure<CourseContext>(DecisionForbidden());
        }

        return Result.Success(new CourseContext(tenantId, sectionId, $"{section.GradeName} {section.Code}", section.GradeName,
            section.YearId, section.YearCode, section.IsClosed, isLeader || isAdmin));
    }

    private static Error DecisionForbidden() =>
        Error.Forbidden("PromotionDecision.Forbidden", "Solo el encargado del curso o la administración pueden decidir la promoción.");

    private static Error EnrollmentNotFound() =>
        Error.NotFound("PromotionDecision.EnrollmentNotFound", "El estudiante no pertenece a este curso.");

    private sealed record CourseContext(
        Guid TenantId,
        Guid SectionId,
        string SectionName,
        string GradeName,
        Guid YearId,
        string YearCode,
        bool YearClosed,
        bool CanDecide);
}

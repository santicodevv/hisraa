using Hisraa.Modules.Modules.Enrollments.Contracts;
using Hisraa.SharedKernel.Authorization;
using Hisraa.SharedKernel.Results;
using Microsoft.EntityFrameworkCore;

namespace Hisraa.Modules.Modules.Enrollments.Application;

/// <summary>
/// Recuperación (completiva y extraordinaria) por curso y materia: la consulta y registra
/// el docente asignado a la materia o la administración académica del colegio.
/// </summary>
internal sealed partial class ReinscriptionService
{
    public async Task<Result<CourseSubjectRecoveryDto>> GetCourseSubjectRecoveriesAsync(
        Guid sectionId,
        Guid subjectId,
        CancellationToken cancellationToken = default)
    {
        var context = await ResolveCourseSubjectRecoveryAsync(sectionId, subjectId, cancellationToken);
        if (context.IsFailure)
        {
            return Result.Failure<CourseSubjectRecoveryDto>(context.Error);
        }

        var course = context.Value;
        var overview = await BuildOverviewAsync(course.TenantId, course.YearId, course.YearId, cancellationToken, sectionId);
        if (course.OnlyTrackIds is { } tracks)
        {
            // El docente de un módulo técnico solo ve a quienes cursan su técnica, aunque otra comparta la materia.
            var own = await dbContext.StudentEnrollments.AsNoTracking()
                .Where(e => e.TenantId == course.TenantId && e.SectionId == sectionId && e.TechnicalTrackId != null && tracks.Contains(e.TechnicalTrackId.Value))
                .Select(e => e.Id).ToListAsync(cancellationToken);
            overview = overview with { Rows = overview.Rows.Where(r => own.Contains(r.SourceEnrollmentId)).ToList() };
        }

        var rows = overview.Rows
            .Select(row => (Row: row, Subject: row.Subjects.SingleOrDefault(x => x.SubjectId == subjectId)))
            .Where(x => x.Subject is { IsFailed: true, FinalScore: not null })
            .Select(x => new CourseRecoveryRowDto(
                x.Row.SourceEnrollmentId,
                x.Row.StudentId,
                x.Row.StudentCode,
                x.Row.StudentFullName,
                x.Subject!.FinalScore!.Value,
                x.Subject.CompletiveScore,
                x.Subject.ExtraordinaryScore,
                x.Subject.RecoveryStatus ?? "PendingCompletive",
                x.Subject.RecoveryScore))
            .ToList();

        return Result.Success(new CourseSubjectRecoveryDto(
            sectionId,
            subjectId,
            course.SubjectName,
            course.IsTechnical,
            course.YearId,
            course.YearCode,
            course.YearClosed,
            overview.MinPassingScore,
            course.CanManage,
            rows));
    }

    public async Task<Result<CourseRecoveryRowDto>> RecordCourseRecoveryAsync(
        Guid actorUserId,
        RecordCourseRecoveryCommand command,
        CancellationToken cancellationToken = default)
    {
        var context = await ResolveCourseSubjectRecoveryAsync(command.SectionId, command.SubjectId, cancellationToken);
        if (context.IsFailure)
        {
            return Result.Failure<CourseRecoveryRowDto>(context.Error);
        }

        var course = context.Value;
        if (!course.CanManage)
        {
            return Result.Failure<CourseRecoveryRowDto>(RecoveryForbidden());
        }

        var student = await (
            from e in dbContext.StudentEnrollments.AsNoTracking()
            join s in dbContext.Students.AsNoTracking() on e.StudentId equals s.Id
            where e.TenantId == course.TenantId && e.Id == command.EnrollmentId && e.SectionId == command.SectionId
            select new { e.Id, e.StudentId, e.TechnicalTrackId, s.StudentCode, FullName = s.FirstName + " " + s.LastName })
            .FirstOrDefaultAsync(cancellationToken);
        if (student is null || (course.OnlyTrackIds is { } tracks && !(student.TechnicalTrackId is { } track && tracks.Contains(track))))
        {
            return Result.Failure<CourseRecoveryRowDto>(Error.NotFound(
                "Recovery.EnrollmentNotFound",
                "El estudiante no pertenece a este curso."));
        }

        var recorded = await RecordRecoveryAsync(
            actorUserId,
            new RecordSubjectRecoveryCommand(
                course.YearId,
                command.EnrollmentId,
                command.SubjectId,
                command.CompletiveScore,
                command.ExtraordinaryScore),
            cancellationToken);
        if (recorded.IsFailure)
        {
            return Result.Failure<CourseRecoveryRowDto>(recorded.Error);
        }

        var outcome = recorded.Value;
        return Result.Success(new CourseRecoveryRowDto(
            student.Id,
            student.StudentId,
            student.StudentCode,
            student.FullName,
            outcome.FinalScore!.Value,
            outcome.CompletiveScore,
            outcome.ExtraordinaryScore,
            outcome.RecoveryStatus ?? "PendingCompletive",
            outcome.RecoveryScore));
    }

    private async Task<Result<CourseSubjectRecoveryContext>> ResolveCourseSubjectRecoveryAsync(
        Guid sectionId,
        Guid subjectId,
        CancellationToken cancellationToken)
    {
        var scope = tenantContextAccessor.Current;
        if (RequireTenant() is not { } tenantId || scope.UserId is not { } userId)
        {
            return Result.Failure<CourseSubjectRecoveryContext>(TenantRequired());
        }

        var section = await (
            from s in dbContext.SchoolSections.AsNoTracking()
            join y in dbContext.AcademicYears.AsNoTracking() on s.AcademicYearId equals y.Id
            where s.TenantId == tenantId && s.Id == sectionId
            select new { s.Id, YearId = y.Id, YearCode = y.Code, y.IsClosed })
            .FirstOrDefaultAsync(cancellationToken);
        if (section is null)
        {
            return Result.Failure<CourseSubjectRecoveryContext>(
                Error.NotFound("Course.NotFound", "El curso no existe o no tienes acceso a él."));
        }

        var subject = await dbContext.Subjects.AsNoTracking()
            .Where(s => s.TenantId == tenantId && s.Id == subjectId)
            .Select(s => new { s.Id, s.Name, s.IsTechnical })
            .FirstOrDefaultAsync(cancellationToken);
        if (subject is null)
        {
            return Result.Failure<CourseSubjectRecoveryContext>(
                Error.NotFound("Recovery.SubjectNotFound", "La materia no existe en esta institución."));
        }

        var access = await authorization.ResolveUserAccessInCurrentTenantAsync(userId, false, cancellationToken);
        if (!access.HasAccess)
        {
            return Result.Failure<CourseSubjectRecoveryContext>(TenantRequired());
        }

        // Si la sección imparte la materia, sus notas son las que cuentan y el módulo técnico no da acceso.
        var sectionTeachers = await dbContext.TeacherAssignments.AsNoTracking()
            .Where(a => a.TenantId == tenantId && a.SectionId == sectionId && a.SubjectId == subjectId)
            .Select(a => a.TeacherMembershipId).ToListAsync(cancellationToken);
        var teachesSection = access.MembershipId is { } membershipId && sectionTeachers.Contains(membershipId);
        var taughtTracks = sectionTeachers.Count == 0 && access.MembershipId is { } technicalMember
            ? await TaughtTracksAsync(tenantId, sectionId, subjectId, technicalMember, cancellationToken)
            : [];
        var isAssignedTeacher = teachesSection || taughtTracks.Count > 0;
        var isTutor = access.MembershipId is { } tutorMember && await dbContext.SectionTutorAssignments.AsNoTracking()
            .AnyAsync(t => t.TenantId == tenantId && t.SectionId == sectionId && t.TutorMembershipId == tutorMember,
                cancellationToken);

        var perms = access.EffectivePermissions;
        var hasAdminOverride = perms.Contains(PermissionCatalog.InstitutionGradingCorrect)
            || perms.Contains(PermissionCatalog.InstitutionGradingApprove)
            || perms.Contains(PermissionCatalog.InstitutionStudentsManage);
        var hasSchoolWideAccess = hasAdminOverride
            || perms.Contains(PermissionCatalog.InstitutionEnrollmentsRead)
            || perms.Contains(PermissionCatalog.InstitutionAcademicManage);
        var canRecordAsTeacher = isAssignedTeacher && perms.Contains(PermissionCatalog.InstitutionGradingRecord);
        var canManage = canRecordAsTeacher || hasAdminOverride;
        var canView = canManage
            || (isAssignedTeacher && perms.Contains(PermissionCatalog.InstitutionGradingRead))
            || isTutor
            || (hasSchoolWideAccess && perms.Contains(PermissionCatalog.InstitutionGradingRead));

        if (!canView)
        {
            return Result.Failure<CourseSubjectRecoveryContext>(
                hasSchoolWideAccess
                    ? RecoveryForbidden()
                    : Error.NotFound("Course.NotFound", "El curso no existe o no tienes acceso a él."));
        }

        return Result.Success(new CourseSubjectRecoveryContext(
            tenantId,
            sectionId,
            subjectId,
            subject.Name,
            subject.IsTechnical,
            section.YearId,
            section.YearCode,
            section.IsClosed,
            canManage,
            hasAdminOverride || teachesSection || taughtTracks.Count == 0 ? null : taughtTracks));
    }

    /// <summary>Técnicas de esta sección en las que el docente imparte la materia, también con el año ya cerrado.</summary>
    private async Task<IReadOnlyList<Guid>> TaughtTracksAsync(Guid tenantId, Guid sectionId, Guid subjectId, Guid membershipId, CancellationToken cancellationToken) =>
        !await TechnicalEnabledAsync(cancellationToken) ? [] : await (
            from a in dbContext.TeacherAssignments.AsNoTracking()
            join g in dbContext.TechnicalGroups.AsNoTracking() on new { a.TenantId, Id = a.TechnicalGroupId } equals new { g.TenantId, Id = (Guid?)g.Id }
            join s in dbContext.SchoolSections.AsNoTracking() on new { g.TenantId, g.AcademicYearId, g.GradeLevelId } equals new { s.TenantId, s.AcademicYearId, s.GradeLevelId }
            where a.TenantId == tenantId && a.SubjectId == subjectId && a.TeacherMembershipId == membershipId && s.Id == sectionId
                && dbContext.StudentEnrollments.Any(e => e.SectionId == sectionId && e.TechnicalTrackId == g.TechnicalTrackId)
            select g.TechnicalTrackId).Distinct().ToListAsync(cancellationToken);

    private async Task<bool> TechnicalEnabledAsync(CancellationToken cancellationToken) =>
        (await entitlements.GetCurrentAsync(cancellationToken)).Modules.Any(x => x.Code == "technical" && x.CanRead);

    private static Error RecoveryForbidden() =>
        Error.Forbidden("Recovery.Forbidden", "Solo el docente asignado a esta materia o la administración pueden gestionar recuperaciones.");

    private sealed record CourseSubjectRecoveryContext(
        Guid TenantId,
        Guid SectionId,
        Guid SubjectId,
        string SubjectName,
        bool IsTechnical,
        Guid YearId,
        string YearCode,
        bool YearClosed,
        bool CanManage,
        IReadOnlyList<Guid>? OnlyTrackIds);
}

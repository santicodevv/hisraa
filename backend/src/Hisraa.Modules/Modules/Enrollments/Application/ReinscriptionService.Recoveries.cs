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
            select new { e.Id, e.StudentId, s.StudentCode, FullName = s.FirstName + " " + s.LastName })
            .FirstOrDefaultAsync(cancellationToken);
        if (student is null)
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

        var isAssignedTeacher = access.MembershipId is { } membershipId && await dbContext.TeacherAssignments.AsNoTracking()
            .AnyAsync(a => a.TenantId == tenantId && a.SectionId == sectionId && a.SubjectId == subjectId && a.TeacherMembershipId == membershipId,
                cancellationToken);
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
            canManage));
    }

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
        bool CanManage);
}

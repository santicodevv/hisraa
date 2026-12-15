using Hisraa.Modules.Common.Persistence;
using Hisraa.Modules.Modules.Authorization.Contracts;
using Hisraa.Modules.Modules.Enrollments.Contracts;
using Hisraa.Modules.Modules.Enrollments.Domain;
using Hisraa.SharedKernel.Authorization;
using Hisraa.SharedKernel.Results;
using Hisraa.SharedKernel.Tenancy;
using Microsoft.EntityFrameworkCore;

namespace Hisraa.Modules.Modules.Enrollments.Application;

/// <summary>
/// Cursos (sección de un grado en un año). El personal con acceso a matrícula u organización académica ve todos;
/// cualquier otro miembro (p. ej. docente) solo ve los cursos donde imparte clase o es tutor.
/// </summary>
internal sealed class CourseService(
    ApplicationDbContext dbContext,
    ITenantContextAccessor tenantContextAccessor,
    ITenantAuthorizationService authorization,
    IPlacementService placementService) : ICourseService
{
    public async Task<Result<CourseListDto>> ListAsync(Guid? academicYearId, CancellationToken cancellationToken = default)
    {
        if (await ResolveViewerAsync(cancellationToken) is not { } viewer)
        {
            return Result.Failure<CourseListDto>(TenantRequired());
        }

        var year = academicYearId is { } requested
            ? await dbContext.AcademicYears.AsNoTracking().FirstOrDefaultAsync(y => y.TenantId == viewer.TenantId && y.Id == requested, cancellationToken)
            : await dbContext.AcademicYears.AsNoTracking().Where(y => y.TenantId == viewer.TenantId)
                .OrderBy(y => y.IsClosed).ThenByDescending(y => y.StartDate).FirstOrDefaultAsync(cancellationToken);
        if (academicYearId.HasValue && year is null)
        {
            return Result.Failure<CourseListDto>(Error.Validation("Course.InvalidYear", "Selecciona un año escolar de la institución."));
        }

        if (year is null)
        {
            return Result.Success(new CourseListDto(null, null, viewer.CanSeeAll, viewer.CanManage, []));
        }

        var courses = await LoadCoursesAsync(viewer, year.Id, null, cancellationToken);
        return Result.Success(new CourseListDto(year.Id, year.Code, viewer.CanSeeAll, viewer.CanManage, courses));
    }

    public async Task<Result<CourseDetailDto>> GetAsync(Guid sectionId, CancellationToken cancellationToken = default)
    {
        if (await ResolveViewerAsync(cancellationToken) is not { } viewer)
        {
            return Result.Failure<CourseDetailDto>(TenantRequired());
        }

        var yearId = await dbContext.SchoolSections.AsNoTracking()
            .Where(s => s.TenantId == viewer.TenantId && s.Id == sectionId)
            .Select(s => (Guid?)s.AcademicYearId).FirstOrDefaultAsync(cancellationToken);
        var course = yearId is null ? null : (await LoadCoursesAsync(viewer, yearId.Value, sectionId, cancellationToken)).SingleOrDefault();
        if (course is null)
        {
            // Mismo error para inexistente, de otro colegio o fuera del alcance del docente.
            return Result.Failure<CourseDetailDto>(Error.NotFound("Course.NotFound", "El curso no existe o no tienes acceso a él."));
        }

        var students = await (
            from e in dbContext.StudentEnrollments.AsNoTracking()
            join s in dbContext.Students.AsNoTracking() on e.StudentId equals s.Id
            where e.TenantId == viewer.TenantId && e.SectionId == sectionId && e.Status == EnrollmentStatus.Active
            orderby s.LastName, s.FirstName
            select new CourseStudentDto(e.Id, s.Id, s.StudentCode, s.FirstName + " " + s.LastName,
                e.Status.ToString(), e.AdmissionType.ToString(), (bool?)e.IsRepeatingGrade)).ToListAsync(cancellationToken);
        if (!viewer.CanSeeAll)
        {
            // Minimización: el docente no tiene acceso a expedientes; no ve tipo de ingreso ni si repite.
            students = students.Select(x => x with { AdmissionType = null, IsRepeatingGrade = null }).ToList();
        }

        var subjects = await (
            from a in dbContext.TeacherAssignments.AsNoTracking()
            join subject in dbContext.Subjects.AsNoTracking() on a.SubjectId equals subject.Id
            join m in dbContext.TenantMemberships.AsNoTracking() on a.TeacherMembershipId equals m.Id
            join u in dbContext.Users.AsNoTracking() on m.UserId equals u.Id
            where a.TenantId == viewer.TenantId && a.SectionId == sectionId
            orderby subject.Name
            select new CourseSubjectDto(a.Id, subject.Id, subject.Name, u.DisplayName, a.TeacherMembershipId == viewer.MembershipId))
            .ToListAsync(cancellationToken);

        IReadOnlyList<PlacementCandidateDto> candidates = [];
        IReadOnlyList<CourseTransferTargetDto> targets = [];
        if (viewer.CanManage && !course.IsClosed)
        {
            var placement = await placementService.GetOverviewAsync(course.AcademicYearId, cancellationToken);
            if (placement.IsSuccess)
            {
                candidates = placement.Value.Candidates.Where(c => c.GradeLevelId == course.GradeLevelId).ToList();
                targets = placement.Value.Sections
                    .Where(s => s.GradeLevelId == course.GradeLevelId && s.SectionId != sectionId)
                    .Select(s => new CourseTransferTargetDto(s.SectionId, $"{s.GradeLevelName} {s.SectionCode}", s.Capacity, s.ActiveCount))
                    .ToList();
            }
        }

        return Result.Success(new CourseDetailDto(course, viewer.CanManage, students, subjects, candidates, targets));
    }

    private async Task<List<CourseSummaryDto>> LoadCoursesAsync(Viewer viewer, Guid yearId, Guid? onlySectionId, CancellationToken cancellationToken)
    {
        var member = viewer.MembershipId ?? Guid.Empty;
        var query =
            from s in dbContext.SchoolSections.AsNoTracking()
            join y in dbContext.AcademicYears.AsNoTracking() on s.AcademicYearId equals y.Id
            join g in dbContext.GradeLevels.AsNoTracking() on s.GradeLevelId equals g.Id
            where s.TenantId == viewer.TenantId && s.AcademicYearId == yearId
                  && (onlySectionId == null || s.Id == onlySectionId)
                  && (viewer.CanSeeAll
                      || dbContext.TeacherAssignments.Any(a => a.TenantId == s.TenantId && a.SectionId == s.Id && a.TeacherMembershipId == member)
                      || dbContext.SectionTutorAssignments.Any(t => t.TenantId == s.TenantId && t.SectionId == s.Id && t.TutorMembershipId == member))
            select new
            {
                Section = s,
                YearCode = y.Code,
                y.IsClosed,
                Grade = g,
                Active = dbContext.StudentEnrollments.Count(e => e.TenantId == s.TenantId && e.SectionId == s.Id && e.Status == EnrollmentStatus.Active),
                TutorName = (from t in dbContext.SectionTutorAssignments
                             join m in dbContext.TenantMemberships on t.TutorMembershipId equals m.Id
                             join u in dbContext.Users on m.UserId equals u.Id
                             where t.TenantId == s.TenantId && t.SectionId == s.Id
                             select u.DisplayName).FirstOrDefault(),
                IsTutor = dbContext.SectionTutorAssignments.Any(t => t.TenantId == s.TenantId && t.SectionId == s.Id && t.TutorMembershipId == member),
                MySubjects = dbContext.TeacherAssignments.Count(a => a.TenantId == s.TenantId && a.SectionId == s.Id && a.TeacherMembershipId == member)
            };

        var rows = await query.ToListAsync(cancellationToken);
        return rows
            .OrderBy(x => x.Grade.OfficialGradeNumber).ThenBy(x => x.Section.Code)
            .Select(x => new CourseSummaryDto(x.Section.Id, $"{x.Grade.DisplayName} {x.Section.Code}", yearId, x.YearCode, x.IsClosed,
                x.Grade.Id, x.Grade.DisplayName, x.Grade.OfficialGradeNumber, x.Section.Code, x.Section.Shift.ToString(),
                x.Section.Capacity, x.Active, x.TutorName, x.IsTutor, x.MySubjects,
                x.IsTutor))
            .ToList();
    }

    private async Task<Viewer?> ResolveViewerAsync(CancellationToken cancellationToken)
    {
        var scope = tenantContextAccessor.Current;
        if (scope.TenantId is not { } tenantId || tenantId == Guid.Empty || scope.UserId is not { } userId)
        {
            return null;
        }

        var access = await authorization.ResolveUserAccessInCurrentTenantAsync(userId, false, cancellationToken);
        if (!access.HasAccess)
        {
            return null;
        }

        var permissions = access.EffectivePermissions;
        var canSeeAll = permissions.Contains(PermissionCatalog.InstitutionEnrollmentsRead)
                        || permissions.Contains(PermissionCatalog.InstitutionAcademicGradesRead);
        return new Viewer(tenantId, access.MembershipId, canSeeAll, permissions.Contains(PermissionCatalog.InstitutionEnrollmentsManage));
    }

    private static Error TenantRequired() =>
        Error.Forbidden("Tenant.ContextRequired", "Esta operación requiere un contexto institucional activo.");

    private sealed record Viewer(Guid TenantId, Guid? MembershipId, bool CanSeeAll, bool CanManage);
}

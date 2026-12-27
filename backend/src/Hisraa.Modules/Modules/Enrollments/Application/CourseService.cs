using Hisraa.Modules.Common.Persistence;
using Hisraa.Modules.Modules.Authorization.Contracts;
using Hisraa.Modules.Modules.Enrollments.Contracts;
using Hisraa.Modules.Modules.Enrollments.Domain;
using Hisraa.Modules.Modules.Entitlements.Contracts;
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
    IPlacementService placementService,
    IEntitlementService entitlements) : ICourseService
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
            return Result.Success(new CourseListDto(null, null, viewer.CanSeeAll, viewer.CanManage, [], []));
        }

        var courses = await LoadCoursesAsync(viewer, year.Id, null, cancellationToken);
        var technical = (await LoadTechnicalClassesAsync(viewer, year.Id, null, cancellationToken)).Select(x => x.Class).ToList();
        return Result.Success(new CourseListDto(year.Id, year.Code, viewer.CanSeeAll, viewer.CanManage, courses, technical));
    }

    public async Task<Result<TechnicalClassDetailDto>> GetTechnicalClassAsync(Guid teacherAssignmentId, CancellationToken cancellationToken = default)
    {
        if (await ResolveViewerAsync(cancellationToken) is not { } viewer)
        {
            return Result.Failure<TechnicalClassDetailDto>(TenantRequired());
        }

        // Mismo error para inexistente, de otro colegio, de otro docente o de una sección.
        return (await LoadTechnicalClassesAsync(viewer, null, teacherAssignmentId, cancellationToken)).SingleOrDefault() is { } detail
            ? Result.Success(detail)
            : Result.Failure<TechnicalClassDetailDto>(Error.NotFound("Course.NotFound", "El curso no existe o no tienes acceso a él."));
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

        return Result.Success(new CourseDetailDto(course, viewer.CanManage, students, subjects, candidates, targets,
            await LoadCourseTracksAsync(viewer.TenantId, sectionId, cancellationToken)));
    }

    /// <summary>Técnicas en este curso; vacío si el colegio no tiene el módulo.</summary>
    private async Task<IReadOnlyList<CourseTechnicalTrackDto>> LoadCourseTracksAsync(Guid tenantId, Guid sectionId, CancellationToken cancellationToken)
    {
        if (!(await entitlements.GetCurrentAsync(cancellationToken)).Modules.Any(m => m.Code == "technical" && m.CanRead))
        {
            return [];
        }

        return await (
            from track in dbContext.TechnicalTracks.AsNoTracking()
            let count = dbContext.StudentEnrollments.Count(e => e.TenantId == tenantId && e.SectionId == sectionId
                && e.TechnicalTrackId == track.Id && e.Status == EnrollmentStatus.Active)
            where track.TenantId == tenantId && count > 0
            orderby track.Name
            select new CourseTechnicalTrackDto(track.Id, track.Name, count)).ToListAsync(cancellationToken);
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

    /// <summary>Solo las clases técnicas propias; sin el módulo de técnicas no hay ninguna.</summary>
    private async Task<List<TechnicalClassDetailDto>> LoadTechnicalClassesAsync(Viewer viewer, Guid? yearId, Guid? onlyAssignmentId, CancellationToken cancellationToken)
    {
        if (viewer.MembershipId is not { } member ||
            !(await entitlements.GetCurrentAsync(cancellationToken)).Modules.Any(m => m.Code == "technical" && m.CanRead))
        {
            return [];
        }

        var classes = await dbContext.TeacherClasses(member, includeTechnical: true)
            .Where(c => c.TechnicalGroupId != null && (yearId == null || c.AcademicYearId == yearId) &&
                        (onlyAssignmentId == null || c.TeacherAssignmentId == onlyAssignmentId))
            .OrderBy(c => c.GradeLevelName).ThenBy(c => c.TechnicalTrackName).ThenBy(c => c.SubjectName)
            .ToListAsync(cancellationToken);
        if (classes.Count == 0)
        {
            return [];
        }

        var assignmentIds = classes.Select(c => c.TeacherAssignmentId).ToArray();
        var students = (await (
                from r in dbContext.ClassRoster()
                join student in dbContext.Students.AsNoTracking() on r.StudentId equals student.Id
                join section in dbContext.SchoolSections.AsNoTracking() on r.SectionId equals section.Id
                where assignmentIds.Contains(r.TeacherAssignmentId)
                orderby student.LastName, student.FirstName
                select new { r.TeacherAssignmentId, r.EnrollmentId, StudentId = student.Id, student.StudentCode, student.FirstName, student.LastName, SectionCode = section.Code })
                .ToListAsync(cancellationToken))
            .ToLookup(x => x.TeacherAssignmentId, x => new TechnicalClassStudentDto(
                x.EnrollmentId, x.StudentId, x.StudentCode, $"{x.FirstName} {x.LastName}", x.SectionCode));
        // Al cerrar el año la matrícula deja de estar activa, pero las recuperaciones se registran justo entonces.
        var sections = (await (
                from a in dbContext.TeacherAssignments.AsNoTracking()
                join g in dbContext.TechnicalGroups.AsNoTracking() on new { a.TenantId, Id = a.TechnicalGroupId } equals new { g.TenantId, Id = (Guid?)g.Id }
                join s in dbContext.SchoolSections.AsNoTracking() on new { g.TenantId, g.AcademicYearId, g.GradeLevelId } equals new { s.TenantId, s.AcademicYearId, s.GradeLevelId }
                where assignmentIds.Contains(a.Id) && dbContext.StudentEnrollments.Any(e => e.SectionId == s.Id && e.TechnicalTrackId == g.TechnicalTrackId)
                orderby s.Code
                select new { AssignmentId = a.Id, s.Id, s.Code }).ToListAsync(cancellationToken))
            .ToLookup(x => x.AssignmentId, x => new TechnicalClassSectionDto(x.Id, x.Code));
        return classes.Select(c =>
        {
            var roster = students[c.TeacherAssignmentId].ToList();
            return new TechnicalClassDetailDto(
                new TechnicalClassDto(c.TeacherAssignmentId, c.TechnicalGroupId!.Value, c.SubjectId, c.SubjectName, c.TechnicalTrackName ?? string.Empty,
                    c.GradeLevelName, c.AcademicYearId, c.AcademicYearCode, c.IsClosed, roster.Count,
                    roster.Select(s => s.SectionCode).Distinct().Order(StringComparer.Ordinal).ToList()),
                roster, sections[c.TeacherAssignmentId].ToList());
        }).ToList();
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

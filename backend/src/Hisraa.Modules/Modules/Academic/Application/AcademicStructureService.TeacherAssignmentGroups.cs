using System.Linq.Expressions;
using Hisraa.Modules.Modules.Academic.Contracts;
using Hisraa.SharedKernel.Results;
using Microsoft.EntityFrameworkCore;

namespace Hisraa.Modules.Modules.Academic.Application;

internal sealed partial class AcademicStructureService
{
    private const int MaxTeacherGroupPageSize = 50;
    private const int MaxTeacherGroupSearchLength = 200;
    private const string LikeEscape = "\\";

    /// <summary>
    /// Lists teacher assignments grouped by teacher, paginated by teacher so the
    /// "by teacher" view only loads the teachers shown on the current page.
    /// </summary>
    public async Task<Result<TeacherAssignmentGroupPageDto>> ListTeacherAssignmentGroupsAsync(
        Guid? academicYearId,
        string? search,
        int page,
        int pageSize,
        CancellationToken cancellationToken = default)
    {
        if (page < 1 || pageSize < 1 || pageSize > MaxTeacherGroupPageSize ||
            (search?.Length ?? 0) > MaxTeacherGroupSearchLength)
        {
            return Result.Failure<TeacherAssignmentGroupPageDto>(Error.Validation(
                "TeacherAssignment.InvalidPage",
                "Revise los filtros y la paginación."));
        }

        var tenantId = tenantContextAccessor.Current.TenantId;
        if (tenantId is null)
        {
            return Result.Success(new TeacherAssignmentGroupPageDto([], 0, page, pageSize));
        }

        var rows = QueryAssignmentRows(tenantId.Value, academicYearId, search, await HasTechnicalModuleAsync(cancellationToken));

        var teachers = rows
            .Select(x => new { x.TeacherMembershipId, x.TeacherDisplayName })
            .Distinct();

        var total = await teachers.CountAsync(cancellationToken);
        var pageTeachers = await teachers
            .OrderBy(x => x.TeacherDisplayName)
            .ThenBy(x => x.TeacherMembershipId)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(cancellationToken);

        if (pageTeachers.Count == 0)
        {
            return Result.Success(new TeacherAssignmentGroupPageDto([], total, page, pageSize));
        }

        var teacherIds = pageTeachers.Select(x => x.TeacherMembershipId).ToList();
        var assignments = await rows
            .Where(x => teacherIds.Contains(x.TeacherMembershipId))
            .OrderBy(x => x.GradeLevelName)
            .ThenBy(x => x.SectionCode)
            .ThenBy(x => x.TechnicalTrackName)
            .ThenBy(x => x.SubjectCode)
            .Select(ToAssignmentDto)
            .ToListAsync(cancellationToken);

        var byTeacher = assignments.ToLookup(x => x.TeacherMembershipId);
        var items = pageTeachers
            .Select(x => new TeacherAssignmentGroupDto(
                x.TeacherMembershipId,
                x.TeacherDisplayName,
                byTeacher[x.TeacherMembershipId].ToList()))
            .ToList();

        return Result.Success(new TeacherAssignmentGroupPageDto(items, total, page, pageSize));
    }

    public async Task<Result<TeacherAssignmentPageDto>> ListTeacherAssignmentsPageAsync(
        Guid? academicYearId,
        string? search,
        int page,
        int pageSize,
        CancellationToken cancellationToken = default)
    {
        if (page < 1 || pageSize < 1 || pageSize > MaxTeacherGroupPageSize ||
            (search?.Length ?? 0) > MaxTeacherGroupSearchLength)
        {
            return Result.Failure<TeacherAssignmentPageDto>(Error.Validation(
                "TeacherAssignment.InvalidPage",
                "Revise los filtros y la paginación."));
        }

        var tenantId = tenantContextAccessor.Current.TenantId;
        if (tenantId is null)
        {
            return Result.Success(new TeacherAssignmentPageDto([], 0, page, pageSize));
        }

        var rows = QueryAssignmentRows(tenantId.Value, academicYearId, search, await HasTechnicalModuleAsync(cancellationToken));
        var total = await rows.CountAsync(cancellationToken);
        var items = await rows
            .OrderBy(x => x.GradeLevelName)
            .ThenBy(x => x.SectionCode)
            .ThenBy(x => x.TechnicalTrackName)
            .ThenBy(x => x.SubjectCode)
            .ThenBy(x => x.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(ToAssignmentDto)
            .ToListAsync(cancellationToken);

        return Result.Success(new TeacherAssignmentPageDto(items, total, page, pageSize));
    }

    /// <summary>Asignaciones de secciones y, con el módulo de técnicas, también las de grupos técnicos.</summary>
    private IQueryable<TeacherAssignmentRow> QueryAssignmentRows(
        Guid tenantId,
        Guid? academicYearId,
        string? search,
        bool includeTechnical)
    {
        var rows = from ta in dbContext.TeacherAssignments.AsNoTracking()
                   join y in dbContext.AcademicYears.AsNoTracking()
                       on new { ta.TenantId, Id = ta.AcademicYearId } equals new { y.TenantId, y.Id }
                   join section in dbContext.SchoolSections.AsNoTracking()
                       on new { ta.TenantId, Id = ta.SectionId } equals new { section.TenantId, Id = (Guid?)section.Id } into sections
                   from sec in sections.DefaultIfEmpty()
                   join technicalGroup in dbContext.TechnicalGroups.AsNoTracking()
                       on new { ta.TenantId, Id = ta.TechnicalGroupId } equals new { technicalGroup.TenantId, Id = (Guid?)technicalGroup.Id } into technicalGroups
                   from grp in technicalGroups.DefaultIfEmpty()
                   join technicalTrack in dbContext.TechnicalTracks.AsNoTracking()
                       on new { ta.TenantId, Id = (Guid?)grp.TechnicalTrackId } equals new { technicalTrack.TenantId, Id = (Guid?)technicalTrack.Id } into technicalTracks
                   from track in technicalTracks.DefaultIfEmpty()
                   join g in dbContext.GradeLevels.AsNoTracking()
                       on new { ta.TenantId, Id = (Guid?)sec.GradeLevelId ?? (Guid?)grp.GradeLevelId } equals new { g.TenantId, Id = (Guid?)g.Id }
                   join sub in dbContext.Subjects.AsNoTracking()
                       on new { ta.TenantId, Id = ta.SubjectId } equals new { sub.TenantId, sub.Id }
                   join m in dbContext.TenantMemberships.AsNoTracking()
                       on new { ta.TenantId, Id = ta.TeacherMembershipId } equals new { m.TenantId, m.Id }
                   join u in dbContext.Users.AsNoTracking()
                       on m.UserId equals u.Id
                   where ta.TenantId == tenantId && (includeTechnical || ta.TechnicalGroupId == null)
                   select new TeacherAssignmentRow
                   {
                       Id = ta.Id,
                       AcademicYearId = ta.AcademicYearId,
                       AcademicYearCode = y.Code,
                       SectionId = ta.SectionId,
                       SectionCode = sec.Code,
                       TechnicalGroupId = ta.TechnicalGroupId,
                       TechnicalTrackName = track.Name,
                       GradeLevelName = g.DisplayName,
                       SubjectId = ta.SubjectId,
                       SubjectCode = sub.Code,
                       SubjectName = sub.Name,
                       TeacherMembershipId = ta.TeacherMembershipId,
                       TeacherDisplayName = u.DisplayName,
                       TeacherEmail = u.Email,
                       CreatedAtUtc = ta.CreatedAtUtc
                   };

        if (academicYearId.HasValue)
        {
            rows = rows.Where(x => x.AcademicYearId == academicYearId.Value);
        }

        foreach (var term in SplitSearchTerms(search))
        {
            var pattern = "%" + EscapeLikePattern(term) + "%";
            rows = rows.Where(x =>
                EF.Functions.ILike(x.TeacherDisplayName, pattern, LikeEscape) ||
                EF.Functions.ILike(x.SubjectName, pattern, LikeEscape) ||
                EF.Functions.ILike(x.GradeLevelName, pattern, LikeEscape) ||
                EF.Functions.ILike(x.SectionCode!, pattern, LikeEscape) ||
                EF.Functions.ILike(x.TechnicalTrackName!, pattern, LikeEscape));
        }

        return rows;
    }

    private static readonly Expression<Func<TeacherAssignmentRow, TeacherAssignmentDto>> ToAssignmentDto =
        x => new TeacherAssignmentDto(
            x.Id,
            x.AcademicYearId,
            x.AcademicYearCode,
            x.SectionId,
            x.SectionCode,
            x.GradeLevelName,
            x.SubjectId,
            x.SubjectCode,
            x.SubjectName,
            x.TeacherMembershipId,
            x.TeacherDisplayName,
            x.TeacherEmail,
            x.CreatedAtUtc,
            x.TechnicalGroupId,
            x.TechnicalTrackName);

    private static string[] SplitSearchTerms(string? search) =>
        string.IsNullOrWhiteSpace(search)
            ? []
            : search.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);

    private static string EscapeLikePattern(string value) =>
        value.Replace(LikeEscape, LikeEscape + LikeEscape, StringComparison.Ordinal)
            .Replace("%", LikeEscape + "%", StringComparison.Ordinal)
            .Replace("_", LikeEscape + "_", StringComparison.Ordinal);

    private sealed class TeacherAssignmentRow
    {
        public Guid Id { get; init; }
        public Guid AcademicYearId { get; init; }
        public string AcademicYearCode { get; init; } = string.Empty;
        public Guid? SectionId { get; init; }
        public string? SectionCode { get; init; }
        public Guid? TechnicalGroupId { get; init; }
        public string? TechnicalTrackName { get; init; }
        public string GradeLevelName { get; init; } = string.Empty;
        public Guid SubjectId { get; init; }
        public string SubjectCode { get; init; } = string.Empty;
        public string SubjectName { get; init; } = string.Empty;
        public Guid TeacherMembershipId { get; init; }
        public string TeacherDisplayName { get; init; } = string.Empty;
        public string TeacherEmail { get; init; } = string.Empty;
        public DateTimeOffset CreatedAtUtc { get; init; }
    }
}

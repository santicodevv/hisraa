using Hisraa.Modules.Modules.Enrollments.Domain;
namespace Hisraa.Modules.Common.Persistence;

/// <summary>Un estudiante activo dentro de una clase (asignación docente).</summary>
public sealed class ClassRosterEntry
{
    public Guid TeacherAssignmentId { get; init; }
    public Guid EnrollmentId { get; init; }
    public Guid StudentId { get; init; }
    public Guid SectionId { get; init; }
}

/// <summary>Clase de un docente: una materia en una sección o un módulo en un grupo técnico.</summary>
public sealed class TeacherClass
{
    public Guid TeacherAssignmentId { get; init; }
    public Guid TeacherMembershipId { get; init; }
    public Guid AcademicYearId { get; init; }
    public string AcademicYearCode { get; init; } = string.Empty;
    public string AcademicYearName { get; init; } = string.Empty;
    public bool IsClosed { get; init; }
    public DateOnly StartDate { get; init; }
    public DateOnly EndDate { get; init; }
    public Guid? SectionId { get; init; }
    public Guid? TechnicalGroupId { get; init; }
    public string? TechnicalTrackName { get; init; }
    public string GradeLevelName { get; init; } = string.Empty;
    public string? SectionCode { get; init; }
    public Guid SubjectId { get; init; }
    public string SubjectName { get; init; } = string.Empty;

    /// <summary>«4.º de Secundaria · Sección A» o «Informática · 4.º de Secundaria».</summary>
    public string Label => TechnicalGroupId is null ? $"{GradeLevelName} · Sección {SectionCode}" : $"{TechnicalTrackName} · {GradeLevelName}";
}

// Única definición de quién está en cada clase; ningún servicio debe repetir su propio filtro por sección.
public sealed partial class ApplicationDbContext
{
    /// <summary>
    /// Estudiantes activos de cada clase. De sección: los de esa sección. De grupo técnico: los del año y grado del
    /// grupo que cursan su técnica, sin importar la sección. Filtrada por matrícula da las clases del estudiante.
    /// </summary>
    public IQueryable<ClassRosterEntry> ClassRoster()
    {
        var bySection =
            from a in TeacherAssignments
            join e in StudentEnrollments on new { a.TenantId, a.SectionId } equals new { e.TenantId, SectionId = (Guid?)e.SectionId }
            where e.Status == EnrollmentStatus.Active
            select new ClassRosterEntry { TeacherAssignmentId = a.Id, EnrollmentId = e.Id, StudentId = e.StudentId, SectionId = e.SectionId };
        var byTechnicalGroup =
            from a in TeacherAssignments
            join g in TechnicalGroups on new { a.TenantId, Id = a.TechnicalGroupId } equals new { g.TenantId, Id = (Guid?)g.Id }
            join e in StudentEnrollments
                on new { g.TenantId, g.AcademicYearId, TechnicalTrackId = (Guid?)g.TechnicalTrackId }
                equals new { e.TenantId, e.AcademicYearId, e.TechnicalTrackId }
            join s in SchoolSections on new { e.TenantId, Id = e.SectionId, g.GradeLevelId } equals new { s.TenantId, s.Id, s.GradeLevelId }
            where e.Status == EnrollmentStatus.Active
            select new ClassRosterEntry { TeacherAssignmentId = a.Id, EnrollmentId = e.Id, StudentId = e.StudentId, SectionId = e.SectionId };
        return bySection.Concat(byTechnicalGroup);
    }

    /// <summary>Clases de un docente. Las técnicas solo se incluyen si el colegio puede consultar ese módulo.</summary>
    public IQueryable<TeacherClass> TeacherClasses(Guid teacherMembershipId, bool includeTechnical) =>
        from a in TeacherAssignments
        join y in AcademicYears on new { a.TenantId, Id = a.AcademicYearId } equals new { y.TenantId, y.Id }
        join subject in Subjects on new { a.TenantId, Id = a.SubjectId } equals new { subject.TenantId, subject.Id }
        join section in SchoolSections on new { a.TenantId, Id = a.SectionId } equals new { section.TenantId, Id = (Guid?)section.Id } into sections
        from s in sections.DefaultIfEmpty()
        join technicalGroup in TechnicalGroups on new { a.TenantId, Id = a.TechnicalGroupId } equals new { technicalGroup.TenantId, Id = (Guid?)technicalGroup.Id } into groups
        from g in groups.DefaultIfEmpty()
        join technicalTrack in TechnicalTracks on new { a.TenantId, Id = (Guid?)g.TechnicalTrackId } equals new { technicalTrack.TenantId, Id = (Guid?)technicalTrack.Id } into tracks
        from t in tracks.DefaultIfEmpty()
        join grade in GradeLevels on new { a.TenantId, Id = a.SectionId != null ? s.GradeLevelId : g.GradeLevelId } equals new { grade.TenantId, grade.Id }
        where a.TeacherMembershipId == teacherMembershipId && (includeTechnical || a.TechnicalGroupId == null)
        select new TeacherClass
        {
            TeacherAssignmentId = a.Id,
            TeacherMembershipId = a.TeacherMembershipId,
            AcademicYearId = y.Id,
            AcademicYearCode = y.Code,
            AcademicYearName = y.Name,
            IsClosed = y.IsClosed,
            StartDate = y.StartDate,
            EndDate = y.EndDate,
            SectionId = a.SectionId,
            TechnicalGroupId = a.TechnicalGroupId,
            TechnicalTrackName = t.Name,
            GradeLevelName = grade.DisplayName,
            SectionCode = s.Code,
            SubjectId = subject.Id,
            SubjectName = subject.Name
        };
}

using System.Security.Cryptography;
using System.Text;
using Hisraa.Modules.Modules.Enrollments.Domain;
using Hisraa.Modules.Modules.Grading.Contracts;
using Hisraa.Modules.Modules.Grading.Domain;
using Microsoft.EntityFrameworkCore;

namespace Hisraa.Modules.Modules.ReportCards.Application;

/// <summary>Lectura compartida por el boletín y la revisión final: qué materias lleva cada estudiante y qué se publicó.</summary>
internal sealed partial class ReportCardsService
{
    /// <summary>Clase que evalúa a la sección: una materia general o un módulo de la técnica que cursan algunos estudiantes.</summary>
    private sealed record SectionClass(Guid AssignmentId, Guid TeacherMembershipId, Guid SubjectId, string SubjectCode, string SubjectName, Guid? TrackId)
    {
        public bool IsTechnical => TrackId is not null;

        /// <summary>El módulo ya se imparte como materia de la sección (carga anterior a las técnicas): cuenta una sola vez.</summary>
        public bool IsDuplicate { get; init; }
        public bool Includes(RosterStudent student) => !IsDuplicate && (TrackId is null || TrackId == student.TrackId);
    }

    private sealed record RosterStudent(Guid EnrollmentId, string StudentCode, string FullName, Guid? TrackId, string? TrackName);

    private sealed record SectionInfo(Guid Id, string Label, string Shift, Guid YearId, string YearName, bool YearClosed);

    private sealed record SectionTutor(Guid MembershipId, int RevisionNumber, string? Name);

    private sealed record SectionPolicy(Guid Id, string Name, int VersionNumber, string RulesJson, decimal? MinPassingScore);

    private sealed record SectionData(
        SectionInfo Section,
        SectionTutor? Tutor,
        SectionPolicy? Policy,
        IReadOnlyList<RosterStudent> Roster,
        IReadOnlyList<SectionClass> Classes,
        IReadOnlyList<GradePeriodPublication> Publications,
        bool TechnicalEnabled)
    {
        public GradePeriodPublication? PublicationOf(SectionClass item, string period) =>
            Publications.SingleOrDefault(x => x.TeacherAssignmentId == item.AssignmentId && x.PeriodCode == period);

        /// <summary>
        /// Con el módulo de técnicas apagado nadie puede publicar esas clases: no se exigen, pero lo ya publicado se conserva.
        /// </summary>
        public bool IsExpected(SectionClass item, string period) =>
            !item.IsTechnical || TechnicalEnabled || PublicationOf(item, period) is not null;

        public SectionClass[] PendingClasses(string period) =>
            Classes.Where(x => !x.IsDuplicate && IsExpected(x, period) && PublicationOf(x, period) is null).ToArray();

        public string RosterFingerprint => GradingWorkflowRules.RosterFingerprint(Roster.Select(x => x.EnrollmentId));

        /// <summary>Debe coincidir byte a byte con <c>app_grading_section_fingerprint</c>, que la verifica al aprobar y publicar.</summary>
        public string? Fingerprint()
        {
            if (Policy is null || Tutor is null) return null;
            var classes = string.Join(",", Classes.OrderBy(x => x.AssignmentId.ToString("D"), StringComparer.Ordinal)
                .Select(x => $"{x.AssignmentId:D}:{x.TeacherMembershipId:D}"));
            var publications = string.Join(",", Publications.Where(x => x.EvaluationPolicyVersionId == Policy.Id)
                .Select(x => x.Id.ToString("D")).Order(StringComparer.Ordinal));
            var source = $"{Section.Id:D}|{Policy.Id:D}|{Tutor.MembershipId:D}:{Tutor.RevisionNumber}|{RosterFingerprint}|{classes}|{publications}";
            return Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(source)));
        }
    }

    private async Task<IReadOnlyList<SectionData>> LoadSectionsAsync(IReadOnlyCollection<Guid> sectionIds, CancellationToken ct)
    {
        var sections = await (from s in dbContext.SchoolSections.AsNoTracking()
                              join y in dbContext.AcademicYears.AsNoTracking() on new { s.TenantId, Id = s.AcademicYearId } equals new { y.TenantId, y.Id }
                              join g in dbContext.GradeLevels.AsNoTracking() on new { s.TenantId, Id = s.GradeLevelId } equals new { g.TenantId, g.Id }
                              where sectionIds.Contains(s.Id)
                              orderby g.OfficialGradeNumber, g.DisplayName, s.Code
                              select new { s.Id, Label = g.DisplayName + " · Sección " + s.Code, s.Shift, YearId = y.Id, YearName = y.Name, y.IsClosed })
            .ToListAsync(ct);
        var tutors = await (from t in dbContext.SectionTutorAssignments.AsNoTracking()
                            join m in dbContext.TenantMemberships.AsNoTracking() on new { t.TenantId, Id = t.TutorMembershipId } equals new { m.TenantId, m.Id }
                            join u in dbContext.Users.AsNoTracking() on m.UserId equals u.Id into users
                            from u in users.DefaultIfEmpty()
                            where sectionIds.Contains(t.SectionId)
                            select new { t.SectionId, t.TutorMembershipId, t.RevisionNumber, Name = u == null ? null : u.DisplayName })
            .ToDictionaryAsync(x => x.SectionId, x => new SectionTutor(x.TutorMembershipId, x.RevisionNumber, x.Name), ct);
        var yearIds = sections.Select(x => x.YearId).Distinct().ToArray();
        var policies = (await dbContext.EvaluationPolicyVersions.AsNoTracking().Where(x => yearIds.Contains(x.AcademicYearId)).ToListAsync(ct))
            .GroupBy(x => x.AcademicYearId)
            .ToDictionary(g => g.Key, g => g.OrderByDescending(x => x.VersionNumber).ThenByDescending(x => x.CreatedAtUtc).ThenByDescending(x => x.Id)
                .Select(x => new SectionPolicy(x.Id, x.Name, x.VersionNumber, x.RulesSpecificationJson, ReadMinPassingScore(x.RulesSpecificationJson))).First());

        // Un año cerrado conserva sus boletines aunque la matrícula ya diga «promovido» o «repitente».
        var roster = await (from e in dbContext.StudentEnrollments.AsNoTracking()
                            join y in dbContext.AcademicYears.AsNoTracking() on new { e.TenantId, Id = e.AcademicYearId } equals new { y.TenantId, y.Id }
                            join s in dbContext.Students.AsNoTracking() on new { e.TenantId, Id = e.StudentId } equals new { s.TenantId, s.Id }
                            join track in dbContext.TechnicalTracks.AsNoTracking() on new { e.TenantId, Id = e.TechnicalTrackId } equals new { track.TenantId, Id = (Guid?)track.Id } into tracks
                            from track in tracks.DefaultIfEmpty()
                            where sectionIds.Contains(e.SectionId) && (e.Status == EnrollmentStatus.Active
                                || (y.IsClosed && (e.Status == EnrollmentStatus.Promoted || e.Status == EnrollmentStatus.Repeated)))
                            orderby s.FirstName, s.LastName
                            select new { e.SectionId, Student = new RosterStudent(e.Id, s.StudentCode, s.FirstName + " " + s.LastName, e.TechnicalTrackId, track == null ? null : track.Name) })
            .ToListAsync(ct);

        var general = await (from a in dbContext.TeacherAssignments.AsNoTracking()
                             join subject in dbContext.Subjects.AsNoTracking() on new { a.TenantId, Id = a.SubjectId } equals new { subject.TenantId, subject.Id }
                             where a.SectionId != null && sectionIds.Contains(a.SectionId.Value)
                             select new { SectionId = a.SectionId!.Value, Class = new SectionClass(a.Id, a.TeacherMembershipId, subject.Id, subject.Code, subject.Name, null) })
            .ToListAsync(ct);
        var technical = await (from a in dbContext.TeacherAssignments.AsNoTracking()
                               join subject in dbContext.Subjects.AsNoTracking() on new { a.TenantId, Id = a.SubjectId } equals new { subject.TenantId, subject.Id }
                               join g in dbContext.TechnicalGroups.AsNoTracking() on new { a.TenantId, Id = a.TechnicalGroupId } equals new { g.TenantId, Id = (Guid?)g.Id }
                               join s in dbContext.SchoolSections.AsNoTracking() on new { g.TenantId, g.AcademicYearId, g.GradeLevelId } equals new { s.TenantId, s.AcademicYearId, s.GradeLevelId }
                               where sectionIds.Contains(s.Id)
                               select new { SectionId = s.Id, Class = new SectionClass(a.Id, a.TeacherMembershipId, subject.Id, subject.Code, subject.Name, g.TechnicalTrackId) })
            .ToListAsync(ct);
        var classes = general.Concat(technical).ToLookup(x => x.SectionId, x => x.Class);
        var assignmentIds = classes.SelectMany(x => x).Select(x => x.AssignmentId).Distinct().ToArray();
        var publications = (await dbContext.GradePeriodPublications.AsNoTracking()
            .Where(x => assignmentIds.Contains(x.TeacherAssignmentId) && x.IsCurrent).ToListAsync(ct)).ToLookup(x => x.TeacherAssignmentId);
        var technicalEnabled = (await entitlements.GetCurrentAsync(ct)).Modules.Any(x => x.Code == "technical" && x.CanRead);
        var students = roster.ToLookup(x => x.SectionId, x => x.Student);

        return sections.Select(s =>
        {
            var sectionStudents = students[s.Id].ToArray();
            // Una técnica solo cuenta para la sección si algún estudiante suyo la cursa.
            var sectionClasses = classes[s.Id].Where(x => !x.IsTechnical || sectionStudents.Any(x.Includes))
                .Select(x => x with { IsDuplicate = x.IsTechnical && classes[s.Id].Any(general => !general.IsTechnical && general.SubjectId == x.SubjectId) })
                .OrderBy(x => x.IsTechnical).ThenBy(x => x.SubjectCode, StringComparer.Ordinal).ToArray();
            return new SectionData(new SectionInfo(s.Id, s.Label, FormatShift(s.Shift.ToString()), s.YearId, s.YearName, s.IsClosed),
                tutors.GetValueOrDefault(s.Id), policies.GetValueOrDefault(s.YearId), sectionStudents, sectionClasses,
                sectionClasses.SelectMany(x => publications[x.AssignmentId]).ToArray(), technicalEnabled);
        }).ToArray();
    }

    /// <summary>Notas vigentes que la base de datos deja leer a este usuario, por estudiante, clase y período.</summary>
    private async Task<Dictionary<(Guid EnrollmentId, Guid AssignmentId, string Period), decimal>> LoadScoresAsync(SectionData data, CancellationToken ct)
    {
        var publications = data.Publications.ToDictionary(x => x.Id);
        var ids = publications.Keys.ToArray();
        var enrollments = data.Roster.Select(x => x.EnrollmentId).ToArray();
        return (await dbContext.PublishedGradeScores.AsNoTracking()
                .Where(x => ids.Contains(x.PublicationId) && enrollments.Contains(x.EnrollmentId))
                .Select(x => new { x.PublicationId, x.EnrollmentId, x.NumericScore }).ToListAsync(ct))
            .ToDictionary(x => (x.EnrollmentId, publications[x.PublicationId].TeacherAssignmentId, publications[x.PublicationId].PeriodCode), x => x.NumericScore);
    }
}

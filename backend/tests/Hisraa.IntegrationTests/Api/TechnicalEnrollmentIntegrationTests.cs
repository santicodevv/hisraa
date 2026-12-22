using System.Net;
using System.Net.Http.Json;
using Hisraa.Api.Contracts;
using Hisraa.IntegrationTests.Evaluation;
using Hisraa.IntegrationTests.Infrastructure;
using Hisraa.Modules.Modules.Academic.Contracts;
using Hisraa.Modules.Modules.Enrollments.Contracts;
using Hisraa.Modules.Modules.Entitlements.Contracts;
using Hisraa.Modules.Modules.Students.Contracts;
using Hisraa.Modules.Modules.TechnicalTracks.Contracts;

namespace Hisraa.IntegrationTests.Api;

/// <summary>
/// Fase 2 de técnicas: cada estudiante de un grado Técnico-Profesional tiene su técnica, sin pasarse del cupo
/// por técnica, grado y año; al pasar de año la conserva. Un colegio sin el módulo no nota ningún cambio.
/// </summary>
[Collection(PostgresDatabaseCollection.Name)]
public sealed class TechnicalEnrollmentIntegrationTests(PostgresIntegrationDatabaseFixture fixture)
{
    private const string Tracks = "/api/tenant/technical-tracks";
    private static readonly string[] WithTechnical = ["students", "academic", "enrollments", "attendance", "grading", "reportcards", "technical"];
    private static readonly string[] WithoutTechnical = ["students", "academic", "enrollments", "attendance", "grading", "reportcards"];

    [Fact]
    public async Task Assignment_RespectsCapacityPerTrackGradeAndYear_AndListsStudentsWithoutTrack()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        await SetModulesAsync(client, school.TenantId, WithTechnical);
        var fourth = await TechnicalGradeAsync(client, school, 10, "4.º Técnico");
        var sectionA = await SectionAsync(client, school, school.YearId, fourth.Id, "A");
        var sectionB = await SectionAsync(client, school, school.YearId, fourth.Id, "B");
        var networks = await SubjectAsync(client, school, "RED-1", "Redes I");
        var informatics = await TrackAsync(client, school, "INF", "Informática", 1);
        var accounting = await TrackAsync(client, school, "CON", "Contabilidad", null);
        await PutAsync<TechnicalTrackDto>(client, school, $"{Tracks}/{informatics.Id}/grade-levels/{fourth.Id}/subjects",
            new UpdateTechnicalPlanRequest([networks.Id]));

        var availability = await AvailabilityAsync(client, school, school.YearId, fourth.Id);
        Assert.Equal((1, 0, (int?)1, true), Tuple(availability.Single(t => t.Id == informatics.Id)));
        Assert.Equal(((int?)null, 0, (int?)null, false), Tuple(availability.Single(t => t.Id == accounting.Id)));

        // Se registra al inscribir; el último cupo de Informática ya no admite a nadie más, ni en otra sección.
        var first = await EnrollAsync(client, school, "TEC-1", sectionA.Id, informatics.Id);
        Assert.Equal((informatics.Id, "Informática", true), (first.TechnicalTrackId, first.TechnicalTrackName, first.RequiresTechnicalTrack));
        var secondStudent = await StudentAsync(client, school, "TEC-2");
        using (var full = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post, "/api/tenant/enrollments",
                   new EnrollStudentRequest(secondStudent.Id, sectionB.Id, TechnicalTrackId: informatics.Id)))
            await EvaluationScenario.AssertProblemAsync(full, HttpStatusCode.Conflict, "TechnicalEnrollment.CapacityExceeded");
        var second = await EvaluationScenario.PostAsync<StudentEnrollmentDto>(client, school.Director, "/api/tenant/enrollments",
            new EnrollStudentRequest(secondStudent.Id, sectionB.Id));
        Assert.Null(second.TechnicalTrackId);

        // Solo los grados Técnico-Profesional cuentan como "sin técnica"; el estudiante del escenario está en un grado general.
        var without = await WithoutTrackAsync(client, school, school.YearId);
        Assert.Equal(second.Id, Assert.Single(without.Items).EnrollmentId);
        Assert.Equal(("4.º Técnico", "B"), (without.Items[0].GradeLevelName, without.Items[0].SectionCode));

        using (var stillFull = await AssignAsync(client, school, second.Id, informatics.Id))
            await EvaluationScenario.AssertProblemAsync(stillFull, HttpStatusCode.Conflict, "TechnicalEnrollment.CapacityExceeded");
        Assert.Equal(accounting.Id, (await AssignOkAsync(client, school, second.Id, accounting.Id)).TechnicalTrackId);
        Assert.Equal(0, (await WithoutTrackAsync(client, school, school.YearId)).TotalCount);

        // Cambiar de técnica libera el lugar anterior, y quitarla deja al estudiante "sin técnica".
        Assert.Equal("Contabilidad", (await AssignOkAsync(client, school, first.Id, accounting.Id)).TechnicalTrackName);
        Assert.Equal("Informática", (await AssignOkAsync(client, school, second.Id, informatics.Id)).TechnicalTrackName);
        Assert.Null((await AssignOkAsync(client, school, first.Id, null)).TechnicalTrackId);
        Assert.Equal(first.Id, Assert.Single((await WithoutTrackAsync(client, school, school.YearId)).Items).EnrollmentId);
        using (var same = await AssignAsync(client, school, first.Id, null))
            await EvaluationScenario.AssertProblemAsync(same, HttpStatusCode.Conflict, "Enrollment.SameTechnicalTrack");

        // Ocupación del año en Académico → Técnicas.
        var page = await GetAsync<TechnicalTrackPageDto>(client, school, $"{Tracks}?academicYearId={school.YearId}");
        Assert.Equal(1, page.Items.Single(t => t.Id == informatics.Id).Plans.Single(p => p.GradeLevelId == fourth.Id).EnrolledCount);
        Assert.Equal(0, (await GetAsync<TechnicalTrackPageDto>(client, school, Tracks)).Items
            .Single(t => t.Id == informatics.Id).Plans.Single(p => p.GradeLevelId == fourth.Id).EnrolledCount);

        // Un retiro libera el cupo.
        using (var withdraw = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post, $"/api/tenant/enrollments/{second.Id}/withdraw"))
            Assert.True(withdraw.IsSuccessStatusCode, await withdraw.Content.ReadAsStringAsync());
        Assert.Equal(1, (await AvailabilityAsync(client, school, school.YearId, fourth.Id)).Single(t => t.Id == informatics.Id).RemainingSeats);
        using (var withdrawn = await AssignAsync(client, school, second.Id, accounting.Id))
            await EvaluationScenario.AssertProblemAsync(withdrawn, HttpStatusCode.Conflict, "TechnicalEnrollment.EnrollmentInactive");

        // Grado general, técnica inactiva y datos inválidos.
        using (var general = await AssignAsync(client, school, school.EnrollmentId, informatics.Id))
            await EvaluationScenario.AssertProblemAsync(general, HttpStatusCode.BadRequest, "TechnicalEnrollment.GradeNotTechnical");
        await PutAsync<TechnicalTrackDto>(client, school, $"{Tracks}/{accounting.Id}", new SaveTechnicalTrackRequest("CON", "Contabilidad", null, false));
        using (var inactive = await AssignAsync(client, school, first.Id, accounting.Id))
            await EvaluationScenario.AssertProblemAsync(inactive, HttpStatusCode.BadRequest, "TechnicalEnrollment.TrackInactive");
        Assert.DoesNotContain(await AvailabilityAsync(client, school, school.YearId, fourth.Id), t => t.Id == accounting.Id);
        using (var empty = await AssignAsync(client, school, first.Id, Guid.Empty))
            Assert.Equal(HttpStatusCode.BadRequest, empty.StatusCode);
        using (var missing = await AssignAsync(client, school, Guid.NewGuid(), informatics.Id))
            await EvaluationScenario.AssertProblemAsync(missing, HttpStatusCode.NotFound, "Enrollment.NotFound");
        foreach (var bad in new[] { "&page=0", "&pageSize=51" })
        {
            using var invalid = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get,
                $"{Tracks}/students-without-track?academicYearId={school.YearId}{bad}");
            await EvaluationScenario.AssertProblemAsync(invalid, HttpStatusCode.BadRequest, "TechnicalEnrollment.InvalidQuery");
        }

        // La ficha del estudiante muestra su técnica.
        var students = await GetAsync<List<StudentDto>>(client, school, "/api/tenant/students");
        var summary = students.Single(s => s.Id == first.StudentId).LatestEnrollment!;
        Assert.Equal((null, null, true), (summary.TechnicalTrackId, summary.TechnicalTrackName, summary.RequiresTechnicalTrack));
    }

    [Fact]
    public async Task Placement_CarriesTheTrackToTheNextYear_AndWarnsWhenTheNewGradeHasNoPlan()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        await SetModulesAsync(client, school.TenantId, WithTechnical);
        var fourth = await TechnicalGradeAsync(client, school, 10, "4.º Técnico");
        var sixth = await TechnicalGradeAsync(client, school, 12, "6.º Técnico");
        var section = await SectionAsync(client, school, school.YearId, fourth.Id, "A");
        var informatics = await TrackAsync(client, school, "INF", "Informática", 45);
        var enrollment = await EnrollAsync(client, school, "TEC-P", section.Id, informatics.Id);

        using (var close = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post, $"/api/tenant/academic/years/{school.YearId}/close"))
            Assert.True(close.IsSuccessStatusCode);
        using (var closed = await AssignAsync(client, school, enrollment.Id, null))
            await EvaluationScenario.AssertProblemAsync(closed, HttpStatusCode.Conflict, "AcademicYear.Closed");
        var year = await EvaluationScenario.PostAsync<AcademicYearDto>(client, school.Director, "/api/tenant/academic/years",
            new CreateAcademicYearRequest("2027-2028", "Año Escolar 2027-2028", new DateOnly(2027, 8, 23), new DateOnly(2028, 6, 24)));
        using (var open = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post, $"/api/tenant/academic/years/{year.Id}/reopen"))
            Assert.True(open.IsSuccessStatusCode);
        var nextSection = await SectionAsync(client, school, year.Id, sixth.Id, "A");
        using (var reinscribe = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post, "/api/tenant/reinscriptions",
                   new SaveReinscriptionsRequest(school.YearId, year.Id, [new ReinscriptionItemRequest(enrollment.Id, "Reinscribed", "Promoted", sixth.Id)])))
            Assert.Equal(HttpStatusCode.OK, reinscribe.StatusCode);

        // La técnica viaja con el estudiante; se avisa porque Informática no tiene plan en 6.º.
        var candidate = (await PlacementAsync(client, school, year.Id)).Candidates.Single(c => c.StudentId == enrollment.StudentId);
        Assert.Equal((informatics.Id, "Informática", true), (candidate.TechnicalTrackId, candidate.TechnicalTrackName, candidate.TechnicalTrackWithoutPlan));
        var networks = await SubjectAsync(client, school, "RED-3", "Redes III");
        await PutAsync<TechnicalTrackDto>(client, school, $"{Tracks}/{informatics.Id}/grade-levels/{sixth.Id}/subjects",
            new UpdateTechnicalPlanRequest([networks.Id]));
        Assert.False((await PlacementAsync(client, school, year.Id)).Candidates.Single(c => c.StudentId == enrollment.StudentId).TechnicalTrackWithoutPlan);

        using (var placed = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post, "/api/tenant/placements",
                   new PlaceStudentsRequest(year.Id, [new PlacementItemRequest(enrollment.StudentId, nextSection.Id)])))
            Assert.True(placed.StatusCode == HttpStatusCode.OK, await placed.Content.ReadAsStringAsync());
        var next = (await GetAsync<List<StudentEnrollmentDto>>(client, school, $"/api/tenant/enrollments?academicYearId={year.Id}"))
            .Single(e => e.StudentId == enrollment.StudentId);
        Assert.Equal((informatics.Id, "Informática"), (next.TechnicalTrackId, next.TechnicalTrackName));
        var history = (await GetAsync<List<StudentEnrollmentDto>>(client, school, $"/api/tenant/enrollments?academicYearId={school.YearId}"))
            .Single(e => e.Id == enrollment.Id);
        Assert.Equal(informatics.Id, history.TechnicalTrackId);
    }

    [Fact]
    public async Task SchoolWithoutModule_SeesNoChange_AndCannotTouchAnotherSchoolsEnrollmentsOrTracks()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var other = await scenario.CreateSchoolAsync(client);
        await SetModulesAsync(client, school.TenantId, WithTechnical);
        await SetModulesAsync(client, other.TenantId, WithoutTechnical);
        var fourth = await TechnicalGradeAsync(client, school, 10, "4.º Técnico");
        var section = await SectionAsync(client, school, school.YearId, fourth.Id, "A");
        var informatics = await TrackAsync(client, school, "INF", "Informática", 45);
        var mine = await EnrollAsync(client, school, "TEC-M", section.Id, informatics.Id);

        // Sin el módulo: las rutas no existen y una inscripción con técnica se rechaza; sin técnica, todo igual que antes.
        var otherGrade = await TechnicalGradeAsync(client, other, 10, "4.º Técnico");
        var otherSection = await SectionAsync(client, other, other.YearId, otherGrade.Id, "A");
        foreach (var path in new[] { $"{Tracks}/availability?academicYearId={other.YearId}&gradeLevelId={otherGrade.Id}",
                     $"{Tracks}/students-without-track?academicYearId={other.YearId}" })
        {
            using var hidden = await EvaluationScenario.SendAsync(client, other.Director, HttpMethod.Get, path);
            await EvaluationScenario.AssertProblemAsync(hidden, HttpStatusCode.NotFound, "Entitlement.ModuleDisabled");
        }

        using (var hiddenPut = await AssignAsync(client, other, other.EnrollmentId, informatics.Id))
            await EvaluationScenario.AssertProblemAsync(hiddenPut, HttpStatusCode.NotFound, "Entitlement.ModuleDisabled");
        var otherStudent = await StudentAsync(client, other, "OTH-1");
        using (var withTrack = await EvaluationScenario.SendAsync(client, other.Director, HttpMethod.Post, "/api/tenant/enrollments",
                   new EnrollStudentRequest(otherStudent.Id, otherSection.Id, TechnicalTrackId: informatics.Id)))
            await EvaluationScenario.AssertProblemAsync(withTrack, HttpStatusCode.Forbidden, "Entitlement.ReadOnly");
        var plain = await EvaluationScenario.PostAsync<StudentEnrollmentDto>(client, other.Director, "/api/tenant/enrollments",
            new EnrollStudentRequest(otherStudent.Id, otherSection.Id));
        Assert.Null(plain.TechnicalTrackId);

        // Con el módulo, el otro colegio tampoco alcanza la matrícula ni la técnica ajenas.
        await SetModulesAsync(client, other.TenantId, WithTechnical);
        using (var foreignEnrollment = await AssignAsync(client, other, mine.Id, null))
            await EvaluationScenario.AssertProblemAsync(foreignEnrollment, HttpStatusCode.NotFound, "Enrollment.NotFound");
        using (var foreignTrack = await AssignAsync(client, other, plain.Id, informatics.Id))
            await EvaluationScenario.AssertProblemAsync(foreignTrack, HttpStatusCode.NotFound, "TechnicalTrack.NotFound");
        Assert.Empty(await AvailabilityAsync(client, other, other.YearId, otherGrade.Id));
        Assert.Equal(plain.Id, Assert.Single((await WithoutTrackAsync(client, other, other.YearId)).Items).EnrollmentId);
        Assert.Equal(0, (await WithoutTrackAsync(client, school, school.YearId)).TotalCount);

        // Apagar el módulo no borra la técnica, y la matrícula sigue funcionando (cambio de sección incluido).
        await SetModulesAsync(client, school.TenantId, WithoutTechnical);
        var sectionB = await SectionAsync(client, school, school.YearId, fourth.Id, "B");
        using (var transfer = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post,
                   $"/api/tenant/enrollments/{mine.Id}/transfer-section", new TransferStudentSectionRequest(sectionB.Id)))
            Assert.True(transfer.IsSuccessStatusCode, await transfer.Content.ReadAsStringAsync());
        await SetModulesAsync(client, school.TenantId, WithTechnical);
        var kept = (await GetAsync<List<StudentEnrollmentDto>>(client, school, $"/api/tenant/enrollments?academicYearId={school.YearId}"))
            .Single(e => e.Id == mine.Id);
        Assert.Equal((informatics.Id, sectionB.Id), (kept.TechnicalTrackId, kept.SectionId));

        // Con el módulo activo, pasar a un grado general le quita la técnica.
        using (var toGeneral = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post,
                   $"/api/tenant/enrollments/{mine.Id}/transfer-section", new TransferStudentSectionRequest(school.SectionId)))
            Assert.True(toGeneral.IsSuccessStatusCode, await toGeneral.Content.ReadAsStringAsync());
        var moved = (await GetAsync<List<StudentEnrollmentDto>>(client, school, $"/api/tenant/enrollments?academicYearId={school.YearId}"))
            .Single(e => e.Id == mine.Id);
        Assert.Equal(((Guid?)null, false), (moved.TechnicalTrackId, moved.RequiresTechnicalTrack));

        // Las secciones de la inscripción indican la modalidad del grado (el portal decide si pide técnica).
        var overview = await GetAsync<EnrollmentsOverviewDto>(client, school, $"/api/tenant/enrollments/overview?academicYearId={school.YearId}");
        Assert.Equal("TechnicalProfessional", overview.SectionCapacities.Single(s => s.SectionId == section.Id).GradeModality);
        Assert.Equal("General", overview.SectionCapacities.Single(s => s.SectionId == school.SectionId).GradeModality);
    }

    private static (int? Capacity, int Enrolled, int? Remaining, bool HasPlan) Tuple(TechnicalTrackAvailabilityDto t) =>
        (t.Capacity, t.EnrolledCount, t.RemainingSeats, t.HasPlan);

    private static Task<GradeLevelDto> TechnicalGradeAsync(HttpClient client, EvaluationScenario.School school, int number, string name) =>
        EvaluationScenario.PostAsync<GradeLevelDto>(client, school.Director, "/api/tenant/academic/grade-levels",
            new CreateGradeLevelRequest("Secondary", number, $"T{Guid.NewGuid():N}"[..8], name, "SecondCycle", "TechnicalProfessional"));

    private static Task<SchoolSectionDto> SectionAsync(HttpClient client, EvaluationScenario.School school, Guid yearId, Guid gradeId, string code) =>
        EvaluationScenario.PostAsync<SchoolSectionDto>(client, school.Director, "/api/tenant/academic/sections",
            new CreateSchoolSectionRequest(yearId, gradeId, code, "Morning", 30));

    private static Task<SubjectDto> SubjectAsync(HttpClient client, EvaluationScenario.School school, string code, string name) =>
        EvaluationScenario.PostAsync<SubjectDto>(client, school.Director, "/api/tenant/academic/subjects",
            new CreateSubjectRequest($"{code}-{Guid.NewGuid():N}"[..12], name, true));

    private static Task<TechnicalTrackDto> TrackAsync(HttpClient client, EvaluationScenario.School school, string code, string name, int? capacity) =>
        EvaluationScenario.PostAsync<TechnicalTrackDto>(client, school.Director, Tracks, new SaveTechnicalTrackRequest(code, name, capacity, null));

    private static Task<StudentDto> StudentAsync(HttpClient client, EvaluationScenario.School school, string code) =>
        EvaluationScenario.PostAsync<StudentDto>(client, school.Director, "/api/tenant/students",
            new CreateStudentRequest($"{code}-{Guid.NewGuid():N}"[..12], "Estudiante", code, new DateOnly(2010, 5, 4)));

    private static async Task<StudentEnrollmentDto> EnrollAsync(HttpClient client, EvaluationScenario.School school, string code, Guid sectionId, Guid? trackId)
    {
        var student = await StudentAsync(client, school, code);
        return await EvaluationScenario.PostAsync<StudentEnrollmentDto>(client, school.Director, "/api/tenant/enrollments",
            new EnrollStudentRequest(student.Id, sectionId, TechnicalTrackId: trackId));
    }

    private static Task<HttpResponseMessage> AssignAsync(HttpClient client, EvaluationScenario.School school, Guid enrollmentId, Guid? trackId) =>
        EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Put, $"{Tracks}/enrollments/{enrollmentId}",
            new AssignEnrollmentTechnicalTrackRequest(trackId));

    private static Task<EnrollmentTechnicalTrackDto> AssignOkAsync(HttpClient client, EvaluationScenario.School school, Guid enrollmentId, Guid? trackId) =>
        PutAsync<EnrollmentTechnicalTrackDto>(client, school, $"{Tracks}/enrollments/{enrollmentId}", new AssignEnrollmentTechnicalTrackRequest(trackId));

    private static Task<List<TechnicalTrackAvailabilityDto>> AvailabilityAsync(HttpClient client, EvaluationScenario.School school, Guid yearId, Guid gradeId) =>
        GetAsync<List<TechnicalTrackAvailabilityDto>>(client, school, $"{Tracks}/availability?academicYearId={yearId}&gradeLevelId={gradeId}");

    private static Task<StudentsWithoutTechnicalTrackPageDto> WithoutTrackAsync(HttpClient client, EvaluationScenario.School school, Guid yearId) =>
        GetAsync<StudentsWithoutTechnicalTrackPageDto>(client, school, $"{Tracks}/students-without-track?academicYearId={yearId}");

    private static Task<PlacementOverviewDto> PlacementAsync(HttpClient client, EvaluationScenario.School school, Guid yearId) =>
        GetAsync<PlacementOverviewDto>(client, school, $"/api/tenant/placements?academicYearId={yearId}");

    private static async Task<T> GetAsync<T>(HttpClient client, EvaluationScenario.School school, string path)
    {
        using var response = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get, path);
        Assert.True(response.StatusCode == HttpStatusCode.OK, await response.Content.ReadAsStringAsync());
        return (await response.Content.ReadFromJsonAsync<T>())!;
    }

    private static async Task<T> PutAsync<T>(HttpClient client, EvaluationScenario.School school, string path, object body)
    {
        using var response = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Put, path, body);
        Assert.True(response.StatusCode == HttpStatusCode.OK, await response.Content.ReadAsStringAsync());
        return (await response.Content.ReadFromJsonAsync<T>())!;
    }

    private static async Task SetModulesAsync(HttpClient client, Guid institutionId, string[] modules)
    {
        var admin = new EvaluationScenario.Actor($"admin-tech-{Guid.NewGuid():N}", $"admin-{Guid.NewGuid():N}@example.test", "admin.localhost:3000", "PlatformAdmin");
        using (var me = await EvaluationScenario.SendAsync(client, admin with { Host = "localhost:3000" }, HttpMethod.Get, "/api/me"))
            Assert.Equal(HttpStatusCode.OK, me.StatusCode);
        using var current = await EvaluationScenario.SendAsync(client, admin, HttpMethod.Get, $"/api/platform/institution-management/{institutionId}/modules");
        Assert.Equal(HttpStatusCode.OK, current.StatusCode);
        var version = (await current.Content.ReadFromJsonAsync<InstitutionModulesDto>())!.Version;
        using var updated = await EvaluationScenario.SendAsync(client, admin, HttpMethod.Put, $"/api/platform/institution-management/{institutionId}/modules",
            new UpdateInstitutionModulesCommand(modules, version));
        Assert.True(updated.StatusCode == HttpStatusCode.OK, await updated.Content.ReadAsStringAsync());
    }
}

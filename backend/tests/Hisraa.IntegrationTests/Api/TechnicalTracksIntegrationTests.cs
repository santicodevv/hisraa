using System.Net;
using System.Net.Http.Json;
using Hisraa.Api.Contracts;
using Hisraa.IntegrationTests.Evaluation;
using Hisraa.IntegrationTests.Infrastructure;
using Hisraa.Modules.Modules.Academic.Contracts;
using Hisraa.Modules.Modules.Entitlements.Contracts;
using Hisraa.Modules.Modules.TechnicalTracks.Contracts;

namespace Hisraa.IntegrationTests.Api;

/// <summary>
/// Fase 1 de técnicas: el colegio con el módulo crea sus técnicas con cupo y plan por grado.
/// Un colegio sin el módulo no las ve y su plan por grado funciona igual que antes.
/// </summary>
[Collection(PostgresDatabaseCollection.Name)]
public sealed class TechnicalTracksIntegrationTests(PostgresIntegrationDatabaseFixture fixture)
{
    private const string Tracks = "/api/tenant/technical-tracks";
    private static readonly string[] WithTechnical = ["students", "academic", "enrollments", "attendance", "grading", "reportcards", "technical"];
    private static readonly string[] WithoutTechnical = ["students", "academic", "enrollments", "attendance", "grading", "reportcards"];

    [Fact]
    public async Task SchoolWithModule_CreatesTracks_WithCapacityAndPlanPerTechnicalGrade()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        await SetModulesAsync(client, school.TenantId, WithTechnical);
        var fourth = await TechnicalGradeAsync(client, school, 10, "4.º de Secundaria");
        var sixth = await TechnicalGradeAsync(client, school, 12, "6.º Técnico");
        var networks = await SubjectAsync(client, school, "RED-1", "Redes I", technical: true);
        var programming = await SubjectAsync(client, school, "PRO-1", "Programación I", technical: true);
        var networks2 = await SubjectAsync(client, school, "RED-2", "Redes II", technical: true);

        var options = await GetAsync<TechnicalTrackOptionsDto>(client, school, $"{Tracks}/options");
        Assert.Equal(new[] { fourth.Id, sixth.Id }, options.Grades.Select(g => g.Id));
        Assert.Equal(new[] { programming.Id, networks.Id, networks2.Id }.Order(), options.Subjects.Select(s => s.Id).Order());
        Assert.DoesNotContain(options.Subjects, s => s.Id == school.SubjectId);

        var created = await EvaluationScenario.PostAsync<TechnicalTrackDto>(client, school.Director, Tracks,
            new SaveTechnicalTrackRequest(" inf ", "Informática", 45, null));
        Assert.Equal(("INF", "Informática", 45, true), (created.Code, created.Name, created.Capacity, created.IsActive));
        Assert.Equal(new[] { fourth.Id, sixth.Id }, created.Plans.Select(p => p.GradeLevelId));
        Assert.All(created.Plans, plan => Assert.Empty(plan.SubjectIds));

        var planned = await PutAsync<TechnicalTrackDto>(client, school, $"{Tracks}/{created.Id}/grade-levels/{fourth.Id}/subjects",
            new UpdateTechnicalPlanRequest([networks.Id, programming.Id, networks.Id]));
        Assert.Equal(new[] { networks.Id, programming.Id }.Order(), planned.Plans.Single(p => p.GradeLevelId == fourth.Id).SubjectIds.Order());
        planned = await PutAsync<TechnicalTrackDto>(client, school, $"{Tracks}/{created.Id}/grade-levels/{sixth.Id}/subjects",
            new UpdateTechnicalPlanRequest([networks2.Id]));
        planned = await PutAsync<TechnicalTrackDto>(client, school, $"{Tracks}/{created.Id}/grade-levels/{fourth.Id}/subjects",
            new UpdateTechnicalPlanRequest([networks.Id]));
        Assert.Equal([networks.Id], planned.Plans.Single(p => p.GradeLevelId == fourth.Id).SubjectIds);
        Assert.Equal([networks2.Id], planned.Plans.Single(p => p.GradeLevelId == sixth.Id).SubjectIds);

        // Sin límite de cupo, editar, desactivar y la búsqueda paginada.
        var accounting = await EvaluationScenario.PostAsync<TechnicalTrackDto>(client, school.Director, Tracks,
            new SaveTechnicalTrackRequest("CON", "Contabilidad", null, null));
        Assert.Null(accounting.Capacity);
        var edited = await PutAsync<TechnicalTrackDto>(client, school, $"{Tracks}/{accounting.Id}",
            new SaveTechnicalTrackRequest("CONT", "Contabilidad y Finanzas", 25, false));
        Assert.Equal(("CONT", 25, false), (edited.Code, edited.Capacity, edited.IsActive));

        var page = await GetAsync<TechnicalTrackPageDto>(client, school, $"{Tracks}?page=1&pageSize=1");
        Assert.Equal(2, page.TotalCount);
        Assert.Equal(created.Id, Assert.Single(page.Items).Id);
        var search = await GetAsync<TechnicalTrackPageDto>(client, school, $"{Tracks}?search=finanz");
        Assert.Equal(accounting.Id, Assert.Single(search.Items).Id);
        Assert.Empty((await GetAsync<TechnicalTrackPageDto>(client, school, $"{Tracks}?search=100%25")).Items);
    }

    [Fact]
    public async Task Validations_RejectDuplicates_GeneralSubjects_NonTechnicalGrades_AndBadInput()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        await SetModulesAsync(client, school.TenantId, WithTechnical);
        var fourth = await TechnicalGradeAsync(client, school, 10, "4.º de Secundaria");
        var networks = await SubjectAsync(client, school, "RED-V", "Redes", technical: true);
        var track = await EvaluationScenario.PostAsync<TechnicalTrackDto>(client, school.Director, Tracks,
            new SaveTechnicalTrackRequest("INF", "Informática", 45, null));

        using (var duplicate = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post, Tracks,
                   new SaveTechnicalTrackRequest("inf", "Otra", null, null)))
            await EvaluationScenario.AssertProblemAsync(duplicate, HttpStatusCode.Conflict, "TechnicalTrack.DuplicateCode");
        foreach (var capacity in new[] { 0, -3, 1001 })
        {
            using var invalid = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post, Tracks,
                new SaveTechnicalTrackRequest("X" + capacity, "Cupo inválido", capacity, null));
            Assert.Equal(HttpStatusCode.BadRequest, invalid.StatusCode);
        }

        using (var blank = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post, Tracks,
                   new SaveTechnicalTrackRequest(" ", "Sin código", null, null)))
            Assert.Equal(HttpStatusCode.BadRequest, blank.StatusCode);

        // La materia general de la sección no entra en el plan de una técnica.
        using (var general = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Put,
                   $"{Tracks}/{track.Id}/grade-levels/{fourth.Id}/subjects", new UpdateTechnicalPlanRequest([school.SubjectId])))
            await EvaluationScenario.AssertProblemAsync(general, HttpStatusCode.BadRequest, "TechnicalPlan.SubjectNotTechnical");

        // El grado del escenario es de modalidad general.
        var generalGrade = (await GetAsync<AcademicStructureOverviewDto>(client, school, "/api/tenant/academic/overview"))
            .GradeLevels.Single(g => g.Code == "S5");
        using (var notTechnical = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Put,
                   $"{Tracks}/{track.Id}/grade-levels/{generalGrade.Id}/subjects", new UpdateTechnicalPlanRequest([networks.Id])))
            await EvaluationScenario.AssertProblemAsync(notTechnical, HttpStatusCode.BadRequest, "TechnicalPlan.GradeNotTechnical");

        using (var missing = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Put,
                   $"{Tracks}/{Guid.NewGuid()}/grade-levels/{fourth.Id}/subjects", new UpdateTechnicalPlanRequest([networks.Id])))
            await EvaluationScenario.AssertProblemAsync(missing, HttpStatusCode.NotFound, "TechnicalTrack.NotFound");
        using (var nullList = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Put,
                   $"{Tracks}/{track.Id}/grade-levels/{fourth.Id}/subjects", new UpdateTechnicalPlanRequest(null)))
            Assert.Equal(HttpStatusCode.BadRequest, nullList.StatusCode);
        foreach (var bad in new[] { "?page=0", "?pageSize=51" })
        {
            using var invalid = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get, Tracks + bad);
            await EvaluationScenario.AssertProblemAsync(invalid, HttpStatusCode.BadRequest, "TechnicalTrack.InvalidQuery");
        }

        // Con el módulo, una materia técnica nueva no entra en el plan del grado: se planifica en su técnica.
        using (var gradePlan = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Put,
                   $"/api/tenant/academic/grade-levels/{fourth.Id}/subjects", new UpdateGradePlanRequest([networks.Id])))
            await EvaluationScenario.AssertProblemAsync(gradePlan, HttpStatusCode.BadRequest, "GradePlan.TechnicalSubject");
    }

    [Fact]
    public async Task SchoolWithoutModule_DoesNotSeeTracks_AndKeepsItsGradePlan_WhileDataStaysIsolated()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var other = await scenario.CreateSchoolAsync(client);
        await SetModulesAsync(client, school.TenantId, WithTechnical);
        await SetModulesAsync(client, other.TenantId, WithoutTechnical);

        var otherAccess = await GetAsync<EffectiveAccessDto>(client, other, "/api/tenant/capabilities");
        Assert.Equal(ModuleStates.Disabled, otherAccess.Modules.Single(m => m.Code == "technical").State);
        Assert.Equal(ModuleStates.Enabled,
            (await GetAsync<EffectiveAccessDto>(client, school, "/api/tenant/capabilities")).Modules.Single(m => m.Code == "technical").State);

        foreach (var path in new[] { Tracks, $"{Tracks}/options" })
        {
            using var hidden = await EvaluationScenario.SendAsync(client, other.Director, HttpMethod.Get, path);
            await EvaluationScenario.AssertProblemAsync(hidden, HttpStatusCode.NotFound, "Entitlement.ModuleDisabled");
        }

        using (var create = await EvaluationScenario.SendAsync(client, other.Director, HttpMethod.Post, Tracks,
                   new SaveTechnicalTrackRequest("INF", "Informática", 45, null)))
            await EvaluationScenario.AssertProblemAsync(create, HttpStatusCode.NotFound, "Entitlement.ModuleDisabled");

        // Sin el módulo, el plan del grado acepta materias técnicas como hasta ahora.
        var otherGrade = await TechnicalGradeAsync(client, other, 10, "4.º de Secundaria");
        var otherTechnical = await SubjectAsync(client, other, "TEC-O", "Taller técnico", technical: true);
        using (var gradePlan = await EvaluationScenario.SendAsync(client, other.Director, HttpMethod.Put,
                   $"/api/tenant/academic/grade-levels/{otherGrade.Id}/subjects", new UpdateGradePlanRequest([otherTechnical.Id])))
            Assert.Equal(HttpStatusCode.OK, gradePlan.StatusCode);

        // Aislamiento: cada colegio solo ve sus técnicas, incluso con el mismo código.
        await SetModulesAsync(client, other.TenantId, WithTechnical);
        var fourth = await TechnicalGradeAsync(client, school, 10, "4.º de Secundaria");
        var networks = await SubjectAsync(client, school, "RED-I", "Redes", technical: true);
        var mine = await EvaluationScenario.PostAsync<TechnicalTrackDto>(client, school.Director, Tracks,
            new SaveTechnicalTrackRequest("INF", "Informática", 45, null));
        await PutAsync<TechnicalTrackDto>(client, school, $"{Tracks}/{mine.Id}/grade-levels/{fourth.Id}/subjects",
            new UpdateTechnicalPlanRequest([networks.Id]));
        var theirs = await EvaluationScenario.PostAsync<TechnicalTrackDto>(client, other.Director, Tracks,
            new SaveTechnicalTrackRequest("INF", "Informática", 30, null));
        await PutAsync<TechnicalTrackDto>(client, other, $"{Tracks}/{theirs.Id}/grade-levels/{otherGrade.Id}/subjects",
            new UpdateTechnicalPlanRequest([otherTechnical.Id]));

        Assert.Equal(theirs.Id, Assert.Single((await GetAsync<TechnicalTrackPageDto>(client, other, Tracks)).Items).Id);
        using (var foreignTrack = await EvaluationScenario.SendAsync(client, other.Director, HttpMethod.Put, $"{Tracks}/{mine.Id}",
                   new SaveTechnicalTrackRequest("INF", "Robada", 1, true)))
            await EvaluationScenario.AssertProblemAsync(foreignTrack, HttpStatusCode.NotFound, "TechnicalTrack.NotFound");
        using (var foreignGrade = await EvaluationScenario.SendAsync(client, other.Director, HttpMethod.Put,
                   $"{Tracks}/{theirs.Id}/grade-levels/{fourth.Id}/subjects", new UpdateTechnicalPlanRequest([otherTechnical.Id])))
            await EvaluationScenario.AssertProblemAsync(foreignGrade, HttpStatusCode.NotFound, "GradeLevel.NotFound");
        using (var foreignSubject = await EvaluationScenario.SendAsync(client, other.Director, HttpMethod.Put,
                   $"{Tracks}/{theirs.Id}/grade-levels/{otherGrade.Id}/subjects", new UpdateTechnicalPlanRequest([networks.Id])))
            await EvaluationScenario.AssertProblemAsync(foreignSubject, HttpStatusCode.BadRequest, "TechnicalPlan.UnknownSubject");

        await scenario.AssertIsolationAsync("technical_tracks", school, other);
        await scenario.AssertIsolationAsync("technical_track_subjects", school, other);

        // Apagar el módulo no borra nada: al volver a habilitarlo, la técnica sigue ahí con su plan.
        await SetModulesAsync(client, school.TenantId, WithoutTechnical);
        using (var off = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get, Tracks))
            await EvaluationScenario.AssertProblemAsync(off, HttpStatusCode.NotFound, "Entitlement.ModuleDisabled");
        await SetModulesAsync(client, school.TenantId, WithTechnical);
        var back = Assert.Single((await GetAsync<TechnicalTrackPageDto>(client, school, Tracks)).Items);
        Assert.Equal([networks.Id], back.Plans.Single(p => p.GradeLevelId == fourth.Id).SubjectIds);
    }

    private static Task<GradeLevelDto> TechnicalGradeAsync(HttpClient client, EvaluationScenario.School school, int number, string name) =>
        EvaluationScenario.PostAsync<GradeLevelDto>(client, school.Director, "/api/tenant/academic/grade-levels",
            new CreateGradeLevelRequest("Secondary", number, $"T{Guid.NewGuid():N}"[..8], name, "SecondCycle", "TechnicalProfessional"));

    private static Task<SubjectDto> SubjectAsync(HttpClient client, EvaluationScenario.School school, string code, string name, bool technical) =>
        EvaluationScenario.PostAsync<SubjectDto>(client, school.Director, "/api/tenant/academic/subjects",
            new CreateSubjectRequest($"{code}-{Guid.NewGuid():N}"[..12], name, technical));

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

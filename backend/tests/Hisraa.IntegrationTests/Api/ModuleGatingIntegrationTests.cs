using System.Net;
using System.Net.Http.Json;
using Hisraa.IntegrationTests.Evaluation;
using Hisraa.IntegrationTests.Infrastructure;
using Hisraa.Modules.Modules.Entitlements.Contracts;

namespace Hisraa.IntegrationTests.Api;

/// <summary>
/// Un módulo que el colegio no contrató no existe para él: su API responde 404 y capabilities lo marca
/// como <c>Disabled</c>. Un colegio con el módulo contratado no nota ningún cambio.
/// </summary>
[Collection(PostgresDatabaseCollection.Name)]
public sealed class ModuleGatingIntegrationTests(PostgresIntegrationDatabaseFixture fixture)
{
    private static readonly string[] WithoutAttendance = ["students", "academic", "enrollments", "grading", "reportcards"];

    [Fact]
    public async Task ModuleNotContracted_IsHiddenFromApi_WhileOtherSchoolKeepsIt()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var withModule = await scenario.CreateSchoolAsync(client);
        var withoutModule = await scenario.CreateSchoolAsync(client);
        await SetModulesAsync(client, withoutModule.TenantId, WithoutAttendance);

        var access = await CapabilitiesAsync(client, withoutModule.Director);
        var attendance = access.Modules.Single(x => x.Code == "attendance");
        Assert.Equal(ModuleStates.Disabled, attendance.State);
        Assert.False(attendance.CanRead);
        Assert.False(attendance.CanWrite);
        Assert.Equal(ModuleStates.Enabled, access.Modules.Single(x => x.Code == "grading").State);

        using (var hidden = await EvaluationScenario.SendAsync(client, withoutModule.Director, HttpMethod.Get, "/api/tenant/attendance/courses"))
            await EvaluationScenario.AssertProblemAsync(hidden, HttpStatusCode.NotFound, "Entitlement.ModuleDisabled");

        // El otro colegio conserva el módulo y su API.
        Assert.Equal(ModuleStates.Enabled, (await CapabilitiesAsync(client, withModule.Director)).Modules.Single(x => x.Code == "attendance").State);
        using (var visible = await EvaluationScenario.SendAsync(client, withModule.Director, HttpMethod.Get, "/api/tenant/attendance/courses"))
            Assert.Equal(HttpStatusCode.OK, visible.StatusCode);

        // Los módulos contratados del colegio sin asistencia siguen funcionando.
        using (var grading = await EvaluationScenario.SendAsync(client, withoutModule.Director, HttpMethod.Get, "/api/tenant/grading/courses"))
            Assert.Equal(HttpStatusCode.OK, grading.StatusCode);
    }

    [Fact]
    public async Task SchoolYearOptions_StayAvailable_WhenAcademicIsNotContracted()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        await SetModulesAsync(client, school.TenantId, ["students"]);

        using (var overview = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get, "/api/tenant/academic/overview"))
            await EvaluationScenario.AssertProblemAsync(overview, HttpStatusCode.NotFound, "Entitlement.ModuleDisabled");
        using (var options = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get, "/api/tenant/academic/years/options"))
            Assert.Equal(HttpStatusCode.OK, options.StatusCode);
        using (var students = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get, "/api/tenant/students"))
            Assert.Equal(HttpStatusCode.OK, students.StatusCode);

        // Sin "academic" tampoco quedan contratados los módulos que dependen de él.
        var access = await CapabilitiesAsync(client, school.Director);
        Assert.All(access.Modules.Where(x => x.Code is "academic" or "enrollments" or "attendance" or "grading" or "reportcards"),
            x => Assert.Equal(ModuleStates.Disabled, x.State));
        Assert.Equal(ModuleStates.Enabled, access.Modules.Single(x => x.Code == "students").State);
    }

    private static async Task SetModulesAsync(HttpClient client, Guid institutionId, string[] modules)
    {
        var admin = new EvaluationScenario.Actor($"admin-gating-{Guid.NewGuid():N}", $"admin-{Guid.NewGuid():N}@example.test", "admin.localhost:3000", "PlatformAdmin");
        using (var me = await EvaluationScenario.SendAsync(client, admin with { Host = "localhost:3000" }, HttpMethod.Get, "/api/me"))
            Assert.Equal(HttpStatusCode.OK, me.StatusCode);
        using var current = await EvaluationScenario.SendAsync(client, admin, HttpMethod.Get, $"/api/platform/institution-management/{institutionId}/modules");
        Assert.Equal(HttpStatusCode.OK, current.StatusCode);
        var version = (await current.Content.ReadFromJsonAsync<InstitutionModulesDto>())!.Version;
        using var updated = await EvaluationScenario.SendAsync(client, admin, HttpMethod.Put, $"/api/platform/institution-management/{institutionId}/modules",
            new UpdateInstitutionModulesCommand(modules, version));
        Assert.Equal(HttpStatusCode.OK, updated.StatusCode);
    }

    private static async Task<EffectiveAccessDto> CapabilitiesAsync(HttpClient client, EvaluationScenario.Actor actor)
    {
        using var response = await EvaluationScenario.SendAsync(client, actor, HttpMethod.Get, "/api/tenant/capabilities");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<EffectiveAccessDto>())!;
    }
}

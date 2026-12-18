using System.Net;
using System.Net.Http.Json;
using Hisraa.Api.Contracts;
using Hisraa.IntegrationTests.Evaluation;
using Hisraa.IntegrationTests.Infrastructure;
using Hisraa.Modules.Modules.Academic.Contracts;

namespace Hisraa.IntegrationTests.Api;

[Collection(PostgresDatabaseCollection.Name)]
public sealed class SchoolYearOptionsIntegrationTests(PostgresIntegrationDatabaseFixture fixture)
{
    private const string OptionsPath = "/api/tenant/academic/years/options";

    [Fact]
    public async Task YearOptions_ReturnOnlyOwnYears_WithCurrentAndNextYear()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var schoolA = await scenario.CreateSchoolAsync(client);
        var schoolB = await scenario.CreateSchoolAsync(client);

        // El año siguiente se crea cerrado: el actual sigue siendo 2026-2027 (abierto).
        var nextYear = await EvaluationScenario.PostAsync<AcademicYearDto>(client, schoolA.Director, "/api/tenant/academic/years",
            new CreateAcademicYearRequest("2027-2028", "Año Escolar 2027-2028", new DateOnly(2027, 8, 23), new DateOnly(2028, 6, 23)));

        var optionsA = await OptionsAsync(client, schoolA.Director);
        Assert.Equal([nextYear.Id, schoolA.YearId], optionsA.Years.Select(y => y.Id));
        Assert.Equal(schoolA.YearId, optionsA.CurrentYearId);
        Assert.Equal(nextYear.Id, optionsA.NextYearId);
        Assert.True(optionsA.Years.Single(y => y.Id == nextYear.Id).IsClosed);

        // Aislamiento: el colegio B solo ve su propio año y no tiene año siguiente.
        var optionsB = await OptionsAsync(client, schoolB.Director);
        Assert.Equal([schoolB.YearId], optionsB.Years.Select(y => y.Id));
        Assert.Equal(schoolB.YearId, optionsB.CurrentYearId);
        Assert.Null(optionsB.NextYearId);
        Assert.DoesNotContain(optionsB.Years, y => y.Id == schoolA.YearId || y.Id == nextYear.Id);
    }

    [Fact]
    public async Task YearOptions_AreReadableByTeachers_AndRequireAMembership()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var teacher = new EvaluationScenario.Actor($"teacher-{Guid.NewGuid():N}", $"teacher-{Guid.NewGuid():N}@example.test", school.Director.Host);
        await scenario.AssignTeacherAsync(client, school, teacher);

        var options = await OptionsAsync(client, teacher);
        Assert.Equal(school.YearId, options.CurrentYearId);

        var outsider = new EvaluationScenario.Actor($"outsider-{Guid.NewGuid():N}", $"outsider-{Guid.NewGuid():N}@example.test", school.Director.Host);
        using (var me = await EvaluationScenario.SendAsync(client, outsider with { Host = "localhost:3000" }, HttpMethod.Get, "/api/me"))
            Assert.Equal(HttpStatusCode.OK, me.StatusCode);
        using var denied = await EvaluationScenario.SendAsync(client, outsider, HttpMethod.Get, OptionsPath);
        Assert.Contains(denied.StatusCode, new[] { HttpStatusCode.Forbidden, HttpStatusCode.NotFound, HttpStatusCode.Unauthorized });
    }

    private static async Task<SchoolYearOptionsDto> OptionsAsync(HttpClient client, EvaluationScenario.Actor actor)
    {
        using var response = await EvaluationScenario.SendAsync(client, actor, HttpMethod.Get, OptionsPath);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<SchoolYearOptionsDto>())!;
    }
}

using System.Net;
using System.Net.Http.Json;
using Knorooms.Api.Contracts;
using Knorooms.IntegrationTests.Infrastructure;
using Knorooms.Modules.Common.Persistence;
using Knorooms.Modules.Modules.Academic.Contracts;
using Knorooms.Modules.Modules.Academic.Domain;
using Knorooms.SharedKernel.Tenancy;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Knorooms.IntegrationTests.Evaluation;

[Collection(PostgresDatabaseCollection.Name)]
public sealed class AcademicDuplicateValidationIntegrationTests(PostgresIntegrationDatabaseFixture fixture)
{
    [Fact]
    public async Task CreateGrade_RejectsEquivalentNameOrNumber_AndSerializesConcurrentRequests()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        foreach (var request in new[]
        {
            new CreateGradeLevelRequest("Secondary", 12, "DUP-NAME", "  5.º   DE Secundaria  "),
            new CreateGradeLevelRequest("Secondary", 11, "DUP-NUM", "Otro nombre")
        })
        {
            using var response = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post,
                "/api/tenant/academic/grade-levels", request);
            await EvaluationScenario.AssertProblemAsync(response, HttpStatusCode.Conflict, "GradeLevel.DuplicateGrade");
        }
        var responses = await Task.WhenAll(new[] { "P1", "P1-OTHER" }.Select(code =>
            EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post,
                "/api/tenant/academic/grade-levels", new CreateGradeLevelRequest("Primary", 1, code, "1.º de Primaria"))));
        try
        {
            Assert.Single(responses, r => r.StatusCode == HttpStatusCode.Created);
            await EvaluationScenario.AssertProblemAsync(Assert.Single(responses, r => r.StatusCode == HttpStatusCode.Conflict),
                HttpStatusCode.Conflict, "GradeLevel.DuplicateGrade");
        }
        finally { foreach (var response in responses) response.Dispose(); }
    }

    [Fact]
    public async Task CreateSection_RejectsLegacyEquivalentGrades_AndAllowsOtherYearsGradesAndSchools()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var otherSchool = await scenario.CreateSchoolAsync(client);
        using var sectionResponse = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get,
            "/api/tenant/academic/sections");
        var original = (await sectionResponse.Content.ReadFromJsonAsync<List<SchoolSectionDto>>())!.Single();
        var legacy = await InsertLegacyGradeAsync(scenario.Services, school.TenantId);
        using var duplicate = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post,
            "/api/tenant/academic/sections", new CreateSchoolSectionRequest(school.YearId, legacy, " a ", "Afternoon", 28));
        await EvaluationScenario.AssertProblemAsync(duplicate, HttpStatusCode.Conflict, "Section.DuplicateCode");

        var responses = await Task.WhenAll(Enumerable.Range(0, 2).Select(_ => EvaluationScenario.SendAsync(client,
            school.Director, HttpMethod.Post, "/api/tenant/academic/sections",
            new CreateSchoolSectionRequest(school.YearId, original.GradeLevelId, "B", "Morning", 28))));
        try
        {
            Assert.Single(responses, r => r.StatusCode == HttpStatusCode.Created);
            await EvaluationScenario.AssertProblemAsync(Assert.Single(responses, r => r.StatusCode == HttpStatusCode.Conflict),
                HttpStatusCode.Conflict, "Section.DuplicateCode");
        }
        finally { foreach (var response in responses) response.Dispose(); }

        var primary = await EvaluationScenario.PostAsync<GradeLevelDto>(client, school.Director,
            "/api/tenant/academic/grade-levels", new CreateGradeLevelRequest("Primary", 1, "P1", "1.º de Primaria"));
        await EvaluationScenario.PostAsync<SchoolSectionDto>(client, school.Director,
            "/api/tenant/academic/sections", new CreateSchoolSectionRequest(school.YearId, primary.Id, "A", "Morning", 28));
        // Otro colegio ya creó el mismo grado y sección sin conflicto.
        Assert.NotEqual(school.TenantId, otherSchool.TenantId);
        await using var scope = scenario.Services.CreateAsyncScope();
        var context = scope.ServiceProvider.GetRequiredService<ITenantContextAccessor>();
        using var tenant = context.BeginScope(ExecutionScopeContext.Anonymous with
        { HostKind = TenantHostKind.Institution, TenantId = school.TenantId, ExecutionMode = DatabaseExecutionMode.Tenant });
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var nextYear = AcademicYear.Create(school.TenantId, "2027-2028", "Año siguiente",
            new DateOnly(2027, 8, 24), new DateOnly(2028, 6, 25)).Value;
        db.AcademicYears.Add(nextYear);
        await db.SaveChangesAsync();
        await EvaluationScenario.PostAsync<SchoolSectionDto>(client, school.Director,
            "/api/tenant/academic/sections", new CreateSchoolSectionRequest(nextYear.Id, original.GradeLevelId, "A", "Morning", 28));
    }

    private static async Task<Guid> InsertLegacyGradeAsync(IServiceProvider services, Guid tenantId)
    {
        await using var scope = services.CreateAsyncScope();
        var context = scope.ServiceProvider.GetRequiredService<ITenantContextAccessor>();
        using var tenant = context.BeginScope(ExecutionScopeContext.Anonymous with
        { HostKind = TenantHostKind.Institution, TenantId = tenantId, ExecutionMode = DatabaseExecutionMode.Tenant });
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var legacy = GradeLevel.Create(tenantId, EducationalStage.Secondary, 12, "LEGACY", "  5.º   DE Secundaria  ").Value;
        db.GradeLevels.Add(legacy);
        await db.SaveChangesAsync();
        return legacy.Id;
    }
}

using System.Net;
using System.Net.Http.Json;
using Hisraa.Api.Contracts;
using Hisraa.IntegrationTests.Infrastructure;
using Hisraa.Modules.Modules.Academic.Contracts;
using Hisraa.Modules.Common.Persistence;
using Hisraa.Modules.Modules.Academic.Domain;
using Hisraa.Modules.Modules.Authorization.Contracts;
using Hisraa.SharedKernel.Tenancy;
using Microsoft.Extensions.DependencyInjection;

namespace Hisraa.IntegrationTests.Evaluation;

/// <summary>
/// Eliminación de años, grados y secciones: solo sin datos dependientes, solo con
/// institution.academic.manage y nunca sobre estructura de otro colegio.
/// </summary>
[Collection(PostgresDatabaseCollection.Name)]
public sealed class AcademicStructureDeleteIntegrationTests(PostgresIntegrationDatabaseFixture fixture)
{
    [Fact]
    public async Task Delete_RemovesEmptySectionGradeAndYear()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var (yearId, gradeId, sectionId) = await CreateEmptyStructureAsync(scenario, client, school);

        foreach (var path in new[]
        {
            $"/api/tenant/academic/sections/{sectionId}",
            $"/api/tenant/academic/grade-levels/{gradeId}",
            $"/api/tenant/academic/years/{yearId}"
        })
        {
            using var response = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Delete, path);
            Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        }

        Assert.DoesNotContain(await GetAsync<List<AcademicYearDto>>(client, school, "/api/tenant/academic/years"), y => y.Id == yearId);
        Assert.DoesNotContain(await GetAsync<List<GradeLevelDto>>(client, school, "/api/tenant/academic/grade-levels"), g => g.Id == gradeId);
        Assert.DoesNotContain(await GetAsync<List<SchoolSectionDto>>(client, school, "/api/tenant/academic/sections"), s => s.Id == sectionId);
    }

    [Fact]
    public async Task Delete_WithDependencies_ReturnsConflict()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var section = (await GetAsync<List<SchoolSectionDto>>(client, school, "/api/tenant/academic/sections"))
            .Single(s => s.Id == school.SectionId);

        // La sección tiene una matrícula.
        using (var response = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Delete,
                   $"/api/tenant/academic/sections/{school.SectionId}"))
        {
            await EvaluationScenario.AssertProblemAsync(response, HttpStatusCode.Conflict, "Section.HasDependencies");
        }

        using (var response = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Delete,
                   $"/api/tenant/academic/grade-levels/{section.GradeLevelId}"))
        {
            await EvaluationScenario.AssertProblemAsync(response, HttpStatusCode.Conflict, "GradeLevel.HasSections");
        }

        using (var response = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Delete,
                   $"/api/tenant/academic/years/{school.YearId}"))
        {
            Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
            var problem = (await response.Content.ReadFromJsonAsync<Microsoft.AspNetCore.Mvc.ProblemDetails>())!;
            Assert.Equal("AcademicYear.HasDependencies", problem.Title);
            Assert.Contains("ciérrelo", problem.Detail, StringComparison.Ordinal);
        }

        Assert.Contains(await GetAsync<List<SchoolSectionDto>>(client, school, "/api/tenant/academic/sections"), s => s.Id == school.SectionId);
    }

    [Fact]
    public async Task Delete_AsTeacher_IsForbidden()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var (yearId, gradeId, sectionId) = await CreateEmptyStructureAsync(scenario, client, school);

        var slug = school.Director.Host.Split('.')[0];
        var teacher = new EvaluationScenario.Actor($"teacher-{slug}", $"docente@{slug}.edu.do", school.Director.Host);
        await scenario.AssignTeacherAsync(client, school, teacher);
        var members = await GetAsync<List<MemberDto>>(client, school, "/api/tenant/members");
        await TeacherAssignmentTestData.KeepOnlyTeacherRoleAsync(scenario.Services, school.TenantId,
            members.Single(m => m.Email == teacher.Email).MembershipId);

        foreach (var path in new[]
        {
            $"/api/tenant/academic/sections/{sectionId}",
            $"/api/tenant/academic/grade-levels/{gradeId}",
            $"/api/tenant/academic/years/{yearId}"
        })
        {
            using var response = await EvaluationScenario.SendAsync(client, teacher, HttpMethod.Delete, path);
            Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        }

        Assert.Contains(await GetAsync<List<SchoolSectionDto>>(client, school, "/api/tenant/academic/sections"), s => s.Id == sectionId);
    }

    [Fact]
    public async Task Delete_FromAnotherSchool_ReturnsNotFoundAndKeepsData()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var colegioA = await scenario.CreateSchoolAsync(client);
        var colegioB = await scenario.CreateSchoolAsync(client);
        var (yearId, gradeId, sectionId) = await CreateEmptyStructureAsync(scenario, client, colegioA);

        foreach (var path in new[]
        {
            $"/api/tenant/academic/sections/{sectionId}",
            $"/api/tenant/academic/grade-levels/{gradeId}",
            $"/api/tenant/academic/years/{yearId}"
        })
        {
            using var response = await EvaluationScenario.SendAsync(client, colegioB.Director, HttpMethod.Delete, path);
            Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        }

        Assert.Contains(await GetAsync<List<AcademicYearDto>>(client, colegioA, "/api/tenant/academic/years"), y => y.Id == yearId);
        Assert.Contains(await GetAsync<List<GradeLevelDto>>(client, colegioA, "/api/tenant/academic/grade-levels"), g => g.Id == gradeId);
        Assert.Contains(await GetAsync<List<SchoolSectionDto>>(client, colegioA, "/api/tenant/academic/sections"), s => s.Id == sectionId);
    }

    private static async Task<(Guid YearId, Guid GradeId, Guid SectionId)> CreateEmptyStructureAsync(
        EvaluationScenario scenario, HttpClient client, EvaluationScenario.School school)
    {
        // Solo puede haber un año activo vía API: el año siguiente se inserta directamente.
        var year = await InsertYearAsync(scenario.Services, school.TenantId);
        var grade = await EvaluationScenario.PostAsync<GradeLevelDto>(client, school.Director, "/api/tenant/academic/grade-levels",
            new CreateGradeLevelRequest("Primary", 1, "P1", "1.º de Primaria"));
        var section = await EvaluationScenario.PostAsync<SchoolSectionDto>(client, school.Director, "/api/tenant/academic/sections",
            new CreateSchoolSectionRequest(year.Id, grade.Id, "A", "Morning", 25));
        return (year.Id, grade.Id, section.Id);
    }

    private static async Task<AcademicYear> InsertYearAsync(IServiceProvider services, Guid tenantId)
    {
        await using var scope = services.CreateAsyncScope();
        var context = scope.ServiceProvider.GetRequiredService<ITenantContextAccessor>();
        using var tenant = context.BeginScope(ExecutionScopeContext.Anonymous with
        { HostKind = TenantHostKind.Institution, TenantId = tenantId, ExecutionMode = DatabaseExecutionMode.Tenant });
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var year = AcademicYear.Create(tenantId, "2027-2028", "Año Escolar 2027-2028",
            new DateOnly(2027, 8, 23), new DateOnly(2028, 6, 23)).Value;
        db.AcademicYears.Add(year);
        await db.SaveChangesAsync();
        return year;
    }

    private static async Task<T> GetAsync<T>(HttpClient client, EvaluationScenario.School school, string path)
    {
        using var response = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get, path);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<T>())!;
    }
}

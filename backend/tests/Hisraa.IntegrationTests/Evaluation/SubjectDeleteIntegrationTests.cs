using System.Net;
using System.Net.Http.Json;
using Hisraa.Api.Contracts;
using Hisraa.IntegrationTests.Infrastructure;
using Hisraa.Modules.Modules.Academic.Contracts;
using Hisraa.Modules.Modules.Authorization.Contracts;

namespace Hisraa.IntegrationTests.Evaluation;

/// <summary>Eliminación de materias: solo sin carga docente ni calificaciones, con permiso de gestión y en el propio colegio.</summary>
[Collection(PostgresDatabaseCollection.Name)]
public sealed class SubjectDeleteIntegrationTests(PostgresIntegrationDatabaseFixture fixture)
{
    [Fact]
    public async Task Delete_UnusedSubject_RemovesIt()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var subject = await CreateSubjectAsync(client, school);

        using var response = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Delete, $"/api/tenant/academic/subjects/{subject.Id}");
        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.DoesNotContain(await GetAsync<List<SubjectDto>>(client, school.Director, "/api/tenant/academic/subjects"), s => s.Id == subject.Id);
    }

    [Fact]
    public async Task Delete_SubjectWithTeacherAssignment_ReturnsConflict()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        await scenario.AssignTeacherAsync(client, school);

        using var response = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Delete, $"/api/tenant/academic/subjects/{school.SubjectId}");
        await EvaluationScenario.AssertProblemAsync(response, HttpStatusCode.Conflict, "Subject.HasDependencies");
        Assert.Contains(await GetAsync<List<SubjectDto>>(client, school.Director, "/api/tenant/academic/subjects"), s => s.Id == school.SubjectId);
    }

    [Fact]
    public async Task Delete_AsTeacher_IsForbidden_AndOtherSchool_IsNotFound()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var other = await scenario.CreateSchoolAsync(client);
        var subject = await CreateSubjectAsync(client, school);

        var slug = school.Director.Host.Split('.')[0];
        var teacher = new EvaluationScenario.Actor($"teacher-{slug}", $"docente@{slug}.edu.do", school.Director.Host);
        await scenario.AssignTeacherAsync(client, school, teacher);
        var members = await GetAsync<List<MemberDto>>(client, school.Director, "/api/tenant/members");
        await TeacherAssignmentTestData.KeepOnlyTeacherRoleAsync(scenario.Services, school.TenantId,
            members.Single(m => m.Email == teacher.Email).MembershipId);

        using (var asTeacher = await EvaluationScenario.SendAsync(client, teacher, HttpMethod.Delete, $"/api/tenant/academic/subjects/{subject.Id}"))
            Assert.Equal(HttpStatusCode.Forbidden, asTeacher.StatusCode);
        using (var foreign = await EvaluationScenario.SendAsync(client, other.Director, HttpMethod.Delete, $"/api/tenant/academic/subjects/{subject.Id}"))
            await EvaluationScenario.AssertProblemAsync(foreign, HttpStatusCode.NotFound, "Subject.NotFound");

        Assert.Contains(await GetAsync<List<SubjectDto>>(client, school.Director, "/api/tenant/academic/subjects"), s => s.Id == subject.Id);
    }

    private static Task<SubjectDto> CreateSubjectAsync(HttpClient client, EvaluationScenario.School school) =>
        EvaluationScenario.PostAsync<SubjectDto>(client, school.Director, "/api/tenant/academic/subjects",
            new CreateSubjectRequest("ART-" + Guid.NewGuid().ToString("N")[..4].ToUpperInvariant(), "Educación Artística"));

    private static async Task<T> GetAsync<T>(HttpClient client, EvaluationScenario.Actor actor, string path)
    {
        using var response = await EvaluationScenario.SendAsync(client, actor, HttpMethod.Get, path);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<T>())!;
    }
}

using System.Net;
using System.Net.Http.Json;
using Hisraa.IntegrationTests.Infrastructure;
using Hisraa.Modules.Modules.Academic.Contracts;

namespace Hisraa.IntegrationTests.Evaluation;

/// <summary>Retirar una materia a un docente: solo sin asistencia ni calificaciones y solo en el propio colegio.</summary>
[Collection(PostgresDatabaseCollection.Name)]
public sealed class TeacherAssignmentDeleteIntegrationTests(PostgresIntegrationDatabaseFixture fixture)
{
    private const string BasePath = "/api/tenant/academic/teacher-assignments";

    [Fact]
    public async Task Delete_AssignmentWithoutRecords_RemovesIt()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var assignment = await scenario.AssignTeacherAsync(client, school);

        using var response = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Delete, $"{BasePath}/{assignment.Id}");
        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.DoesNotContain(await ListAsync(client, school), a => a.Id == assignment.Id);
    }

    [Fact]
    public async Task Delete_AssignmentWithGrades_ReturnsConflict()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var policy = await EvaluationScenario.CreatePolicyAsync(client, school);
        await scenario.RecordGradeAsync(client, school, policy.Id);
        var assignment = (await ListAsync(client, school)).Single(a => a.SectionId == school.SectionId && a.SubjectId == school.SubjectId);

        using var response = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Delete, $"{BasePath}/{assignment.Id}");
        await EvaluationScenario.AssertProblemAsync(response, HttpStatusCode.Conflict, "TeacherAssignment.HasRecords");
        Assert.Contains(await ListAsync(client, school), a => a.Id == assignment.Id);
    }

    [Fact]
    public async Task Delete_FromAnotherSchool_ReturnsNotFound()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var other = await scenario.CreateSchoolAsync(client);
        var assignment = await scenario.AssignTeacherAsync(client, school);

        using var response = await EvaluationScenario.SendAsync(client, other.Director, HttpMethod.Delete, $"{BasePath}/{assignment.Id}");
        await EvaluationScenario.AssertProblemAsync(response, HttpStatusCode.NotFound, "TeacherAssignment.NotFound");
        Assert.Contains(await ListAsync(client, school), a => a.Id == assignment.Id);
    }

    private static async Task<List<TeacherAssignmentDto>> ListAsync(HttpClient client, EvaluationScenario.School school)
    {
        using var response = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get, BasePath);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<List<TeacherAssignmentDto>>())!;
    }
}

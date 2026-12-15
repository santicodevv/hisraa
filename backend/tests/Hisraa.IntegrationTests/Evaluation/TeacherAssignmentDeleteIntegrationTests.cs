using System.Net;
using System.Net.Http.Json;
using Hisraa.Api.Contracts;
using Hisraa.IntegrationTests.Infrastructure;
using Hisraa.Modules.Modules.Academic.Contracts;
using Hisraa.Modules.Modules.Authorization.Contracts;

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

    [Fact]
    public async Task ChangeTeacher_KeepsGrades_AndMovesTheCourse()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var policy = await EvaluationScenario.CreatePolicyAsync(client, school);
        await scenario.RecordGradeAsync(client, school, policy.Id);
        var assignment = (await ListAsync(client, school)).Single(a => a.SectionId == school.SectionId && a.SubjectId == school.SubjectId);

        // Nuevo docente con otra asignación (así ya tiene rol Docente y membresía activa).
        var slug = school.Director.Host.Split('.')[0];
        var teacher = new EvaluationScenario.Actor($"teacher-{slug}", $"docente@{slug}.edu.do", school.Director.Host);
        var otherSubject = await EvaluationScenario.PostAsync<SubjectDto>(client, school.Director, "/api/tenant/academic/subjects",
            new CreateSubjectRequest("ART-" + Guid.NewGuid().ToString("N")[..4].ToUpperInvariant(), "Arte"));
        await scenario.AssignTeacherAsync(client, school, teacher, otherSubject.Id);
        var members = await GetAsync<List<MemberDto>>(client, school, "/api/tenant/members");
        var teacherMembershipId = members.Single(m => m.Email == teacher.Email).MembershipId;

        using (var same = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Put, $"{BasePath}/{assignment.Id}/teacher",
                   new ChangeAssignmentTeacherRequest(assignment.TeacherMembershipId)))
            await EvaluationScenario.AssertProblemAsync(same, HttpStatusCode.BadRequest, "TeacherAssignment.SameTeacher");

        using (var change = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Put, $"{BasePath}/{assignment.Id}/teacher",
                   new ChangeAssignmentTeacherRequest(teacherMembershipId)))
            Assert.Equal(HttpStatusCode.NoContent, change.StatusCode);

        var updated = (await ListAsync(client, school)).Single(a => a.Id == assignment.Id);
        Assert.Equal(teacherMembershipId, updated.TeacherMembershipId);

        using (var foreign = await EvaluationScenario.SendAsync(client, (await scenario.CreateSchoolAsync(client)).Director, HttpMethod.Put,
                   $"{BasePath}/{assignment.Id}/teacher", new ChangeAssignmentTeacherRequest(teacherMembershipId)))
            await EvaluationScenario.AssertProblemAsync(foreign, HttpStatusCode.NotFound, "TeacherAssignment.NotFound");
    }

    private static async Task<T> GetAsync<T>(HttpClient client, EvaluationScenario.School school, string path)
    {
        using var response = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get, path);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<T>())!;
    }

    private static async Task<List<TeacherAssignmentDto>> ListAsync(HttpClient client, EvaluationScenario.School school)
    {
        using var response = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get, BasePath);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<List<TeacherAssignmentDto>>())!;
    }
}

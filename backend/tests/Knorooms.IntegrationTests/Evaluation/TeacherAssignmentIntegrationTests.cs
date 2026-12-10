using System.Net;
using System.Net.Http.Json;
using Knorooms.Api.Contracts;
using Knorooms.IntegrationTests.Infrastructure;
using Knorooms.Modules.Modules.Academic.Contracts;
using Knorooms.Modules.Modules.Authorization.Contracts;
using Npgsql;

namespace Knorooms.IntegrationTests.Evaluation;

[Collection(PostgresDatabaseCollection.Name)]
public sealed class TeacherAssignmentIntegrationTests(PostgresIntegrationDatabaseFixture fixture)
{
    [Fact]
    public async Task AssignTeacher_RejectsAdministratorWithoutTeacherRole_AndForeignTeacher()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var first = await scenario.CreateSchoolAsync(client);
        var second = await scenario.CreateSchoolAsync(client);
        var firstMember = await GetMemberAsync(client, first, first.Director.Email);
        var foreignAssignment = await scenario.AssignTeacherAsync(client, second);

        using var administrator = await EvaluationScenario.SendAsync(client, first.Director, HttpMethod.Post,
            "/api/tenant/academic/teacher-assignments",
            new AssignTeacherRequest(first.SectionId, first.SubjectId, firstMember.MembershipId, 4));
        await EvaluationScenario.AssertProblemAsync(administrator, HttpStatusCode.BadRequest, "TeacherAssignment.NotTeacher");

        using var foreign = await EvaluationScenario.SendAsync(client, first.Director, HttpMethod.Post,
            "/api/tenant/academic/teacher-assignments",
            new AssignTeacherRequest(first.SectionId, first.SubjectId, foreignAssignment.TeacherMembershipId, 4));
        await EvaluationScenario.AssertProblemAsync(foreign, HttpStatusCode.BadRequest, "TeacherAssignment.InactiveOrMissingMember");

        using var assignments = await EvaluationScenario.SendAsync(client, first.Director, HttpMethod.Get,
            "/api/tenant/academic/teacher-assignments");
        Assert.Empty((await assignments.Content.ReadFromJsonAsync<List<TeacherAssignmentDto>>())!);
    }

    [Fact]
    public async Task AssignTeacher_AcceptsTeacherWithOtherRoles_AndTeacherOnly()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var teacher = new EvaluationScenario.Actor($"teacher-{Guid.NewGuid():N}", $"teacher-{Guid.NewGuid():N}@example.test", school.Director.Host);
        var multiRoleAssignment = await scenario.AssignTeacherAsync(client, school, teacher);
        var member = await GetMemberAsync(client, school, teacher.Email);
        Assert.Contains("Teacher", member.Roles);
        Assert.Contains("InstitutionAdmin", member.Roles);

        await UpdateTeacherAsync(school.TenantId, member.MembershipId, "teacher_only");
        member = await GetMemberAsync(client, school, teacher.Email);
        Assert.Equal("Teacher", Assert.Single(member.Roles));
        var subject = await EvaluationScenario.PostAsync<SubjectDto>(client, school.Director,
            "/api/tenant/academic/subjects", new CreateSubjectRequest("LEN", "Lengua española"));
        var teacherOnlyAssignment = await EvaluationScenario.PostAsync<TeacherAssignmentDto>(client, school.Director,
            "/api/tenant/academic/teacher-assignments",
            new AssignTeacherRequest(school.SectionId, subject.Id, member.MembershipId, 3));
        Assert.Equal(multiRoleAssignment.TeacherMembershipId, teacherOnlyAssignment.TeacherMembershipId);
    }

    [Theory]
    [InlineData("revoke")]
    [InlineData("deactivate")]
    public async Task AssignTeacher_RejectsInactiveTeacher(string change)
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var teacher = new EvaluationScenario.Actor($"teacher-{Guid.NewGuid():N}", $"teacher-{Guid.NewGuid():N}@example.test", school.Director.Host);
        var assignment = await scenario.AssignTeacherAsync(client, school, teacher);
        await UpdateTeacherAsync(school.TenantId, assignment.TeacherMembershipId, change);

        using var rejected = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post,
            "/api/tenant/academic/teacher-assignments",
            new AssignTeacherRequest(school.SectionId, school.SubjectId, assignment.TeacherMembershipId, 4));
        await EvaluationScenario.AssertProblemAsync(rejected, HttpStatusCode.BadRequest, "TeacherAssignment.InactiveOrMissingMember");
    }

    private static async Task<MemberDto> GetMemberAsync(HttpClient client, EvaluationScenario.School school, string email)
    {
        using var response = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get, "/api/tenant/members");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<List<MemberDto>>())!.Single(x => x.Email == email);
    }

    private async Task UpdateTeacherAsync(Guid tenantId, Guid membershipId, string change)
    {
        await using var connection = new NpgsqlConnection(fixture.AppRoleConnectionString);
        await connection.OpenAsync();
        await using var transaction = await connection.BeginTransactionAsync();
        await using var context = new NpgsqlCommand("""
            SELECT set_config('app.current_tenant_id', @tenant, true),
                   set_config('app.execution_mode', 'tenant', true);
            """, connection, transaction);
        context.Parameters.AddWithValue("tenant", tenantId.ToString());
        await context.ExecuteNonQueryAsync();
        var sql = change switch
        {
            "teacher_only" => """
                DELETE FROM tenant_membership_roles mr USING institution_roles r
                WHERE mr.tenant_id = @tenant AND mr.membership_id = @membership
                  AND r.tenant_id = mr.tenant_id AND r.id = mr.role_id AND r.code <> 'Teacher';
                """,
            "revoke" => "UPDATE tenant_memberships SET status = 'Revoked' WHERE tenant_id = @tenant AND id = @membership",
            "deactivate" => """
                UPDATE users SET is_active = false WHERE id IN
                  (SELECT user_id FROM tenant_memberships WHERE tenant_id = @tenant AND id = @membership);
                """,
            _ => throw new ArgumentOutOfRangeException(nameof(change))
        };
        await using var update = new NpgsqlCommand(sql, connection, transaction);
        update.Parameters.AddWithValue("tenant", tenantId);
        update.Parameters.AddWithValue("membership", membershipId);
        Assert.True(await update.ExecuteNonQueryAsync() > 0);
        await transaction.CommitAsync();
    }
}

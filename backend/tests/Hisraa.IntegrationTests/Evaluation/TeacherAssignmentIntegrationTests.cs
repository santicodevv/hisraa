using System.Net;
using System.Net.Http.Json;
using Hisraa.Api.Contracts;
using Hisraa.IntegrationTests.Infrastructure;
using Hisraa.Modules.Modules.Academic.Contracts;
using Hisraa.Modules.Modules.Authorization.Contracts;
using Npgsql;

namespace Hisraa.IntegrationTests.Evaluation;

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
            new AssignTeacherRequest(first.SectionId, first.SubjectId, firstMember.MembershipId));
        await EvaluationScenario.AssertProblemAsync(administrator, HttpStatusCode.BadRequest, "TeacherAssignment.NotTeacher");

        using var foreign = await EvaluationScenario.SendAsync(client, first.Director, HttpMethod.Post,
            "/api/tenant/academic/teacher-assignments",
            new AssignTeacherRequest(first.SectionId, first.SubjectId, foreignAssignment.TeacherMembershipId));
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
            new AssignTeacherRequest(school.SectionId, subject.Id, member.MembershipId));
        Assert.Equal(multiRoleAssignment.TeacherMembershipId, teacherOnlyAssignment.TeacherMembershipId);
    }

    [Fact]
    public async Task ListTeacherAssignmentGroups_PaginatesByTeacher_FiltersAndIsolatesTenants()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var other = await scenario.CreateSchoolAsync(client);
        await scenario.AssignTeacherAsync(client, other);

        string[] subjects = ["Lengua", "Ciencias", "Quimica"];
        var teacherIds = new List<Guid>();
        foreach (var name in subjects)
        {
            var teacher = new EvaluationScenario.Actor($"teacher-{Guid.NewGuid():N}", $"teacher-{Guid.NewGuid():N}@example.test", school.Director.Host);
            var subject = await EvaluationScenario.PostAsync<SubjectDto>(client, school.Director,
                "/api/tenant/academic/subjects", new CreateSubjectRequest(name[..3].ToUpperInvariant(), name));
            var assignment = await scenario.AssignTeacherAsync(client, school, teacher, subject.Id);
            teacherIds.Add(assignment.TeacherMembershipId);
        }

        var first = await GetGroupsAsync(client, school, $"academicYearId={school.YearId}&page=1&pageSize=2");
        var second = await GetGroupsAsync(client, school, $"academicYearId={school.YearId}&page=2&pageSize=2");
        Assert.Equal(3, first.Total);
        Assert.Equal(2, first.Items.Count);
        Assert.Single(second.Items);
        var listed = first.Items.Concat(second.Items).Select(g => g.TeacherMembershipId).ToList();
        Assert.Equal(teacherIds.OrderBy(x => x), listed.OrderBy(x => x));
        Assert.All(first.Items.Concat(second.Items), g => Assert.Single(g.Assignments));

        var filtered = await GetGroupsAsync(client, school, "search=quim&page=1&pageSize=5");
        Assert.Equal(1, filtered.Total);
        Assert.Equal("Quimica", Assert.Single(Assert.Single(filtered.Items).Assignments).SubjectName);

        using var invalid = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get,
            "/api/tenant/academic/teacher-assignments/by-teacher?page=0&pageSize=5");
        await EvaluationScenario.AssertProblemAsync(invalid, HttpStatusCode.BadRequest, "TeacherAssignment.InvalidPage");
    }

    [Fact]
    public async Task ListTeacherAssignmentsPage_PaginatesRows_FiltersAndIsolatesTenants()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var other = await scenario.CreateSchoolAsync(client);
        await scenario.AssignTeacherAsync(client, other);

        string[] subjects = ["Lengua", "Ciencias", "Quimica"];
        var ids = new List<Guid>();
        foreach (var name in subjects)
        {
            var subject = await EvaluationScenario.PostAsync<SubjectDto>(client, school.Director,
                "/api/tenant/academic/subjects", new CreateSubjectRequest(name[..3].ToUpperInvariant(), name));
            var teacher = new EvaluationScenario.Actor($"teacher-{Guid.NewGuid():N}", $"teacher-{Guid.NewGuid():N}@example.test", school.Director.Host);
            ids.Add((await scenario.AssignTeacherAsync(client, school, teacher, subject.Id)).Id);
        }

        var first = await GetPageAsync(client, school, $"academicYearId={school.YearId}&page=1&pageSize=2");
        var second = await GetPageAsync(client, school, $"academicYearId={school.YearId}&page=2&pageSize=2");
        Assert.Equal(3, first.Total);
        Assert.Equal(2, first.Items.Count);
        Assert.Single(second.Items);
        Assert.Equal(ids.OrderBy(x => x), first.Items.Concat(second.Items).Select(x => x.Id).OrderBy(x => x));

        var filtered = await GetPageAsync(client, school, "search=quim&page=1&pageSize=10");
        Assert.Equal("Quimica", Assert.Single(filtered.Items).SubjectName);

        using var invalid = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get,
            "/api/tenant/academic/teacher-assignments/paged?page=1&pageSize=0");
        await EvaluationScenario.AssertProblemAsync(invalid, HttpStatusCode.BadRequest, "TeacherAssignment.InvalidPage");
    }

    private static async Task<TeacherAssignmentPageDto> GetPageAsync(
        HttpClient client, EvaluationScenario.School school, string query)
    {
        using var response = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get,
            "/api/tenant/academic/teacher-assignments/paged?" + query);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<TeacherAssignmentPageDto>())!;
    }

    private static async Task<TeacherAssignmentGroupPageDto> GetGroupsAsync(
        HttpClient client, EvaluationScenario.School school, string query)
    {
        using var response = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get,
            "/api/tenant/academic/teacher-assignments/by-teacher?" + query);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<TeacherAssignmentGroupPageDto>())!;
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
            new AssignTeacherRequest(school.SectionId, school.SubjectId, assignment.TeacherMembershipId));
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

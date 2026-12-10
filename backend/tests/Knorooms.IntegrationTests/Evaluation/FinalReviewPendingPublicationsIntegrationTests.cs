using System.Net;
using System.Net.Http.Json;
using Knorooms.Api.Contracts;
using Knorooms.IntegrationTests.Infrastructure;
using Knorooms.Modules.Modules.Authorization.Contracts;
using Knorooms.Modules.Modules.Enrollments.Contracts;
using Knorooms.Modules.Modules.Grading.Contracts;
using Knorooms.Modules.Modules.ReportCards.Contracts;
using Knorooms.Modules.Modules.Students.Contracts;

namespace Knorooms.IntegrationTests.Evaluation;

[Collection(PostgresDatabaseCollection.Name)]
public sealed class FinalReviewPendingPublicationsIntegrationTests(PostgresIntegrationDatabaseFixture fixture)
{
    [Fact]
    public async Task PendingPublications_ExplainMissingPolicyAndRosterSources_WithoutLeakingScoresAcrossTeachersOrSchools()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var first = await scenario.CreateSchoolAsync(client);
        var second = await scenario.CreateSchoolAsync(client);
        var teacher = new EvaluationScenario.Actor($"teacher-{Guid.NewGuid():N}", $"teacher-{Guid.NewGuid():N}@example.test", first.Director.Host);
        var assignment = await scenario.AssignTeacherAsync(client, first, teacher);
        var otherAssignment = await scenario.AssignTeacherAsync(client, second);
        await AppointAsync(first);
        await AppointAsync(second);

        var withoutPolicy = await ReviewAsync(first);
        Assert.Contains("Configura una política", withoutPolicy.BlockedReason);
        Assert.Equal(4, withoutPolicy.PendingPublications.Count);
        var policy = await EvaluationScenario.CreatePolicyAsync(client, first);
        var missing = await ReviewAsync(first);
        Assert.All(missing.PendingPublications, p => Assert.Equal("PublicationMissing", p.ReasonCode));
        Assert.Equal(new[] { "P1", "P2", "P3", "P4" }, missing.PendingPublications.Select(p => p.PeriodCode));
        Assert.All(missing.PendingPublications, p => Assert.Equal(assignment.Id, p.TeacherAssignmentId));

        await EvaluationScenario.PostAsync<GradesBatchRecordResultDto>(client, teacher,
            "/api/tenant/grading/entries/batch", new RecordSectionGradesBatchRequest(first.SectionId,
                first.SubjectId, policy.Id, "P1", [new(first.EnrollmentId, 87)], assignment.Id), HttpStatusCode.OK);
        await EvaluationScenario.PostAsync<PeriodPublicationDto>(client, teacher,
            $"/api/tenant/grading/courses/{assignment.Id}/periods/P1/publish", new PublishGradePeriodRequest(policy.Id), HttpStatusCode.OK);
        var partial = await ReviewAsync(first);
        Assert.Equal(new[] { "P2", "P3", "P4" }, partial.PendingPublications.Select(p => p.PeriodCode));

        var student = await EvaluationScenario.PostAsync<StudentDto>(client, first.Director,
            "/api/tenant/students", new CreateStudentRequest("NEW-PENDING", "Estudiante", "Nuevo", new DateOnly(2010, 1, 1)));
        await EvaluationScenario.PostAsync<StudentEnrollmentDto>(client, first.Director,
            "/api/tenant/enrollments", new EnrollStudentRequest(student.Id, first.SectionId));
        var rosterChanged = await ReviewAsync(first);
        Assert.Equal("RosterChanged", rosterChanged.PendingPublications.Single(p => p.PeriodCode == "P1").ReasonCode);
        await EvaluationScenario.PostAsync<EvaluationPolicyVersionDto>(client, first.Director,
            "/api/tenant/grading/policies", EvaluationScenario.Policy(first) with { VersionNumber = 2, Name = "Política siguiente" });
        var policyChanged = await ReviewAsync(first);
        Assert.Equal("PolicyChanged", policyChanged.PendingPublications.Single(p => p.PeriodCode == "P1").ReasonCode);

        using var listResponse = await EvaluationScenario.SendAsync(client, first.Director, HttpMethod.Get,
            "/api/tenant/report-cards/tutored-sections");
        Assert.Equal(HttpStatusCode.OK, listResponse.StatusCode);
        var section = Assert.Single((await listResponse.Content.ReadFromJsonAsync<List<TutoredSectionDto>>())!);
        Assert.Equal(4, section.MissingPublicationsCount);
        Assert.Equal(policyChanged.PendingPublications, section.PendingPublications);
        using var foreign = await EvaluationScenario.SendAsync(client, second.Director, HttpMethod.Get,
            $"/api/tenant/report-cards/final-review?sectionId={first.SectionId}");
        await EvaluationScenario.AssertProblemAsync(foreign, HttpStatusCode.NotFound, "ReportCard.TutorSectionNotFound");
        using var otherListResponse = await EvaluationScenario.SendAsync(client, second.Director, HttpMethod.Get,
            "/api/tenant/report-cards/tutored-sections");
        var otherSection = Assert.Single((await otherListResponse.Content.ReadFromJsonAsync<List<TutoredSectionDto>>())!);
        Assert.All(otherSection.PendingPublications, p => Assert.Equal(otherAssignment.Id, p.TeacherAssignmentId));
        Assert.DoesNotContain(otherSection.PendingPublications, p => p.TeacherAssignmentId == assignment.Id);

        async Task AppointAsync(EvaluationScenario.School school)
        {
            using var members = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get, "/api/tenant/members");
            var member = (await members.Content.ReadFromJsonAsync<List<MemberDto>>())!.Single(x => x.Email == school.Director.Email);
            await TeacherAssignmentTestData.AddTeacherRoleAsync(scenario.Services, school.TenantId, member.MembershipId);
            using var response = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Put,
                $"/api/tenant/academic/sections/{school.SectionId}/tutor", new AssignSectionTutorRequest(member.MembershipId));
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        }
        async Task<FinalReviewWorkspaceDto> ReviewAsync(EvaluationScenario.School school)
        {
            using var response = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get,
                $"/api/tenant/report-cards/final-review?sectionId={school.SectionId}");
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            var workspace = (await response.Content.ReadFromJsonAsync<FinalReviewWorkspaceDto>())!;
            Assert.False(workspace.CanReview);
            Assert.False(workspace.CanApprove);
            Assert.False(workspace.CanPublish);
            Assert.Empty(workspace.Students);
            Assert.Empty(workspace.Subjects);
            Assert.Empty(workspace.Snapshots);
            var json = await response.Content.ReadAsStringAsync();
            Assert.DoesNotContain("numericScore", json);
            Assert.DoesNotContain("periodScores", json);
            Assert.DoesNotContain("reopenReason", json);
            Assert.DoesNotContain("correctionReason", json);
            Assert.DoesNotContain("publishedByMembershipId", json);
            return workspace;
        }
    }
}

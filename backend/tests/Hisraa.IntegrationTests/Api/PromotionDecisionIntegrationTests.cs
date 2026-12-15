using System.Net;
using System.Net.Http.Json;
using Hisraa.Api.Contracts;
using Hisraa.IntegrationTests.Evaluation;
using Hisraa.IntegrationTests.Infrastructure;
using Hisraa.Modules.Modules.Academic.Contracts;
using Hisraa.Modules.Modules.Authorization.Contracts;
using Hisraa.Modules.Modules.Enrollments.Contracts;

namespace Hisraa.IntegrationTests.Api;

/// <summary>El encargado del curso decide la promoción sobre la sugerencia del sistema.</summary>
[Collection(PostgresDatabaseCollection.Name)]
public sealed class PromotionDecisionIntegrationTests(PostgresIntegrationDatabaseFixture fixture)
{
    private const string RulePath = "/api/tenant/reinscriptions/rule";

    [Fact]
    public async Task Tutor_DecidesOverSuggestion_AndReinscriptionFollows()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        await SubjectRecoveryIntegrationTests.GradeAllPeriodsAsync(scenario, client, school, 60m);
        var (teacher, teacherMembership) = await CreateTeacherAsync(scenario, client, school);
        // Las notas publicadas son privadas (RLS): solo las lee quien las publicó o el tutor vigente de la sección.
        using (var tutor = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Put,
                   $"/api/tenant/academic/sections/{school.SectionId}/tutor", new AssignSectionTutorRequest(teacherMembership)))
            Assert.Equal(HttpStatusCode.OK, tutor.StatusCode);
        var (targetYear, nextGrade) = await ReinscriptionsIntegrationTests.CreateNextYearAsync(client, school);
        using (var failed = await SubjectRecoveryIntegrationTests.RecordAsync(client, school, 70m, 65m))
            Assert.Equal(HttpStatusCode.OK, failed.StatusCode);
        await SetRuleAsync(client, school, new UpdatePromotionRuleRequest(3, AllowPendingSubjects: false));

        // Otro docente que no es el tutor del curso no puede ver ni decidir.
        var (other, _) = await CreateTeacherAsync(scenario, client, school, "other");
        using (var forbidden = await DecideAsync(client, school, other, school.EnrollmentId, "Promoted"))
            await EvaluationScenario.AssertProblemAsync(forbidden, HttpStatusCode.Forbidden, "PromotionDecision.Forbidden");

        using (var courses = await EvaluationScenario.SendAsync(client, teacher, HttpMethod.Get, $"/api/tenant/courses?academicYearId={school.YearId}"))
        {
            var list = (await courses.Content.ReadFromJsonAsync<CourseListDto>())!;
            var course = Assert.Single(list.Courses);
            Assert.True(course.IsLeader);
            Assert.NotNull(course.TutorName);
        }

        var promotion = await GetPromotionAsync(client, school, teacher);
        Assert.True(promotion.CanDecide);
        Assert.True(promotion.YearClosed);
        Assert.False(promotion.Settings.AllowPendingSubjects);
        var row = Assert.Single(promotion.Rows);
        Assert.Equal("Repeats", row.SuggestedResult);
        Assert.Equal("TooManyFailedSubjects", row.SuggestionReason);
        Assert.Equal("Matemáticas", Assert.Single(row.FailedSubjects).Name);
        Assert.Null(row.Decision);

        using (var disabled = await DecideAsync(client, school, teacher, school.EnrollmentId, "PromotedWithPending"))
            await EvaluationScenario.AssertProblemAsync(disabled, HttpStatusCode.Conflict, "PromotionDecision.OptionDisabled");
        using (var special = await DecideAsync(client, school, teacher, school.EnrollmentId, "SpecialEvaluation"))
            await EvaluationScenario.AssertProblemAsync(special, HttpStatusCode.Conflict, "PromotionDecision.OptionDisabled");
        using (var invalid = await DecideAsync(client, school, teacher, school.EnrollmentId, "Incomplete"))
            Assert.Equal(HttpStatusCode.BadRequest, invalid.StatusCode);
        using (var foreign = await DecideAsync(client, school, teacher, Guid.NewGuid(), "Promoted"))
            await EvaluationScenario.AssertProblemAsync(foreign, HttpStatusCode.NotFound, "PromotionDecision.EnrollmentNotFound");

        using (var decided = await DecideAsync(client, school, teacher, school.EnrollmentId, "Promoted", "Buen desempeño en el año"))
            Assert.Equal(HttpStatusCode.NoContent, decided.StatusCode);
        var afterDecision = Assert.Single((await GetPromotionAsync(client, school, teacher)).Rows);
        Assert.Equal("Repeats", afterDecision.SuggestedResult);
        Assert.Equal("Promoted", afterDecision.Decision!.Result);
        Assert.Equal("Buen desempeño en el año", afterDecision.Decision.Note);
        Assert.NotNull(afterDecision.Decision.DecidedByName);

        var overviewRow = Assert.Single((await ReinscriptionsIntegrationTests.OverviewAsync(client, school, targetYear.Id)).Rows);
        Assert.Equal("Promoted", overviewRow.ComputedResult);
        Assert.Equal("Leader", overviewRow.DecisionSource);
        Assert.Equal("Buen desempeño en el año", overviewRow.LeaderNote);
        Assert.Equal(nextGrade.Id, overviewRow.SuggestedGradeLevelId);

        using (var cleared = await EvaluationScenario.SendAsync(client, teacher, HttpMethod.Delete, PromotionPath(school, school.EnrollmentId)))
            Assert.Equal(HttpStatusCode.NoContent, cleared.StatusCode);
        var back = Assert.Single((await ReinscriptionsIntegrationTests.OverviewAsync(client, school, targetYear.Id)).Rows);
        Assert.Equal("Repeats", back.ComputedResult);
        Assert.Equal("Suggestion", back.DecisionSource);
        Assert.Equal(back.SourceGradeLevelId, back.SuggestedGradeLevelId);
    }

    [Fact]
    public async Task TechnicalFailure_SpecialEvaluation_AndRuleOptions_DriveTheSuggestion()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        await SubjectRecoveryIntegrationTests.GradeAllPeriodsAsync(scenario, client, school, 60m);
        await ReinscriptionsIntegrationTests.CreateNextYearAsync(client, school);
        using (var failed = await SubjectRecoveryIntegrationTests.RecordAsync(client, school, 70m, 65m))
            Assert.Equal(HttpStatusCode.OK, failed.StatusCode);

        using (var subject = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Put,
                   $"/api/tenant/academic/subjects/{school.SubjectId}", new UpdateSubjectRequest("MAT-S5", "Matemáticas", true)))
            Assert.True((await subject.Content.ReadFromJsonAsync<SubjectDto>())!.IsTechnical);

        var rule = await SetRuleAsync(client, school, new UpdatePromotionRuleRequest(3, true, true, false));
        Assert.True(rule.UseSpecialEvaluation);
        var special = Assert.Single((await GetPromotionAsync(client, school, school.Director)).Rows);
        Assert.Equal("SpecialEvaluation", special.SuggestedResult);
        Assert.True(Assert.Single(special.FailedSubjects).IsTechnical);

        using (var decided = await DecideAsync(client, school, school.Director, school.EnrollmentId, "SpecialEvaluation"))
            Assert.Equal(HttpStatusCode.NoContent, decided.StatusCode);

        await SetRuleAsync(client, school, new UpdatePromotionRuleRequest(3, true, true, true));
        var technical = Assert.Single((await GetPromotionAsync(client, school, school.Director)).Rows);
        Assert.Equal("Repeats", technical.SuggestedResult);
        Assert.Equal("TechnicalSubjectFailed", technical.SuggestionReason);

        using (var invalidRule = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Put, RulePath, new UpdatePromotionRuleRequest(21)))
            Assert.Equal(HttpStatusCode.BadRequest, invalidRule.StatusCode);
    }

    [Fact]
    public async Task IncompleteGrades_BlockDecision_AndDecisionsAreIsolatedBySchool()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var other = await scenario.CreateSchoolAsync(client);

        using (var incomplete = await DecideAsync(client, school, school.Director, school.EnrollmentId, "Promoted"))
            await EvaluationScenario.AssertProblemAsync(incomplete, HttpStatusCode.Conflict, "PromotionDecision.GradesIncomplete");

        foreach (var target in new[] { school, other })
        {
            await SubjectRecoveryIntegrationTests.GradeAllPeriodsAsync(scenario, client, target, 60m);
            await ReinscriptionsIntegrationTests.CreateNextYearAsync(client, target);
            using var failed = await SubjectRecoveryIntegrationTests.RecordAsync(client, target, 70m, 65m);
            Assert.Equal(HttpStatusCode.OK, failed.StatusCode);
            using var decided = await DecideAsync(client, target, target.Director, target.EnrollmentId, "Repeats");
            Assert.Equal(HttpStatusCode.NoContent, decided.StatusCode);
        }

        // Una decisión de otro colegio no se puede tocar por la sección ajena.
        using (var cross = await DecideAsync(client, other, other.Director, school.EnrollmentId, "Promoted"))
            await EvaluationScenario.AssertProblemAsync(cross, HttpStatusCode.NotFound, "PromotionDecision.EnrollmentNotFound");
        await scenario.AssertIsolationAsync("promotion_decisions", school, other);
    }

    private static string PromotionPath(EvaluationScenario.School school, Guid enrollmentId) =>
        $"/api/tenant/courses/{school.SectionId}/promotion/{enrollmentId}";

    private static Task<HttpResponseMessage> DecideAsync(HttpClient client, EvaluationScenario.School school,
        EvaluationScenario.Actor actor, Guid enrollmentId, string result, string? note = null) =>
        EvaluationScenario.SendAsync(client, actor, HttpMethod.Put, PromotionPath(school, enrollmentId), new SetPromotionDecisionRequest(result, note));

    private static async Task<CoursePromotionDto> GetPromotionAsync(HttpClient client, EvaluationScenario.School school, EvaluationScenario.Actor actor)
    {
        using var response = await EvaluationScenario.SendAsync(client, actor, HttpMethod.Get, $"/api/tenant/courses/{school.SectionId}/promotion");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<CoursePromotionDto>())!;
    }

    private static async Task<PromotionRuleDto> SetRuleAsync(HttpClient client, EvaluationScenario.School school, UpdatePromotionRuleRequest request)
    {
        using var response = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Put, RulePath, request);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<PromotionRuleDto>())!;
    }

    private static async Task<List<MemberDto>> ListMembersAsync(HttpClient client, EvaluationScenario.School school)
    {
        using var response = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get, "/api/tenant/members");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<List<MemberDto>>())!;
    }

    /// <summary>Docente sin otros permisos que los del rol Docente.</summary>
    private static async Task<(EvaluationScenario.Actor Actor, Guid MembershipId)> CreateTeacherAsync(
        EvaluationScenario scenario, HttpClient client, EvaluationScenario.School school, string name = "teacher")
    {
        var slug = school.Director.Subject["director-".Length..];
        var teacher = new EvaluationScenario.Actor($"{name}-{slug}", $"{name}@{slug}.edu.do", school.Director.Host);
        using (var me = await EvaluationScenario.SendAsync(client, teacher with { Host = "localhost:3000" }, HttpMethod.Get, "/api/me"))
            Assert.Equal(HttpStatusCode.OK, me.StatusCode);
        var admin = new EvaluationScenario.Actor($"admin-{slug}", $"admin@{slug}.edu.do", "admin.localhost:3000", "PlatformAdmin");
        using (var membership = await EvaluationScenario.SendAsync(client, admin, HttpMethod.Post,
                   $"/api/platform/institutions/{school.TenantId}/administrators", new AssignInstitutionAdministratorRequest(teacher.Email)))
            Assert.Equal(HttpStatusCode.Created, membership.StatusCode);
        var membershipId = (await ListMembersAsync(client, school)).Single(m => m.Email == teacher.Email).MembershipId;
        await TeacherAssignmentTestData.AddTeacherRoleAsync(scenario.Services, school.TenantId, membershipId);
        await TeacherAssignmentTestData.KeepOnlyTeacherRoleAsync(scenario.Services, school.TenantId, membershipId);
        return (teacher, membershipId);
    }
}

using System.Net;
using System.Net.Http.Json;
using Hisraa.Api.Contracts;
using Hisraa.IntegrationTests.Evaluation;
using Hisraa.IntegrationTests.Infrastructure;
using Hisraa.Modules.Modules.Academic.Contracts;
using Hisraa.Modules.Modules.Enrollments.Contracts;
using Hisraa.Modules.Modules.Grading.Contracts;

namespace Hisraa.IntegrationTests.Api;

[Collection(PostgresDatabaseCollection.Name)]
public sealed class ReinscriptionsIntegrationTests(PostgresIntegrationDatabaseFixture fixture)
{
    private const string BasePath = "/api/tenant/reinscriptions";

    [Fact]
    public async Task Overview_ComputesPromotionFromPublishedFinals_AndRuleIsEditablePerSchool()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var policy = await EvaluationScenario.CreatePolicyAsync(client, school);
        var assignment = await scenario.AssignTeacherAsync(client, school);
        foreach (var period in GradingWorkflowRules.Periods)
        {
            await EvaluationScenario.PostAsync<GradesBatchRecordResultDto>(client, school.Director, "/api/tenant/grading/entries/batch",
                new RecordSectionGradesBatchRequest(school.SectionId, school.SubjectId, policy.Id, period,
                    [new StudentGradeItemRequest(school.EnrollmentId, 60m)], assignment.Id), HttpStatusCode.OK);
            if (period != "P4")
            {
                await EvaluationScenario.PostAsync<PeriodPublicationDto>(client, school.Director,
                    $"/api/tenant/grading/courses/{assignment.Id}/periods/{period}/publish", new PublishGradePeriodRequest(policy.Id), HttpStatusCode.OK);
            }
        }

        await EvaluationScenario.PostAsync<PeriodPublicationDto>(client, school.Director,
            $"/api/tenant/grading/courses/{assignment.Id}/periods/P4/publish", new PublishGradePeriodRequest(policy.Id), HttpStatusCode.OK);
        var (targetYear, nextGrade) = await CreateNextYearAsync(client, school);

        var overview = await OverviewAsync(client, school, targetYear.Id);
        Assert.Equal(3, overview.Rule.MaxPendingSubjects);
        Assert.True(overview.Rule.IsDefault);
        var graded = Assert.Single(overview.Rows);
        Assert.Equal("PendingRecovery", graded.ComputedResult);
        Assert.Equal(1, graded.FailedSubjectsCount);
        var failedSubject = Assert.Single(graded.Subjects);
        Assert.Equal(60m, failedSubject.FinalScore);
        Assert.Equal("PendingCompletive", failedSubject.RecoveryStatus);
        Assert.Equal(nextGrade.Id, graded.SuggestedGradeLevelId);

        using (var invalidRule = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Put, $"{BasePath}/rule", new UpdatePromotionRuleRequest(-1)))
            Assert.Equal(HttpStatusCode.BadRequest, invalidRule.StatusCode);
        using (var rule = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Put, $"{BasePath}/rule", new UpdatePromotionRuleRequest(1)))
            Assert.Equal(HttpStatusCode.OK, rule.StatusCode);

        var updated = await OverviewAsync(client, school, targetYear.Id);
        Assert.Equal(1, updated.Rule.MaxPendingSubjects);
        Assert.False(updated.Rule.IsDefault);
    }

    [Fact]
    public async Task Save_RecordsReinscriptionOrNotReturning_AndValidatesDecision()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var (targetYear, nextGrade) = await CreateNextYearAsync(client, school);
        var noSubjects = Assert.Single((await OverviewAsync(client, school, targetYear.Id)).Rows);
        Assert.Equal("Incomplete", noSubjects.ComputedResult);
        Assert.Null(noSubjects.SuggestedGradeLevelId);

        using (var incomplete = await SaveAsync(client, school, targetYear.Id,
                   new ReinscriptionItemRequest(school.EnrollmentId, "Reinscribed", TargetGradeLevelId: nextGrade.Id)))
            await EvaluationScenario.AssertProblemAsync(incomplete, HttpStatusCode.BadRequest, "Reinscription.ResultRequired");
        using (var noGrade = await SaveAsync(client, school, targetYear.Id,
                   new ReinscriptionItemRequest(school.EnrollmentId, "Reinscribed", "Promoted")))
            await EvaluationScenario.AssertProblemAsync(noGrade, HttpStatusCode.BadRequest, "Reinscription.GradeRequired");
        using (var sameYear = await SaveAsync(client, school, school.YearId,
                   new ReinscriptionItemRequest(school.EnrollmentId, "NotReturning")))
            await EvaluationScenario.AssertProblemAsync(sameYear, HttpStatusCode.BadRequest, "Reinscription.SameYear");

        using (var saved = await SaveAsync(client, school, targetYear.Id,
                   new ReinscriptionItemRequest(school.EnrollmentId, "Reinscribed", "Promoted", nextGrade.Id, Notes: "Foto actualizada")))
        {
            Assert.Equal(HttpStatusCode.OK, saved.StatusCode);
            var result = (await saved.Content.ReadFromJsonAsync<SaveReinscriptionsResultDto>())!;
            Assert.Equal(1, result.SavedCount);
            var row = Assert.Single(result.Overview.Rows);
            Assert.Equal("Reinscribed", row.Status);
            Assert.Equal("Promoted", row.FinalResult);
            Assert.Equal("Incomplete", row.ComputedResult);
            Assert.Equal(nextGrade.Id, row.TargetGradeLevelId);
            Assert.Equal("Foto actualizada", row.Notes);
        }

        using (var changed = await SaveAsync(client, school, targetYear.Id,
                   new ReinscriptionItemRequest(school.EnrollmentId, "NotReturning")))
        {
            Assert.Equal(HttpStatusCode.OK, changed.StatusCode);
            var row = Assert.Single((await changed.Content.ReadFromJsonAsync<SaveReinscriptionsResultDto>())!.Overview.Rows);
            Assert.Equal("NotReturning", row.Status);
            Assert.Null(row.TargetGradeLevelId);
        }
    }

    [Fact]
    public async Task Reinscriptions_AreIsolatedBetweenSchools()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var first = await scenario.CreateSchoolAsync(client);
        var second = await scenario.CreateSchoolAsync(client);
        var targets = new Dictionary<Guid, Guid>();
        foreach (var school in new[] { first, second })
        {
            var (targetYear, _) = await CreateNextYearAsync(client, school);
            targets[school.TenantId] = targetYear.Id;
            using var saved = await SaveAsync(client, school, targetYear.Id, new ReinscriptionItemRequest(school.EnrollmentId, "NotReturning"));
            Assert.Equal(HttpStatusCode.OK, saved.StatusCode);
            using var rule = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Put, $"{BasePath}/rule", new UpdatePromotionRuleRequest(2));
            Assert.Equal(HttpStatusCode.OK, rule.StatusCode);
        }

        var secondTarget = targets[second.TenantId];
        using (var foreignEnrollment = await SaveAsync(client, second, secondTarget, new ReinscriptionItemRequest(first.EnrollmentId, "NotReturning")))
            await EvaluationScenario.AssertProblemAsync(foreignEnrollment, HttpStatusCode.BadRequest, "Reinscription.InvalidEnrollment");
        using (var foreignYear = await EvaluationScenario.SendAsync(client, second.Director, HttpMethod.Get,
                   $"{BasePath}?sourceAcademicYearId={first.YearId}&targetAcademicYearId={secondTarget}"))
            await EvaluationScenario.AssertProblemAsync(foreignYear, HttpStatusCode.BadRequest, "Reinscription.InvalidYear");

        await scenario.AssertIsolationAsync("student_reinscriptions", first, second);
        await scenario.AssertIsolationAsync("promotion_rules", first, second);
    }

    internal static async Task<(AcademicYearDto Year, GradeLevelDto Grade)> CreateNextYearAsync(
        HttpClient client, EvaluationScenario.School school)
    {
        using (var close = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post, $"/api/tenant/academic/years/{school.YearId}/close"))
            Assert.True(close.IsSuccessStatusCode, $"Cerrar año: {(int)close.StatusCode} {await close.Content.ReadAsStringAsync()}");
        var year = await EvaluationScenario.PostAsync<AcademicYearDto>(client, school.Director, "/api/tenant/academic/years",
            new CreateAcademicYearRequest("2027-2028", "Año Escolar 2027-2028", new DateOnly(2027, 8, 23), new DateOnly(2028, 6, 24)));
        using (var open = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post, $"/api/tenant/academic/years/{year.Id}/reopen"))
            Assert.True(open.IsSuccessStatusCode, $"Abrir año: {(int)open.StatusCode} {await open.Content.ReadAsStringAsync()}");
        using var gradesResponse = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get, "/api/tenant/academic/grade-levels");
        var grades = (await gradesResponse.Content.ReadFromJsonAsync<List<GradeLevelDto>>())!;
        var next = grades.FirstOrDefault(g => g.Code == "S6") ?? await EvaluationScenario.PostAsync<GradeLevelDto>(client, school.Director,
            "/api/tenant/academic/grade-levels", new CreateGradeLevelRequest("Secondary", 12, "S6", "6.º de Secundaria"));
        return (year, next);
    }

    internal static async Task<ReinscriptionOverviewDto> OverviewAsync(HttpClient client, EvaluationScenario.School school, Guid targetYearId)
    {
        using var response = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get,
            $"{BasePath}?sourceAcademicYearId={school.YearId}&targetAcademicYearId={targetYearId}");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<ReinscriptionOverviewDto>())!;
    }

    private static Task<HttpResponseMessage> SaveAsync(HttpClient client, EvaluationScenario.School school, Guid targetYearId, params ReinscriptionItemRequest[] items) =>
        EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post, BasePath,
            new SaveReinscriptionsRequest(school.YearId, targetYearId, items));
}

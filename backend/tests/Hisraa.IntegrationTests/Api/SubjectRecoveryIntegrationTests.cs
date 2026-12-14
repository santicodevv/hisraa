using System.Net;
using Hisraa.Api.Contracts;
using Hisraa.IntegrationTests.Evaluation;
using Hisraa.IntegrationTests.Infrastructure;
using Hisraa.Modules.Modules.Enrollments.Contracts;
using Hisraa.Modules.Modules.Grading.Contracts;

namespace Hisraa.IntegrationTests.Api;

/// <summary>Completiva (50/50) y extraordinaria (30/70) de materias reprobadas, y su efecto en la promoción.</summary>
[Collection(PostgresDatabaseCollection.Name)]
public sealed class SubjectRecoveryIntegrationTests(PostgresIntegrationDatabaseFixture fixture)
{
    private const string RecoveryPath = "/api/tenant/reinscriptions/recoveries";

    [Fact]
    public async Task Completive_Recovers_Subject_AndStudentIsPromoted()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        await GradeAllPeriodsAsync(scenario, client, school, 60m);
        var (targetYear, nextGrade) = await ReinscriptionsIntegrationTests.CreateNextYearAsync(client, school);

        using (var noCompletive = await RecordAsync(client, school, null, 90m))
            await EvaluationScenario.AssertProblemAsync(noCompletive, HttpStatusCode.BadRequest, "SubjectRecovery.CompletiveRequired");

        // 60 × 50 % + 70 × 50 % = 65 → todavía reprobada: va a extraordinaria.
        using (var low = await RecordAsync(client, school, 70m, null))
            Assert.Equal(HttpStatusCode.OK, low.StatusCode);
        var pending = Assert.Single((await ReinscriptionsIntegrationTests.OverviewAsync(client, school, targetYear.Id)).Rows);
        Assert.Equal("PendingRecovery", pending.ComputedResult);
        Assert.Equal("PendingExtraordinary", Assert.Single(pending.Subjects).RecoveryStatus);

        // 60 × 50 % + 80 × 50 % = 70 → aprobada en completiva.
        using (var pass = await RecordAsync(client, school, 80m, null))
            Assert.Equal(HttpStatusCode.OK, pass.StatusCode);
        var promoted = Assert.Single((await ReinscriptionsIntegrationTests.OverviewAsync(client, school, targetYear.Id)).Rows);
        Assert.Equal("Promoted", promoted.ComputedResult);
        Assert.Equal(nextGrade.Id, promoted.SuggestedGradeLevelId);
        var subject = Assert.Single(promoted.Subjects);
        Assert.Equal("Recovered", subject.RecoveryStatus);
        Assert.Equal(70m, subject.RecoveryScore);

        using (var notNeeded = await RecordAsync(client, school, 80m, 90m))
            await EvaluationScenario.AssertProblemAsync(notNeeded, HttpStatusCode.BadRequest, "SubjectRecovery.ExtraordinaryNotNeeded");

        var other = await scenario.CreateSchoolAsync(client);
        await GradeAllPeriodsAsync(scenario, client, other, 60m);
        await ReinscriptionsIntegrationTests.CreateNextYearAsync(client, other);
        using (var otherRecovery = await RecordAsync(client, other, 80m, null))
            Assert.Equal(HttpStatusCode.OK, otherRecovery.StatusCode);
        await scenario.AssertIsolationAsync("subject_recoveries", school, other);
    }

    [Fact]
    public async Task FailedExtraordinary_MeansStudentRepeats()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        await GradeAllPeriodsAsync(scenario, client, school, 60m);
        var (targetYear, _) = await ReinscriptionsIntegrationTests.CreateNextYearAsync(client, school);

        // Completiva 65 (no aprueba) y extraordinaria 60 × 30 % + 65 × 70 % = 63,5 → repite.
        using (var response = await RecordAsync(client, school, 70m, 65m))
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var row = Assert.Single((await ReinscriptionsIntegrationTests.OverviewAsync(client, school, targetYear.Id)).Rows);
        Assert.Equal("Repeats", row.ComputedResult);
        Assert.Equal(row.SourceGradeLevelId, row.SuggestedGradeLevelId);
        Assert.Equal("Failed", Assert.Single(row.Subjects).RecoveryStatus);
    }

    [Fact]
    public async Task Recovery_RejectsPassedSubjects_AndOtherSchools()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var other = await scenario.CreateSchoolAsync(client);
        await GradeAllPeriodsAsync(scenario, client, school, 85m);
        await ReinscriptionsIntegrationTests.CreateNextYearAsync(client, school);

        using (var passed = await RecordAsync(client, school, 80m, null))
            await EvaluationScenario.AssertProblemAsync(passed, HttpStatusCode.BadRequest, "Recovery.SubjectNotFailed");
        using (var foreign = await EvaluationScenario.SendAsync(client, other.Director, HttpMethod.Put, RecoveryPath,
                   new RecordSubjectRecoveryRequest(school.YearId, school.EnrollmentId, school.SubjectId, 80m, null)))
            await EvaluationScenario.AssertProblemAsync(foreign, HttpStatusCode.NotFound, "Recovery.EnrollmentNotFound");
    }

    private static Task<HttpResponseMessage> RecordAsync(HttpClient client, EvaluationScenario.School school, decimal? completive, decimal? extraordinary) =>
        EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Put, RecoveryPath,
            new RecordSubjectRecoveryRequest(school.YearId, school.EnrollmentId, school.SubjectId, completive, extraordinary));

    private static async Task GradeAllPeriodsAsync(EvaluationScenario scenario, HttpClient client, EvaluationScenario.School school, decimal score)
    {
        var policy = await EvaluationScenario.CreatePolicyAsync(client, school);
        var assignment = await scenario.AssignTeacherAsync(client, school);
        foreach (var period in GradingWorkflowRules.Periods)
        {
            await EvaluationScenario.PostAsync<GradesBatchRecordResultDto>(client, school.Director, "/api/tenant/grading/entries/batch",
                new RecordSectionGradesBatchRequest(school.SectionId, school.SubjectId, policy.Id, period,
                    [new StudentGradeItemRequest(school.EnrollmentId, score)], assignment.Id), HttpStatusCode.OK);
            await EvaluationScenario.PostAsync<PeriodPublicationDto>(client, school.Director,
                $"/api/tenant/grading/courses/{assignment.Id}/periods/{period}/publish", new PublishGradePeriodRequest(policy.Id), HttpStatusCode.OK);
        }
    }
}

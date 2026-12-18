using System.Net;
using System.Net.Http.Json;
using Hisraa.Api.Contracts;
using Hisraa.IntegrationTests.Evaluation;
using Hisraa.IntegrationTests.Infrastructure;
using Hisraa.Modules.Modules.Academic.Contracts;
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
    public async Task FailedExtraordinary_PromotesWithPendingSubject_UpToTheLimit()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        await GradeAllPeriodsAsync(scenario, client, school, 60m);
        var (targetYear, _) = await ReinscriptionsIntegrationTests.CreateNextYearAsync(client, school);

        // Completiva 65 (no aprueba) y extraordinaria 60 × 30 % + 65 × 70 % = 63,5: pasa debiendo la asignatura.
        using (var response = await RecordAsync(client, school, 70m, 65m))
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var row = Assert.Single((await ReinscriptionsIntegrationTests.OverviewAsync(client, school, targetYear.Id)).Rows);
        Assert.Equal("PromotedWithPending", row.ComputedResult);
        Assert.NotEqual(row.SourceGradeLevelId, row.SuggestedGradeLevelId);
        Assert.Equal("Failed", Assert.Single(row.Subjects).RecoveryStatus);

        // Sin asignaturas pendientes permitidas, la misma reprobada hace repetir.
        using (var strict = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Put, "/api/tenant/reinscriptions/rule",
                   new UpdatePromotionRuleRequest(0)))
            Assert.Equal(HttpStatusCode.OK, strict.StatusCode);
        var repeats = Assert.Single((await ReinscriptionsIntegrationTests.OverviewAsync(client, school, targetYear.Id)).Rows);
        Assert.Equal("Repeats", repeats.ComputedResult);
        Assert.Equal(repeats.SourceGradeLevelId, repeats.SuggestedGradeLevelId);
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

    [Fact]
    public async Task Recovery_RequiresClosedSourceYear()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        await GradeAllPeriodsAsync(scenario, client, school, 60m);

        using var response = await RecordAsync(client, school, 80m, null);
        await EvaluationScenario.AssertProblemAsync(response, HttpStatusCode.Conflict, "Recovery.YearOpen");
    }

    [Fact]
    public async Task FailedExtraordinary_UpdatesSavedDecision_AndClosesOtherRecoveries()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var policy = await EvaluationScenario.CreatePolicyAsync(client, school);
        var science = await EvaluationScenario.PostAsync<SubjectDto>(client, school.Director, "/api/tenant/academic/subjects",
            new CreateSubjectRequest("CIE-S5", "Ciencias"));
        await GradeAllPeriodsAsync(scenario, client, school, 60m, policy);
        await GradeAllPeriodsAsync(scenario, client, school, 60m, policy, science.Id);
        var (targetYear, nextGrade) = await ReinscriptionsIntegrationTests.CreateNextYearAsync(client, school);
        using (var strict = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Put, "/api/tenant/reinscriptions/rule",
                   new UpdatePromotionRuleRequest(0)))
            Assert.Equal(HttpStatusCode.OK, strict.StatusCode);

        using (var save = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post, "/api/tenant/reinscriptions",
                   new SaveReinscriptionsRequest(school.YearId, targetYear.Id,
                       [new ReinscriptionItemRequest(school.EnrollmentId, "Reinscribed", TargetGradeLevelId: nextGrade.Id)])))
            Assert.Equal(HttpStatusCode.OK, save.StatusCode);

        // Completiva 65 y extraordinaria 63,5 en Matemáticas: reprueba y repite.
        using (var failed = await RecordAsync(client, school, 70m, 65m))
            Assert.Equal(HttpStatusCode.OK, failed.StatusCode);

        var row = Assert.Single((await ReinscriptionsIntegrationTests.OverviewAsync(client, school, targetYear.Id)).Rows);
        Assert.Equal("Repeats", row.ComputedResult);
        Assert.Equal("Repeats", row.FinalResult);
        Assert.Equal(row.SourceGradeLevelId, row.TargetGradeLevelId);
        Assert.Equal("NotRequired", row.Subjects.Single(x => x.SubjectId == science.Id).RecoveryStatus);

        using var notRequired = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Put, RecoveryPath,
            new RecordSubjectRecoveryRequest(school.YearId, school.EnrollmentId, science.Id, 90m, null));
        await EvaluationScenario.AssertProblemAsync(notRequired, HttpStatusCode.Conflict, "Recovery.NotRequired");
    }

    [Fact]
    public async Task PendingSubject_IsCarried_AndSettledWithAnExam()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var other = await scenario.CreateSchoolAsync(client);
        await GradeAllPeriodsAsync(scenario, client, school, 60m);
        var (targetYear, nextGrade) = await ReinscriptionsIntegrationTests.CreateNextYearAsync(client, school);
        using (var failed = await RecordAsync(client, school, 70m, 65m))
            Assert.Equal(HttpStatusCode.OK, failed.StatusCode);

        using (var notCarried = await SendPendingExamAsync(client, school, 80m))
            await EvaluationScenario.AssertProblemAsync(notCarried, HttpStatusCode.NotFound, "PendingSubject.NotFound");

        using (var save = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post, "/api/tenant/reinscriptions",
                   new SaveReinscriptionsRequest(school.YearId, targetYear.Id,
                       [new ReinscriptionItemRequest(school.EnrollmentId, "Reinscribed", TargetGradeLevelId: nextGrade.Id)])))
            Assert.Equal(HttpStatusCode.OK, save.StatusCode);
        var row = Assert.Single((await ReinscriptionsIntegrationTests.OverviewAsync(client, school, targetYear.Id)).Rows);
        Assert.Equal("PromotedWithPending", row.FinalResult);
        Assert.Equal([school.SubjectId], row.PendingSubjectIds);

        var burned = await ReadAsync<CarriedSubjectDto>(await SendPendingExamAsync(client, school, 50m));
        Assert.Equal("Failed", burned.Status);
        var passed = await ReadAsync<CarriedSubjectDto>(await SendPendingExamAsync(client, school, 80m));
        Assert.Equal("Passed", passed.Status);
        Assert.Equal(80m, passed.ExamScore);
        Assert.Equal("Matemáticas", passed.SubjectName);

        using (var foreign = await EvaluationScenario.SendAsync(client, other.Director, HttpMethod.Put, "/api/tenant/reinscriptions/pending-exams",
                   new RecordPendingExamRequest(school.EnrollmentId, school.SubjectId, 90m)))
            await EvaluationScenario.AssertProblemAsync(foreign, HttpStatusCode.NotFound, "PendingSubject.NotFound");
    }

    [Fact]
    public async Task NextYear_ShowsOwedSubject_AndFailedExamMeansRepeatingTheCurrentGrade()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        await GradeAllPeriodsAsync(scenario, client, school, 60m);
        var (nextYear, nextGrade) = await ReinscriptionsIntegrationTests.CreateNextYearAsync(client, school);
        using (var failed = await RecordAsync(client, school, 70m, 65m))
            Assert.Equal(HttpStatusCode.OK, failed.StatusCode);
        using (var save = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post, "/api/tenant/reinscriptions",
                   new SaveReinscriptionsRequest(school.YearId, nextYear.Id,
                       [new ReinscriptionItemRequest(school.EnrollmentId, "Reinscribed", TargetGradeLevelId: nextGrade.Id)])))
            Assert.Equal(HttpStatusCode.OK, save.StatusCode);

        // Año siguiente: el estudiante cursa el grado nuevo y debe Matemáticas del anterior.
        var section = await EvaluationScenario.PostAsync<SchoolSectionDto>(client, school.Director, "/api/tenant/academic/sections",
            new CreateSchoolSectionRequest(nextYear.Id, nextGrade.Id, "A", "Morning", 30));
        var student = Assert.Single((await ReinscriptionsIntegrationTests.OverviewAsync(client, school, nextYear.Id)).Rows).StudentId;
        using (var place = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post, "/api/tenant/placements",
                   new PlaceStudentsRequest(nextYear.Id, [new PlacementItemRequest(student, section.Id)])))
            Assert.True(place.IsSuccessStatusCode, await place.Content.ReadAsStringAsync());

        var burned = await ReadAsync<CarriedSubjectDto>(await SendPendingExamAsync(client, school, 50m));
        Assert.Equal("Failed", burned.Status);

        using (var close = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post, $"/api/tenant/academic/years/{nextYear.Id}/close"))
            Assert.True(close.IsSuccessStatusCode, await close.Content.ReadAsStringAsync());
        var thirdYear = await EvaluationScenario.PostAsync<AcademicYearDto>(client, school.Director, "/api/tenant/academic/years",
            new CreateAcademicYearRequest("2028-2029", "Año Escolar 2028-2029", new DateOnly(2028, 8, 21), new DateOnly(2029, 6, 22)));
        using (var openThird = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post, $"/api/tenant/academic/years/{thirdYear.Id}/reopen"))
            Assert.True(openThird.IsSuccessStatusCode, await openThird.Content.ReadAsStringAsync());

        using var response = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get,
            $"/api/tenant/reinscriptions?sourceAcademicYearId={nextYear.Id}&targetAcademicYearId={thirdYear.Id}");
        var overview = (await response.Content.ReadFromJsonAsync<ReinscriptionOverviewDto>())!;
        var row = Assert.Single(overview.Rows);
        var owed = Assert.Single(row.CarriedSubjects);
        Assert.Equal("Matemáticas", owed.SubjectName);
        Assert.Equal("Failed", owed.Status);
        Assert.Equal("Repeats", row.ComputedResult);
        Assert.Equal(nextGrade.Id, row.SuggestedGradeLevelId);

        using (var closedYear = await SendPendingExamAsync(client, school, 90m))
            await EvaluationScenario.AssertProblemAsync(closedYear, HttpStatusCode.Conflict, "PendingSubject.YearClosed");
    }

    private static Task<HttpResponseMessage> SendPendingExamAsync(HttpClient client, EvaluationScenario.School school, decimal? score) =>
        EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Put, "/api/tenant/reinscriptions/pending-exams",
            new RecordPendingExamRequest(school.EnrollmentId, school.SubjectId, score));

    private static async Task<T> ReadAsync<T>(HttpResponseMessage response)
    {
        using (response)
        {
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            return (await response.Content.ReadFromJsonAsync<T>())!;
        }
    }

    internal static Task<HttpResponseMessage> RecordAsync(HttpClient client, EvaluationScenario.School school, decimal? completive, decimal? extraordinary) =>
        EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Put, RecoveryPath,
            new RecordSubjectRecoveryRequest(school.YearId, school.EnrollmentId, school.SubjectId, completive, extraordinary));

    internal static async Task GradeAllPeriodsAsync(EvaluationScenario scenario, HttpClient client, EvaluationScenario.School school, decimal score,
        EvaluationPolicyVersionDto? policy = null, Guid? subjectId = null)
    {
        policy ??= await EvaluationScenario.CreatePolicyAsync(client, school);
        var assignment = await scenario.AssignTeacherAsync(client, school, subjectId: subjectId);
        foreach (var period in GradingWorkflowRules.Periods)
        {
            await EvaluationScenario.PostAsync<GradesBatchRecordResultDto>(client, school.Director, "/api/tenant/grading/entries/batch",
                new RecordSectionGradesBatchRequest(school.SectionId, subjectId ?? school.SubjectId, policy.Id, period,
                    [new StudentGradeItemRequest(school.EnrollmentId, score)], assignment.Id), HttpStatusCode.OK);
            await EvaluationScenario.PostAsync<PeriodPublicationDto>(client, school.Director,
                $"/api/tenant/grading/courses/{assignment.Id}/periods/{period}/publish", new PublishGradePeriodRequest(policy.Id), HttpStatusCode.OK);
        }
    }
}

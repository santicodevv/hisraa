using System.Net;
using System.Net.Http.Json;
using Hisraa.Api.Contracts;
using Hisraa.IntegrationTests.Evaluation;
using Hisraa.IntegrationTests.Infrastructure;
using Hisraa.Modules.Modules.Academic.Contracts;
using Hisraa.Modules.Modules.Authorization.Contracts;
using Hisraa.Modules.Modules.Enrollments.Contracts;

namespace Hisraa.IntegrationTests.Api;

/// <summary>
/// Sección Exámenes pendientes: el docente de la materia en el curso nuevo registra la nota, solo la administración
/// corrige o da otra oportunidad, y Promoción se bloquea con examen pendiente y repite sola con examen reprobado.
/// </summary>
[Collection(PostgresDatabaseCollection.Name)]
public sealed class PendingExamsIntegrationTests(PostgresIntegrationDatabaseFixture fixture)
{
    private const string ListPath = "/api/tenant/pending-exams";
    private const string ScorePath = "/api/tenant/pending-exams/score";
    private const string RetryPath = "/api/tenant/pending-exams/retry";

    [Fact]
    public async Task Teacher_RecordsOnce_AdminGrantsRetry_AndPromotionFollowsTheExam()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var other = await scenario.CreateSchoolAsync(client);
        var (nextYear, section) = await CarryMathematicsAsync(scenario, client, school);

        var mathTeacher = NewTeacher(school);
        var scienceTeacher = NewTeacher(school);
        var next = school with { YearId = nextYear.Id, SectionId = section.Id };
        await scenario.AssignTeacherAsync(client, next, mathTeacher);
        var science = await EvaluationScenario.PostAsync<SubjectDto>(client, school.Director, "/api/tenant/academic/subjects",
            new CreateSubjectRequest("CIE-PE", "Ciencias"));
        await scenario.AssignTeacherAsync(client, next, scienceTeacher, science.Id);
        await KeepOnlyTeacherAsync(scenario, client, school, mathTeacher);
        await KeepOnlyTeacherAsync(scenario, client, school, scienceTeacher);

        // Lista: la administración y el docente de Matemáticas la ven; el de Ciencias y otro colegio, no.
        var adminList = await ListAsync(client, school.Director, nextYear.Id);
        var item = Assert.Single(adminList.Items);
        Assert.True(adminList.IsAdministration);
        Assert.Equal(("Matemáticas", "Pending", "6.º de Secundaria A"), (item.SubjectName, item.Status, item.CurrentSectionLabel));
        Assert.Equal(1, adminList.PendingCount);
        Assert.Single((await ListAsync(client, mathTeacher, nextYear.Id)).Items);
        Assert.Empty((await ListAsync(client, scienceTeacher, nextYear.Id)).Items);
        Assert.Empty((await ListAsync(client, other.Director, nextYear.Id)).Items);

        // Con el examen pendiente, Promoción del curso nuevo está bloqueada.
        await AssertDecisionAsync(client, school.Director, section.Id, item.StudentId, nextYear.Id, "PromotionDecision.PendingExam");

        // Solo el docente de la materia registra; una vez registrada, no la corrige.
        using (var notHis = await ScoreAsync(client, scienceTeacher, item, 90m))
            await EvaluationScenario.AssertProblemAsync(notHis, HttpStatusCode.Forbidden, "PendingExam.Forbidden");
        var failed = await ReadAsync<CarriedSubjectDto>(await ScoreAsync(client, mathTeacher, item, 50m));
        Assert.Equal(("Failed", 1), (failed.Status, failed.Attempt));
        using (var correction = await ScoreAsync(client, mathTeacher, item, 90m))
            await EvaluationScenario.AssertProblemAsync(correction, HttpStatusCode.Forbidden, "PendingExam.Forbidden");

        // Reprobado y sin nueva oportunidad: repite automáticamente.
        var promotion = await PromotionAsync(client, school.Director, section.Id);
        var row = Assert.Single(promotion.Rows);
        Assert.True(row.AutoRepeats);
        Assert.Equal("Failed", Assert.Single(row.CarriedSubjects!).Status);
        await AssertDecisionAsync(client, school.Director, section.Id, item.StudentId, nextYear.Id, "PromotionDecision.CarriedSubjectFailed");

        // Solo la administración da otra oportunidad, con motivo; el docente registra el intento 2.
        using (var byTeacher = await EvaluationScenario.SendAsync(client, mathTeacher, HttpMethod.Post, RetryPath,
                   new GrantPendingExamRetryRequest(item.SourceEnrollmentId, item.SubjectId, "Quiero otra")))
            Assert.Equal(HttpStatusCode.Forbidden, byTeacher.StatusCode);
        using (var noReason = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post, RetryPath,
                   new GrantPendingExamRetryRequest(item.SourceEnrollmentId, item.SubjectId, "")))
            Assert.Equal(HttpStatusCode.BadRequest, noReason.StatusCode);
        using (var foreign = await EvaluationScenario.SendAsync(client, other.Director, HttpMethod.Post, RetryPath,
                   new GrantPendingExamRetryRequest(item.SourceEnrollmentId, item.SubjectId, "Certificado médico")))
            await EvaluationScenario.AssertProblemAsync(foreign, HttpStatusCode.NotFound, "PendingSubject.NotFound");
        var retry = await ReadAsync<CarriedSubjectDto>(await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post, RetryPath,
            new GrantPendingExamRetryRequest(item.SourceEnrollmentId, item.SubjectId, "Certificado médico")));
        Assert.Equal(("Pending", 2), (retry.Status, retry.Attempt));
        Assert.False(Assert.Single((await PromotionAsync(client, school.Director, section.Id)).Rows).AutoRepeats);

        var passed = await ReadAsync<CarriedSubjectDto>(await ScoreAsync(client, mathTeacher, item, 85m));
        Assert.Equal(("Passed", 2, 85m), (passed.Status, passed.Attempt, passed.ExamScore));
        var history = Assert.Single((await ListAsync(client, school.Director, nextYear.Id)).Items).Attempts;
        Assert.Equal([(1, 50m, (string?)null), (2, 85m, "Certificado médico")], history.Select(a => (a.Number, a.Score!.Value, a.GrantReason)));

        // Aprobado el examen, el bloqueo de asignatura pendiente desaparece (faltan las notas del año nuevo).
        await AssertDecisionAsync(client, school.Director, section.Id, item.StudentId, nextYear.Id, "PromotionDecision.GradesIncomplete");
    }

    [Fact]
    public async Task List_FiltersByStatusAndSearch_Paginates_AndAttemptsAreIsolated()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var other = await scenario.CreateSchoolAsync(client);
        var (nextYear, _) = await CarryMathematicsAsync(scenario, client, school);
        var (otherYear, _) = await CarryMathematicsAsync(scenario, client, other);

        var list = await ListAsync(client, school.Director, nextYear.Id, "&status=Passed");
        Assert.Empty(list.Items);
        Assert.Equal(1, list.PendingCount);
        Assert.Single((await ListAsync(client, school.Director, nextYear.Id, "&search=matem")).Items);
        Assert.Empty((await ListAsync(client, school.Director, nextYear.Id, "&search=zzz")).Items);
        var paged = await ListAsync(client, school.Director, nextYear.Id, "&page=2&pageSize=500");
        Assert.Equal((2, 50, 1), (paged.Page, paged.PageSize, paged.Total));
        Assert.Empty(paged.Items);

        foreach (var (owner, yearId) in new[] { (school, nextYear.Id), (other, otherYear.Id) })
        {
            var owed = Assert.Single((await ListAsync(client, owner.Director, yearId)).Items);
            using var recorded = await ScoreAsync(client, owner.Director, owed, 75m);
            Assert.Equal(HttpStatusCode.OK, recorded.StatusCode);
        }

        Assert.Equal(1, (await ListAsync(client, school.Director, nextYear.Id, "&status=Passed")).Total);
        await scenario.AssertIsolationAsync("pending_exam_attempts", school, other);
    }

    /// <summary>El estudiante reprueba Matemáticas, pasa debiéndola al año siguiente y queda colocado en una sección.</summary>
    private static async Task<(AcademicYearDto Year, SchoolSectionDto Section)> CarryMathematicsAsync(
        EvaluationScenario scenario, HttpClient client, EvaluationScenario.School school)
    {
        await SubjectRecoveryIntegrationTests.GradeAllPeriodsAsync(scenario, client, school, 60m);
        var (nextYear, nextGrade) = await ReinscriptionsIntegrationTests.CreateNextYearAsync(client, school);
        using (var failed = await SubjectRecoveryIntegrationTests.RecordAsync(client, school, 70m, 65m))
            Assert.Equal(HttpStatusCode.OK, failed.StatusCode);
        using (var save = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post, "/api/tenant/reinscriptions",
                   new SaveReinscriptionsRequest(school.YearId, nextYear.Id,
                       [new ReinscriptionItemRequest(school.EnrollmentId, "Reinscribed", TargetGradeLevelId: nextGrade.Id)])))
            Assert.Equal(HttpStatusCode.OK, save.StatusCode);

        var section = await EvaluationScenario.PostAsync<SchoolSectionDto>(client, school.Director, "/api/tenant/academic/sections",
            new CreateSchoolSectionRequest(nextYear.Id, nextGrade.Id, "A", "Morning", 30));
        var student = Assert.Single((await ReinscriptionsIntegrationTests.OverviewAsync(client, school, nextYear.Id)).Rows).StudentId;
        using (var place = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post, "/api/tenant/placements",
                   new PlaceStudentsRequest(nextYear.Id, [new PlacementItemRequest(student, section.Id)])))
            Assert.True(place.IsSuccessStatusCode, await place.Content.ReadAsStringAsync());
        return (nextYear, section);
    }

    private static EvaluationScenario.Actor NewTeacher(EvaluationScenario.School school)
    {
        var id = Guid.NewGuid().ToString("N");
        return new EvaluationScenario.Actor($"teacher-{id}", $"teacher-{id}@example.test", school.Director.Host);
    }

    private static async Task KeepOnlyTeacherAsync(EvaluationScenario scenario, HttpClient client, EvaluationScenario.School school, EvaluationScenario.Actor teacher)
    {
        using var response = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get, "/api/tenant/members");
        var members = (await response.Content.ReadFromJsonAsync<List<MemberDto>>())!;
        await TeacherAssignmentTestData.KeepOnlyTeacherRoleAsync(scenario.Services, school.TenantId,
            members.Single(m => m.Email == teacher.Email).MembershipId);
    }

    private static async Task<PendingExamListDto> ListAsync(HttpClient client, EvaluationScenario.Actor actor, Guid yearId, string extra = "")
    {
        using var response = await EvaluationScenario.SendAsync(client, actor, HttpMethod.Get, $"{ListPath}?academicYearId={yearId}{extra}");
        Assert.True(response.StatusCode == HttpStatusCode.OK, await response.Content.ReadAsStringAsync());
        return (await response.Content.ReadFromJsonAsync<PendingExamListDto>())!;
    }

    private static Task<HttpResponseMessage> ScoreAsync(HttpClient client, EvaluationScenario.Actor actor, PendingExamItemDto item, decimal? score) =>
        EvaluationScenario.SendAsync(client, actor, HttpMethod.Put, ScorePath, new RecordPendingExamRequest(item.SourceEnrollmentId, item.SubjectId, score));

    private static async Task<CoursePromotionDto> PromotionAsync(HttpClient client, EvaluationScenario.Actor actor, Guid sectionId)
    {
        using var response = await EvaluationScenario.SendAsync(client, actor, HttpMethod.Get, $"/api/tenant/courses/{sectionId}/promotion");
        Assert.True(response.StatusCode == HttpStatusCode.OK, await response.Content.ReadAsStringAsync());
        return (await response.Content.ReadFromJsonAsync<CoursePromotionDto>())!;
    }

    private static async Task AssertDecisionAsync(HttpClient client, EvaluationScenario.Actor actor, Guid sectionId, Guid studentId, Guid yearId, string code)
    {
        var row = Assert.Single((await PromotionAsync(client, actor, sectionId)).Rows);
        Assert.Equal(studentId, row.StudentId);
        using var response = await EvaluationScenario.SendAsync(client, actor, HttpMethod.Put,
            $"/api/tenant/courses/{sectionId}/promotion/{row.EnrollmentId}", new SetPromotionDecisionRequest("Promoted"));
        await EvaluationScenario.AssertProblemAsync(response, HttpStatusCode.Conflict, code);
    }

    private static async Task<T> ReadAsync<T>(HttpResponseMessage response)
    {
        using (response)
        {
            Assert.True(response.StatusCode == HttpStatusCode.OK, await response.Content.ReadAsStringAsync());
            return (await response.Content.ReadFromJsonAsync<T>())!;
        }
    }
}

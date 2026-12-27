using System.Net;
using System.Net.Http.Json;
using System.Text;
using Hisraa.Api.Contracts;
using Hisraa.IntegrationTests.Infrastructure;
using Hisraa.Modules.Modules.Authorization.Contracts;
using Hisraa.Modules.Modules.Grading.Contracts;
using Hisraa.Modules.Modules.ReportCards.Contracts;

namespace Hisraa.IntegrationTests.Evaluation;

[Collection(PostgresDatabaseCollection.Name)]
public sealed class ReportCardPdfIntegrationTests(PostgresIntegrationDatabaseFixture fixture)
{
    [Fact]
    public async Task Pdf_MatchesPublishedAndCorrectedSnapshots_UsesPolicyThreshold_AndIsReadyPerPeriod()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var foreign = await scenario.CreateSchoolAsync(client);
        var policy = await EvaluationScenario.PostAsync<EvaluationPolicyVersionDto>(client, school.Director,
            "/api/tenant/grading/policies", EvaluationScenario.Policy(school) with { MinPassingScore = 75 });
        var assignment = await scenario.AssignTeacherAsync(client, school);
        using var membersResponse = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get, "/api/tenant/members");
        var member = (await membersResponse.Content.ReadFromJsonAsync<List<MemberDto>>())!.Single(x => x.Email == school.Director.Email);
        using var appointed = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Put,
            $"/api/tenant/academic/sections/{school.SectionId}/tutor", new AssignSectionTutorRequest(member.MembershipId));
        Assert.Equal(HttpStatusCode.OK, appointed.StatusCode);

        await PublishPeriodAsync("P1", 72);
        using (var early = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get,
            $"/api/tenant/report-cards/enrollments/{school.EnrollmentId}/period-pdf?periodCode=P2"))
            await EvaluationScenario.AssertProblemAsync(early, HttpStatusCode.Conflict, "ReportCard.IncompletePeriod");
        using (var final = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get,
            $"/api/tenant/report-cards/enrollments/{school.EnrollmentId}/period-pdf?periodCode=FINAL"))
            await EvaluationScenario.AssertProblemAsync(final, HttpStatusCode.Conflict, "ReportCard.FinalNotPublished");
        // El boletín de P1 sale en cuanto P1 está publicado, sin esperar los demás períodos.
        using (var partial = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get,
            $"/api/tenant/report-cards/enrollments/{school.EnrollmentId}/period-pdf?periodCode=P1"))
        {
            Assert.Equal(HttpStatusCode.OK, partial.StatusCode);
            Assert.Equal("nosniff", partial.Headers.GetValues("X-Content-Type-Options").Single());
            var text = Encoding.ASCII.GetString(await partial.Content.ReadAsByteArrayAsync());
            Assert.Contains("Promedio de P1: 72", text);
        }
        using (var foreignPeriod = await EvaluationScenario.SendAsync(client, foreign.Director, HttpMethod.Get,
            $"/api/tenant/report-cards/enrollments/{school.EnrollmentId}/period-pdf?periodCode=P1"))
            Assert.Equal(HttpStatusCode.NotFound, foreignPeriod.StatusCode);

        foreach (var period in new[] { "P2", "P3", "P4" }) await PublishPeriodAsync(period, 72);
        var snapshot = await PublishFinalAsync(null);
        var original = await ReadPdfAsync(snapshot, school.Director);
        Assert.Contains("Matem", original);
        Assert.Contains("Promedio final: 72)", original);
        Assert.Contains("aprobar: 75)", original);
        using (var crossTenant = await EvaluationScenario.SendAsync(client, foreign.Director, HttpMethod.Get,
            $"/api/tenant/report-cards/snapshots/{snapshot}/pdf"))
            Assert.Equal(HttpStatusCode.NotFound, crossTenant.StatusCode);

        using (var reopen = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post,
            $"/api/tenant/grading/courses/{assignment.Id}/periods/P1/reopen", new ReopenGradePeriodRequest("Corrección explícita para prueba PDF")))
            Assert.Equal(HttpStatusCode.NoContent, reopen.StatusCode);
        Assert.Equal(original, await ReadPdfAsync(snapshot, school.Director));
        await PublishPeriodAsync("P1", 88);
        var corrected = await PublishFinalAsync("Rectificación verificada de boleta PDF");
        Assert.NotEqual(snapshot, corrected);
        var revised = await ReadPdfAsync(corrected, school.Director);
        Assert.Contains("Promedio final: 76)", revised);
        Assert.Contains("(88)", revised);
        Assert.Contains("Versi\\363n 2", revised);
        Assert.Equal(original, await ReadPdfAsync(snapshot, school.Director));

        async Task PublishPeriodAsync(string period, decimal score)
        {
            await EvaluationScenario.PostAsync<GradesBatchRecordResultDto>(client, school.Director,
                "/api/tenant/grading/entries/batch", new RecordSectionGradesBatchRequest(school.SectionId,
                    school.SubjectId, policy.Id, period, [new(school.EnrollmentId, score)], assignment.Id), HttpStatusCode.OK);
            await EvaluationScenario.PostAsync<PeriodPublicationDto>(client, school.Director,
                $"/api/tenant/grading/courses/{assignment.Id}/periods/{period}/publish", new PublishGradePeriodRequest(policy.Id), HttpStatusCode.OK);
        }
        async Task<Guid> PublishFinalAsync(string? reason)
        {
            using var reviewResponse = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get,
                $"/api/tenant/report-cards/final-review?sectionId={school.SectionId}");
            Assert.Equal(HttpStatusCode.OK, reviewResponse.StatusCode);
            var workspace = (await reviewResponse.Content.ReadFromJsonAsync<FinalReviewWorkspaceDto>())!;
            await EvaluationScenario.PostAsync<SectionFinalReviewDto>(client, school.Director,
                "/api/tenant/report-cards/final-review/approve", new ApproveSectionFinalRequest(school.SectionId, workspace.SourceFingerprint!), HttpStatusCode.OK);
            var published = await EvaluationScenario.PostAsync<FinalPublicationResultDto>(client, school.Director,
                "/api/tenant/report-cards/final/publish", new PublishSectionFinalRequest(school.SectionId, workspace.SourceFingerprint!, reason), HttpStatusCode.OK);
            return Assert.Single(published.SnapshotIds);
        }
        async Task<string> ReadPdfAsync(Guid id, EvaluationScenario.Actor actor)
        {
            using var response = await EvaluationScenario.SendAsync(client, actor, HttpMethod.Get, $"/api/tenant/report-cards/snapshots/{id}/pdf");
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            Assert.Equal("application/pdf", response.Content.Headers.ContentType?.MediaType);
            Assert.Contains("no-store", response.Headers.CacheControl!.ToString());
            var bytes = await response.Content.ReadAsByteArrayAsync();
            var text = Encoding.ASCII.GetString(bytes);
            Assert.StartsWith("%PDF-1.4", text);
            return text;
        }
    }
}

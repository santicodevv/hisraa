using System.Net;
using System.Net.Http.Json;
using Hisraa.Api.Contracts;
using Hisraa.IntegrationTests.Evaluation;
using Hisraa.IntegrationTests.Infrastructure;
using Hisraa.Modules.Modules.Academic.Contracts;
using Hisraa.Modules.Modules.Enrollments.Contracts;
using Hisraa.Modules.Modules.Students.Contracts;

namespace Hisraa.IntegrationTests.Api;

[Collection(PostgresDatabaseCollection.Name)]
public sealed class PlacementsIntegrationTests(PostgresIntegrationDatabaseFixture fixture)
{
    private const string BasePath = "/api/tenant/placements";

    [Fact]
    public async Task Placement_ListsReinscribedAndAdmitted_RespectsGradeAndCapacity_AllOrNothing()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var next = await PrepareNextYearAsync(client, school);

        var overview = await OverviewAsync(client, school, next.Year.Id);
        Assert.Equal(2, overview.Candidates.Count);
        var returning = overview.Candidates.Single(c => c.Source == "Reinscription");
        var admitted = overview.Candidates.Single(c => c.Source == "Admission");
        Assert.Equal(next.Grade.Id, returning.GradeLevelId);
        Assert.Equal("Promoted", returning.PromotionResult);
        Assert.Equal("Colegio San Juan", admitted.PreviousSchoolName);
        Assert.Equal(0, overview.PlacedCount);

        using (var full = await PlaceAsync(client, school, next.Year.Id, (returning.StudentId, next.SmallSection.Id), (admitted.StudentId, next.SmallSection.Id)))
            await EvaluationScenario.AssertProblemAsync(full, HttpStatusCode.Conflict, "Enrollment.SectionCapacityExceeded");
        Assert.Equal(2, (await OverviewAsync(client, school, next.Year.Id)).Candidates.Count);

        using (var mismatch = await PlaceAsync(client, school, next.Year.Id, (returning.StudentId, next.OtherGradeSection.Id)))
            await EvaluationScenario.AssertProblemAsync(mismatch, HttpStatusCode.BadRequest, "Placement.GradeMismatch");

        using (var placed = await PlaceAsync(client, school, next.Year.Id, (returning.StudentId, next.SmallSection.Id), (admitted.StudentId, next.LargeSection.Id)))
        {
            Assert.Equal(HttpStatusCode.OK, placed.StatusCode);
            var result = (await placed.Content.ReadFromJsonAsync<PlaceStudentsResultDto>())!;
            Assert.Equal(2, result.PlacedCount);
            Assert.Empty(result.Overview.Candidates);
            Assert.Equal(2, result.Overview.PlacedCount);
            Assert.Equal(1, result.Overview.Sections.Single(s => s.SectionId == next.SmallSection.Id).ActiveCount);
        }

        using (var again = await PlaceAsync(client, school, next.Year.Id, (returning.StudentId, next.LargeSection.Id)))
            await EvaluationScenario.AssertProblemAsync(again, HttpStatusCode.BadRequest, "Placement.NotCandidate");
    }

    [Fact]
    public async Task Placement_RejectsStudentsAndYearsFromAnotherSchool()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var first = await scenario.CreateSchoolAsync(client);
        var second = await scenario.CreateSchoolAsync(client);
        var firstNext = await PrepareNextYearAsync(client, first);
        var secondNext = await PrepareNextYearAsync(client, second);
        var foreignCandidate = (await OverviewAsync(client, first, firstNext.Year.Id)).Candidates[0];

        using (var foreignStudent = await PlaceAsync(client, second, secondNext.Year.Id, (foreignCandidate.StudentId, secondNext.LargeSection.Id)))
            await EvaluationScenario.AssertProblemAsync(foreignStudent, HttpStatusCode.BadRequest, "Placement.NotCandidate");
        using (var foreignYear = await EvaluationScenario.SendAsync(client, second.Director, HttpMethod.Get, $"{BasePath}?academicYearId={firstNext.Year.Id}"))
            await EvaluationScenario.AssertProblemAsync(foreignYear, HttpStatusCode.BadRequest, "Placement.InvalidYear");
        Assert.DoesNotContain((await OverviewAsync(client, second, secondNext.Year.Id)).Candidates, c => c.StudentId == foreignCandidate.StudentId);
    }

    private static async Task<NextYear> PrepareNextYearAsync(HttpClient client, EvaluationScenario.School school)
    {
        using (var close = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post, $"/api/tenant/academic/years/{school.YearId}/close"))
            Assert.True(close.IsSuccessStatusCode);
        var year = await EvaluationScenario.PostAsync<AcademicYearDto>(client, school.Director, "/api/tenant/academic/years",
            new CreateAcademicYearRequest("2027-2028", "Año Escolar 2027-2028", new DateOnly(2027, 8, 23), new DateOnly(2028, 6, 24)));
        using (var open = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post, $"/api/tenant/academic/years/{year.Id}/reopen"))
            Assert.True(open.IsSuccessStatusCode);
        var grade = await EvaluationScenario.PostAsync<GradeLevelDto>(client, school.Director, "/api/tenant/academic/grade-levels",
            new CreateGradeLevelRequest("Secondary", 12, "S6", "6.º de Secundaria"));
        var otherGrade = await EvaluationScenario.PostAsync<GradeLevelDto>(client, school.Director, "/api/tenant/academic/grade-levels",
            new CreateGradeLevelRequest("Primary", 1, "P1", "1.º de Primaria"));
        var small = await EvaluationScenario.PostAsync<SchoolSectionDto>(client, school.Director, "/api/tenant/academic/sections",
            new CreateSchoolSectionRequest(year.Id, grade.Id, "A", "Morning", 1));
        var large = await EvaluationScenario.PostAsync<SchoolSectionDto>(client, school.Director, "/api/tenant/academic/sections",
            new CreateSchoolSectionRequest(year.Id, grade.Id, "B", "Morning", 30));
        var other = await EvaluationScenario.PostAsync<SchoolSectionDto>(client, school.Director, "/api/tenant/academic/sections",
            new CreateSchoolSectionRequest(year.Id, otherGrade.Id, "A", "Morning", 30));

        using (var reinscribe = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post, "/api/tenant/reinscriptions",
                   new SaveReinscriptionsRequest(school.YearId, year.Id, [new ReinscriptionItemRequest(school.EnrollmentId, "Reinscribed", "Promoted", grade.Id)])))
            Assert.Equal(HttpStatusCode.OK, reinscribe.StatusCode);

        var application = await EvaluationScenario.PostAsync<AdmissionApplicationDto>(client, school.Director, "/api/tenant/admissions",
            new UpsertAdmissionApplicationRequest(year.Id, grade.Id, "Camila", "Rodríguez", new DateOnly(2010, 3, 9), "María Peña", "Madre",
                PreviousSchoolName: "Colegio San Juan", GuardianPhoneNumber: "809-555-0101"));
        await EvaluationScenario.PostAsync<AdmissionApplicationDto>(client, school.Director, $"/api/tenant/admissions/{application.Id}/accept",
            new AcceptAdmissionApplicationRequest($"EST-{Guid.NewGuid():N}"[..14]), HttpStatusCode.OK);

        return new NextYear(year, grade, small, large, other);
    }

    private static async Task<PlacementOverviewDto> OverviewAsync(HttpClient client, EvaluationScenario.School school, Guid yearId)
    {
        using var response = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get, $"{BasePath}?academicYearId={yearId}");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<PlacementOverviewDto>())!;
    }

    private static Task<HttpResponseMessage> PlaceAsync(HttpClient client, EvaluationScenario.School school, Guid yearId, params (Guid StudentId, Guid SectionId)[] items) =>
        EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post, BasePath,
            new PlaceStudentsRequest(yearId, items.Select(x => new PlacementItemRequest(x.StudentId, x.SectionId)).ToList()));

    private sealed record NextYear(AcademicYearDto Year, GradeLevelDto Grade, SchoolSectionDto SmallSection, SchoolSectionDto LargeSection, SchoolSectionDto OtherGradeSection);
}

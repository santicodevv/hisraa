using Hisraa.Modules.Modules.Authorization.Contracts;
using System.Net;
using System.Net.Http.Json;
using Hisraa.Api.Contracts;
using Hisraa.IntegrationTests.Evaluation;
using Hisraa.IntegrationTests.Infrastructure;
using Hisraa.Modules.Modules.Academic.Contracts;
using Hisraa.Modules.Modules.Enrollments.Contracts;

namespace Hisraa.IntegrationTests.Api;

[Collection(PostgresDatabaseCollection.Name)]
public sealed class PrepareNextYearIntegrationTests(PostgresIntegrationDatabaseFixture fixture)
{
    [Fact]
    public async Task PrepareNextYear_CopiesEmptyCourses_WithoutStudentsTutorOrSubjects_AndIsIdempotent()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var other = await scenario.CreateSchoolAsync(client);

        // Año actual con dos cursos, tutor, materia con docente y un estudiante inscrito.
        var sections = await GetAsync<List<SchoolSectionDto>>(client, school.Director, $"/api/tenant/academic/sections?academicYearId={school.YearId}");
        var source = sections.Single();
        await EvaluationScenario.PostAsync<SchoolSectionDto>(client, school.Director, "/api/tenant/academic/sections",
            new CreateSchoolSectionRequest(school.YearId, source.GradeLevelId, "B", "Afternoon", 30));
        var assignment = await scenario.AssignTeacherAsync(client, school);
        using (var tutor = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Put,
                   $"/api/tenant/academic/sections/{school.SectionId}/tutor", new AssignSectionTutorRequest(assignment.TeacherMembershipId)))
            Assert.True(tutor.IsSuccessStatusCode, await tutor.Content.ReadAsStringAsync());

        var first = await PrepareAsync(client, school.Director, school.YearId);
        Assert.True(first.YearCreated);
        Assert.Equal("2027-2028", first.NextYearCode);
        Assert.Equal(2, first.SectionsCreated);
        Assert.Equal(0, first.SectionsSkipped);

        var options = await GetAsync<SchoolYearOptionsDto>(client, school.Director, "/api/tenant/academic/years/options");
        var next = options.Years.Single(y => y.Id == first.NextYearId);
        Assert.True(next.IsClosed);
        Assert.Equal(new DateOnly(2027, 8, 24), next.StartDate);
        Assert.Equal(school.YearId, options.CurrentYearId);
        Assert.Equal(first.NextYearId, options.NextYearId);

        var copied = await GetAsync<List<SchoolSectionDto>>(client, school.Director, $"/api/tenant/academic/sections?academicYearId={first.NextYearId}");
        Assert.Equal(["A:Morning:28", "B:Afternoon:30"], copied.OrderBy(s => s.Code).Select(s => $"{s.Code}:{s.Shift}:{s.Capacity}"));
        Assert.All(copied, s => Assert.Equal(0, s.AssignedSubjectsCount));

        var assignments = await GetAsync<List<TeacherAssignmentDto>>(client, school.Director, $"/api/tenant/academic/teacher-assignments?academicYearId={first.NextYearId}");
        Assert.Empty(assignments);
        var courses = await GetAsync<CourseListDto>(client, school.Director, $"/api/tenant/courses?academicYearId={first.NextYearId}");
        Assert.Equal(2, courses.Courses.Count);
        Assert.All(courses.Courses, c =>
        {
            Assert.Equal(0, c.ActiveCount);
            Assert.Null(c.TutorName);
        });

        // Idempotente: repetir no duplica cursos ni crea otro año.
        var again = await PrepareAsync(client, school.Director, school.YearId);
        Assert.False(again.YearCreated);
        Assert.Equal(first.NextYearId, again.NextYearId);
        Assert.Equal(0, again.SectionsCreated);
        Assert.Equal(2, again.SectionsSkipped);

        // Aislamiento: otro colegio no puede preparar desde un año ajeno y su estructura no cambia.
        using (var foreign = await EvaluationScenario.SendAsync(client, other.Director, HttpMethod.Post,
                   $"/api/tenant/academic/years/{school.YearId}/prepare-next", new PrepareNextYearRequest(null, null, null, null)))
            await EvaluationScenario.AssertProblemAsync(foreign, HttpStatusCode.NotFound, "AcademicYear.NotFound");
        var otherOptions = await GetAsync<SchoolYearOptionsDto>(client, other.Director, "/api/tenant/academic/years/options");
        Assert.Equal([other.YearId], otherOptions.Years.Select(y => y.Id));
    }

    [Fact]
    public async Task PrepareNextYear_UsesGivenData_RejectsBadInput_AndRequiresAcademicManage()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);

        using (var invalid = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post,
                   $"/api/tenant/academic/years/{school.YearId}/prepare-next",
                   new PrepareNextYearRequest("2027-2028", "Año 2027", new DateOnly(2028, 6, 1), new DateOnly(2027, 8, 1))))
            Assert.Equal(HttpStatusCode.BadRequest, invalid.StatusCode);

        var custom = await PrepareAsync(client, school.Director, school.YearId,
            new PrepareNextYearRequest("2027-2028", "Año Escolar 2027-2028", new DateOnly(2027, 8, 16), new DateOnly(2028, 6, 20)));
        Assert.True(custom.YearCreated);
        var options = await GetAsync<SchoolYearOptionsDto>(client, school.Director, "/api/tenant/academic/years/options");
        Assert.Equal(new DateOnly(2027, 8, 16), options.Years.Single(y => y.Id == custom.NextYearId).StartDate);

        var teacher = new EvaluationScenario.Actor($"teacher-{Guid.NewGuid():N}", $"teacher-{Guid.NewGuid():N}@example.test", school.Director.Host);
        await scenario.AssignTeacherAsync(client, school, teacher);
        var membership = await TeacherOnlyAsync(scenario, client, school, teacher);
        Assert.NotEqual(Guid.Empty, membership);
        using var denied = await EvaluationScenario.SendAsync(client, teacher, HttpMethod.Post,
            $"/api/tenant/academic/years/{school.YearId}/prepare-next", new PrepareNextYearRequest(null, null, null, null));
        Assert.Equal(HttpStatusCode.Forbidden, denied.StatusCode);
    }

    private static async Task<Guid> TeacherOnlyAsync(EvaluationScenario scenario, HttpClient client, EvaluationScenario.School school, EvaluationScenario.Actor teacher)
    {
        using var response = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get, "/api/tenant/members");
        var members = (await response.Content.ReadFromJsonAsync<List<MemberDto>>())!;
        var membershipId = members.Single(m => m.Email == teacher.Email).MembershipId;
        await TeacherAssignmentTestData.KeepOnlyTeacherRoleAsync(scenario.Services, school.TenantId, membershipId);
        return membershipId;
    }

    private static async Task<PrepareNextYearResultDto> PrepareAsync(HttpClient client, EvaluationScenario.Actor actor, Guid yearId,
        PrepareNextYearRequest? request = null)
    {
        using var response = await EvaluationScenario.SendAsync(client, actor, HttpMethod.Post,
            $"/api/tenant/academic/years/{yearId}/prepare-next", request ?? new PrepareNextYearRequest(null, null, null, null));
        Assert.True(response.StatusCode == HttpStatusCode.OK, await response.Content.ReadAsStringAsync());
        return (await response.Content.ReadFromJsonAsync<PrepareNextYearResultDto>())!;
    }

    private static async Task<T> GetAsync<T>(HttpClient client, EvaluationScenario.Actor actor, string path)
    {
        using var response = await EvaluationScenario.SendAsync(client, actor, HttpMethod.Get, path);
        Assert.True(response.StatusCode == HttpStatusCode.OK, $"{path}: {await response.Content.ReadAsStringAsync()}");
        return (await response.Content.ReadFromJsonAsync<T>())!;
    }
}

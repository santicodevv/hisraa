using System.Net;
using System.Net.Http.Json;
using Hisraa.Api.Contracts;
using Hisraa.IntegrationTests.Evaluation;
using Hisraa.IntegrationTests.Infrastructure;
using Hisraa.Modules.Modules.Academic.Contracts;
using Hisraa.Modules.Modules.Authorization.Contracts;
using Hisraa.Modules.Modules.Enrollments.Contracts;

namespace Hisraa.IntegrationTests.Api;

[Collection(PostgresDatabaseCollection.Name)]
public sealed class CoursesIntegrationTests(PostgresIntegrationDatabaseFixture fixture)
{
    private const string BasePath = "/api/tenant/courses";

    [Fact]
    public async Task Staff_SeesAllCourses_WithRosterSubjectsAndPermissions()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var otherSection = await CreateSectionAsync(client, school, "B");
        await scenario.AssignTeacherAsync(client, school);

        var list = await GetAsync<CourseListDto>(client, school.Director, BasePath);
        Assert.True(list.CanSeeAllCourses);
        Assert.True(list.CanManageStudents);
        Assert.Equal(school.YearId, list.AcademicYearId);
        Assert.Equal(["5.º de Secundaria A", "5.º de Secundaria B"], list.Courses.Select(c => c.Label));
        var courseA = list.Courses.Single(c => c.SectionId == school.SectionId);
        Assert.Equal(1, courseA.ActiveCount);
        Assert.Equal(28, courseA.Capacity);

        var detail = await GetAsync<CourseDetailDto>(client, school.Director, $"{BasePath}/{school.SectionId}");
        Assert.Equal("Valeria Peralta", Assert.Single(detail.Students).StudentFullName);
        Assert.Equal("Matemáticas", Assert.Single(detail.Subjects).SubjectName);
        Assert.Equal(otherSection.Id, Assert.Single(detail.TransferTargets).SectionId);
        Assert.True(detail.CanManageStudents);
    }

    [Fact]
    public async Task Teacher_SeesOnlyOwnCourses_AndOtherCoursesAreNotFound()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var otherSection = await CreateSectionAsync(client, school, "B");
        var slug = school.Director.Subject["director-".Length..];
        var teacher = new EvaluationScenario.Actor($"teacher-{slug}", $"teacher@{slug}.edu.do", $"{slug}.localhost:3000");
        await scenario.AssignTeacherAsync(client, school, teacher);
        await DemoteToTeacherAsync(scenario, client, school, teacher);

        var list = await GetAsync<CourseListDto>(client, teacher, BasePath);
        Assert.False(list.CanSeeAllCourses);
        Assert.False(list.CanManageStudents);
        var own = Assert.Single(list.Courses);
        Assert.Equal(school.SectionId, own.SectionId);
        Assert.Equal(1, own.MySubjectCount);

        var detail = await GetAsync<CourseDetailDto>(client, teacher, $"{BasePath}/{school.SectionId}");
        Assert.True(Assert.Single(detail.Subjects).IsMine);
        var rosterRow = Assert.Single(detail.Students);
        Assert.Null(rosterRow.AdmissionType);
        Assert.Null(rosterRow.IsRepeatingGrade);
        Assert.Empty(detail.Candidates);
        Assert.Empty(detail.TransferTargets);

        using var foreign = await EvaluationScenario.SendAsync(client, teacher, HttpMethod.Get, $"{BasePath}/{otherSection.Id}");
        await EvaluationScenario.AssertProblemAsync(foreign, HttpStatusCode.NotFound, "Course.NotFound");
    }

    [Fact]
    public async Task Courses_AreIsolatedBetweenSchools()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var first = await scenario.CreateSchoolAsync(client);
        var second = await scenario.CreateSchoolAsync(client);

        var list = await GetAsync<CourseListDto>(client, second.Director, BasePath);
        Assert.DoesNotContain(list.Courses, c => c.SectionId == first.SectionId);
        using (var foreignCourse = await EvaluationScenario.SendAsync(client, second.Director, HttpMethod.Get, $"{BasePath}/{first.SectionId}"))
            await EvaluationScenario.AssertProblemAsync(foreignCourse, HttpStatusCode.NotFound, "Course.NotFound");
        using (var foreignYear = await EvaluationScenario.SendAsync(client, second.Director, HttpMethod.Get, $"{BasePath}?academicYearId={first.YearId}"))
            await EvaluationScenario.AssertProblemAsync(foreignYear, HttpStatusCode.BadRequest, "Course.InvalidYear");
    }

    private static async Task<SchoolSectionDto> CreateSectionAsync(HttpClient client, EvaluationScenario.School school, string code)
    {
        var sections = await GetAsync<List<SchoolSectionDto>>(client, school.Director, "/api/tenant/academic/sections");
        var gradeId = sections.Single(s => s.Id == school.SectionId).GradeLevelId;
        return await EvaluationScenario.PostAsync<SchoolSectionDto>(client, school.Director, "/api/tenant/academic/sections",
            new CreateSchoolSectionRequest(school.YearId, gradeId, code, "Morning", 30));
    }

    private static async Task DemoteToTeacherAsync(EvaluationScenario scenario, HttpClient client, EvaluationScenario.School school, EvaluationScenario.Actor teacher)
    {
        using var response = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get, "/api/tenant/members");
        var members = (await response.Content.ReadFromJsonAsync<List<MemberDto>>())!;
        var membershipId = members.Single(m => m.Email == teacher.Email).MembershipId;
        await TeacherAssignmentTestData.KeepOnlyTeacherRoleAsync(scenario.Services, school.TenantId, membershipId);
    }

    private static async Task<T> GetAsync<T>(HttpClient client, EvaluationScenario.Actor actor, string path)
    {
        using var response = await EvaluationScenario.SendAsync(client, actor, HttpMethod.Get, path);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<T>())!;
    }
}

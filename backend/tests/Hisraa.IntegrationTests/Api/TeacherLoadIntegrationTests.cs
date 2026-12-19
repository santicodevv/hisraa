using System.Net;
using System.Net.Http.Json;
using Hisraa.Api.Contracts;
using Hisraa.IntegrationTests.Evaluation;
using Hisraa.IntegrationTests.Infrastructure;
using Hisraa.Modules.Modules.Academic.Contracts;
using Hisraa.Modules.Modules.Authorization.Contracts;

namespace Hisraa.IntegrationTests.Api;

[Collection(PostgresDatabaseCollection.Name)]
public sealed class TeacherLoadIntegrationTests(PostgresIntegrationDatabaseFixture fixture)
{
    [Fact]
    public async Task GradePlan_DrivesTheTeacherLoadBoard_WithCoverageFiltersAndOffPlanSubjects()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var gradeId = await GradeOfAsync(client, school);
        var language = await EvaluationScenario.PostAsync<SubjectDto>(client, school.Director, "/api/tenant/academic/subjects",
            new CreateSubjectRequest("LEN-S5", "Lengua Española"));

        // Sin plan: el curso aparece sin materias y el grado cuenta como pendiente de plan.
        var empty = await BoardAsync(client, school);
        var course = Assert.Single(empty.Items);
        Assert.Equal(0, course.PlannedCount);
        Assert.Empty(course.Slots);
        Assert.Equal(1, empty.GradesWithoutPlan);
        Assert.Equal(1, course.StudentsCount);

        var plan = await UpdatePlanAsync(client, school.Director, gradeId, [school.SubjectId, language.Id, language.Id]);
        Assert.Equal(2, plan.SubjectIds.Count);
        var plans = await GetAsync<List<GradePlanDto>>(client, school.Director, "/api/tenant/academic/grade-plans");
        Assert.Equal(new[] { language.Id, school.SubjectId }.Order(), plans.Single(p => p.GradeLevelId == gradeId).SubjectIds.Order());

        var planned = await BoardAsync(client, school);
        course = Assert.Single(planned.Items);
        Assert.Equal((2, 0), (course.PlannedCount, course.CoveredCount));
        Assert.Equal(2, planned.MissingAssignments);
        Assert.Equal(0, planned.GradesWithoutPlan);
        Assert.All(course.Slots, slot => Assert.True(slot.InPlan && slot.AssignmentId is null));

        // Al asignar docente la materia queda cubierta; una materia fuera del plan se muestra aparte.
        var assignment = await scenario.AssignTeacherAsync(client, school);
        var art = await EvaluationScenario.PostAsync<SubjectDto>(client, school.Director, "/api/tenant/academic/subjects",
            new CreateSubjectRequest("ART-S5", "Artística"));
        await scenario.AssignTeacherAsync(client, school, subjectId: art.Id);

        var board = await BoardAsync(client, school);
        course = Assert.Single(board.Items);
        Assert.Equal((2, 1), (course.PlannedCount, course.CoveredCount));
        Assert.Equal(1, board.MissingAssignments);
        var math = course.Slots.Single(slot => slot.SubjectId == school.SubjectId);
        Assert.Equal(assignment.Id, math.AssignmentId);
        Assert.Equal(assignment.TeacherDisplayName, math.TeacherDisplayName);
        Assert.False(course.Slots.Single(slot => slot.SubjectId == art.Id).InPlan);
        Assert.Equal(art.Id, course.Slots[^1].SubjectId);

        Assert.Equal(1, (await BoardAsync(client, school, "&status=incomplete")).Total);
        Assert.Equal(0, (await BoardAsync(client, school, "&status=complete")).Total);
        Assert.Equal(1, (await BoardAsync(client, school, "&search=Lengua")).Total);
        Assert.Equal(0, (await BoardAsync(client, school, "&search=zzz-sin-resultados")).Total);

        await scenario.AssignTeacherAsync(client, school, subjectId: language.Id);
        var complete = await BoardAsync(client, school, "&status=complete");
        Assert.Equal((1, 1, 0), (complete.Total, complete.CompleteSections, complete.MissingAssignments));

        foreach (var bad in new[] { "&status=otra", "&pageSize=51", "&page=0" })
        {
            using var invalid = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get,
                $"/api/tenant/academic/teacher-load?academicYearId={school.YearId}{bad}");
            Assert.Equal(HttpStatusCode.BadRequest, invalid.StatusCode);
        }

        // Borrar una materia que solo está en el plan la quita del plan.
        var music = await EvaluationScenario.PostAsync<SubjectDto>(client, school.Director, "/api/tenant/academic/subjects",
            new CreateSubjectRequest("MUS-S5", "Música"));
        await UpdatePlanAsync(client, school.Director, gradeId, [school.SubjectId, language.Id, music.Id]);
        using (var deleted = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Delete, $"/api/tenant/academic/subjects/{music.Id}"))
            Assert.True(deleted.IsSuccessStatusCode, await deleted.Content.ReadAsStringAsync());
        plans = await GetAsync<List<GradePlanDto>>(client, school.Director, "/api/tenant/academic/grade-plans");
        Assert.DoesNotContain(music.Id, plans.Single(p => p.GradeLevelId == gradeId).SubjectIds);
    }

    [Fact]
    public async Task GradePlan_IsIsolatedPerSchool_AndOnlyAcademicManagersChangeIt()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var other = await scenario.CreateSchoolAsync(client);
        var gradeId = await GradeOfAsync(client, school);
        var otherGradeId = await GradeOfAsync(client, other);

        await UpdatePlanAsync(client, school.Director, gradeId, [school.SubjectId]);
        await UpdatePlanAsync(client, other.Director, otherGradeId, [other.SubjectId]);
        await scenario.AssertIsolationAsync("grade_level_subjects", school, other);

        using (var foreignGrade = await EvaluationScenario.SendAsync(client, other.Director, HttpMethod.Put,
                   $"/api/tenant/academic/grade-levels/{gradeId}/subjects", new UpdateGradePlanRequest([other.SubjectId])))
            await EvaluationScenario.AssertProblemAsync(foreignGrade, HttpStatusCode.NotFound, "GradeLevel.NotFound");
        using (var foreignSubject = await EvaluationScenario.SendAsync(client, other.Director, HttpMethod.Put,
                   $"/api/tenant/academic/grade-levels/{otherGradeId}/subjects", new UpdateGradePlanRequest([school.SubjectId])))
            await EvaluationScenario.AssertProblemAsync(foreignSubject, HttpStatusCode.BadRequest, "GradePlan.UnknownSubject");
        using (var foreignYear = await EvaluationScenario.SendAsync(client, other.Director, HttpMethod.Get,
                   $"/api/tenant/academic/teacher-load?academicYearId={school.YearId}"))
            await EvaluationScenario.AssertProblemAsync(foreignYear, HttpStatusCode.NotFound, "AcademicYear.NotFound");
        using (var missingList = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Put,
                   $"/api/tenant/academic/grade-levels/{gradeId}/subjects", new UpdateGradePlanRequest(null)))
            Assert.Equal(HttpStatusCode.BadRequest, missingList.StatusCode);

        var otherPlans = await GetAsync<List<GradePlanDto>>(client, other.Director, "/api/tenant/academic/grade-plans");
        Assert.Equal([other.SubjectId], Assert.Single(otherPlans).SubjectIds);
        var otherBoard = await BoardAsync(client, other);
        Assert.Equal(other.SectionId, Assert.Single(otherBoard.Items).SectionId);

        // Un docente puede ver el tablero pero no cambiar el plan.
        var teacher = new EvaluationScenario.Actor($"teacher-{Guid.NewGuid():N}", $"teacher-{Guid.NewGuid():N}@example.test", school.Director.Host);
        await scenario.AssignTeacherAsync(client, school, teacher);
        using (var members = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get, "/api/tenant/members"))
        {
            var membershipId = (await members.Content.ReadFromJsonAsync<List<MemberDto>>())!.Single(m => m.Email == teacher.Email).MembershipId;
            await TeacherAssignmentTestData.KeepOnlyTeacherRoleAsync(scenario.Services, school.TenantId, membershipId);
        }

        using var denied = await EvaluationScenario.SendAsync(client, teacher, HttpMethod.Put,
            $"/api/tenant/academic/grade-levels/{gradeId}/subjects", new UpdateGradePlanRequest([]));
        Assert.Equal(HttpStatusCode.Forbidden, denied.StatusCode);
        var plans = await GetAsync<List<GradePlanDto>>(client, school.Director, "/api/tenant/academic/grade-plans");
        Assert.Equal([school.SubjectId], Assert.Single(plans).SubjectIds);
    }

    private static async Task<Guid> GradeOfAsync(HttpClient client, EvaluationScenario.School school)
    {
        var sections = await GetAsync<List<SchoolSectionDto>>(client, school.Director,
            $"/api/tenant/academic/sections?academicYearId={school.YearId}");
        return sections.Single(s => s.Id == school.SectionId).GradeLevelId;
    }

    private static async Task<GradePlanDto> UpdatePlanAsync(HttpClient client, EvaluationScenario.Actor actor, Guid gradeId, Guid[] subjectIds)
    {
        using var response = await EvaluationScenario.SendAsync(client, actor, HttpMethod.Put,
            $"/api/tenant/academic/grade-levels/{gradeId}/subjects", new UpdateGradePlanRequest(subjectIds));
        Assert.True(response.StatusCode == HttpStatusCode.OK, await response.Content.ReadAsStringAsync());
        return (await response.Content.ReadFromJsonAsync<GradePlanDto>())!;
    }

    private static Task<TeacherLoadBoardDto> BoardAsync(HttpClient client, EvaluationScenario.School school, string extra = "") =>
        GetAsync<TeacherLoadBoardDto>(client, school.Director, $"/api/tenant/academic/teacher-load?academicYearId={school.YearId}{extra}");

    private static async Task<T> GetAsync<T>(HttpClient client, EvaluationScenario.Actor actor, string path)
    {
        using var response = await EvaluationScenario.SendAsync(client, actor, HttpMethod.Get, path);
        Assert.True(response.StatusCode == HttpStatusCode.OK, $"{path}: {await response.Content.ReadAsStringAsync()}");
        return (await response.Content.ReadFromJsonAsync<T>())!;
    }
}

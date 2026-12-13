using System.Net;
using System.Net.Http.Json;
using Hisraa.IntegrationTests.Evaluation;
using Hisraa.IntegrationTests.Infrastructure;
using Hisraa.Modules.Modules.Academic.Contracts;
using Hisraa.Modules.Modules.Authorization.Contracts;
using Hisraa.Modules.Modules.Students.Contracts;

namespace Hisraa.IntegrationTests.Api;

/// <summary>
/// Visibilidad por pestaña: el rol Docente no puede abrir Estudiantes, Responsables ni las pestañas
/// de organización académica, pero conserva los datos para asistencia y calificaciones.
/// </summary>
[Collection(PostgresDatabaseCollection.Name)]
public sealed class TabVisibilityPermissionsIntegrationTests(PostgresIntegrationDatabaseFixture fixture)
{
    [Fact]
    public async Task Teacher_CannotOpenStudentOrAcademicTabs_ButKeepsDataForTheirWork()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var first = await scenario.CreateSchoolAsync(client);
        var second = await scenario.CreateSchoolAsync(client);

        var slug = first.Director.Host.Split('.')[0];
        var teacher = new EvaluationScenario.Actor($"teacher-{slug}", $"docente@{slug}.edu.do", first.Director.Host);
        await scenario.AssignTeacherAsync(client, first, teacher);
        using (var members = await EvaluationScenario.SendAsync(client, first.Director, HttpMethod.Get, "/api/tenant/members"))
        {
            var list = (await members.Content.ReadFromJsonAsync<List<MemberDto>>())!;
            var membershipId = list.Single(m => m.Email == teacher.Email).MembershipId;
            await TeacherAssignmentTestData.KeepOnlyTeacherRoleAsync(scenario.Services, first.TenantId, membershipId);
        }

        string[] blocked =
        [
            "/api/tenant/students",
            "/api/tenant/students/overview",
            "/api/tenant/students/guardians",
            "/api/tenant/academic/years",
            $"/api/tenant/academic/years/{first.YearId}/periods",
            "/api/tenant/academic/grade-levels",
            "/api/tenant/academic/sections",
            "/api/tenant/academic/subjects",
            "/api/tenant/academic/teacher-assignments",
        ];
        foreach (var path in blocked)
        {
            using var response = await EvaluationScenario.SendAsync(client, teacher, HttpMethod.Get, path);
            Assert.True(response.StatusCode == HttpStatusCode.Forbidden, $"{path} respondió {(int)response.StatusCode}");
        }

        // Datos para los selectores de asistencia y calificaciones, sin la carga docente.
        using (var overview = await EvaluationScenario.SendAsync(client, teacher, HttpMethod.Get, "/api/tenant/academic/overview"))
        {
            Assert.Equal(HttpStatusCode.OK, overview.StatusCode);
            var data = (await overview.Content.ReadFromJsonAsync<AcademicStructureOverviewDto>())!;
            Assert.Contains(data.AcademicYears, y => y.Id == first.YearId);
            Assert.Contains(data.Sections, s => s.Id == first.SectionId);
            Assert.Empty(data.TeacherAssignments);
        }
        using (var attendance = await EvaluationScenario.SendAsync(client, teacher, HttpMethod.Get, "/api/tenant/attendance"))
            Assert.Equal(HttpStatusCode.OK, attendance.StatusCode);
        using (var grading = await EvaluationScenario.SendAsync(client, teacher, HttpMethod.Get, "/api/tenant/grading"))
            Assert.Equal(HttpStatusCode.OK, grading.StatusCode);

        // La dirección conserva todas las pestañas.
        foreach (var path in blocked)
        {
            using var response = await EvaluationScenario.SendAsync(client, first.Director, HttpMethod.Get, path);
            Assert.True(response.StatusCode == HttpStatusCode.OK, $"{path} respondió {(int)response.StatusCode} a la dirección");
        }
        using (var overview = await EvaluationScenario.SendAsync(client, first.Director, HttpMethod.Get, "/api/tenant/academic/overview"))
        {
            var data = (await overview.Content.ReadFromJsonAsync<AcademicStructureOverviewDto>())!;
            Assert.NotEmpty(data.TeacherAssignments);
        }
        using (var directory = await EvaluationScenario.SendAsync(client, first.Director, HttpMethod.Get, "/api/tenant/students/overview"))
        {
            var data = (await directory.Content.ReadFromJsonAsync<StudentDirectoryOverviewDto>())!;
            Assert.NotEmpty(data.Students);
        }

        // Aislamiento: el docente del colegio A no entra al colegio B.
        using (var foreign = await EvaluationScenario.SendAsync(client, teacher with { Host = second.Director.Host }, HttpMethod.Get, "/api/tenant/academic/overview"))
            Assert.Equal(HttpStatusCode.Forbidden, foreign.StatusCode);
    }
}

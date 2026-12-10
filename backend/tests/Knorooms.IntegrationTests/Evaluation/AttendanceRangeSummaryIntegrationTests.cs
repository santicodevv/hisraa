using System.Globalization;
using System.Net;
using System.Net.Http.Json;
using Knorooms.Api.Contracts;
using Knorooms.IntegrationTests.Infrastructure;
using Knorooms.Modules.Modules.Academic.Contracts;
using Knorooms.Modules.Modules.Attendance.Contracts;
using Knorooms.Modules.Modules.Enrollments.Contracts;
using Knorooms.Modules.Modules.Students.Contracts;

namespace Knorooms.IntegrationTests.Evaluation;

[Collection(PostgresDatabaseCollection.Name)]
public sealed class AttendanceRangeSummaryIntegrationTests(PostgresIntegrationDatabaseFixture fixture)
{
    [Fact]
    public async Task Summary_UsesInclusiveRangeAndOwnCourse_PreservesWithdrawnHistory_AndDoesNotInventAbsences()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var assignment = await scenario.AssignTeacherAsync(client, school);
        foreach (var (date, status) in new[]
        {
            (new DateOnly(2026, 9, 14), "Present"),
            (new DateOnly(2026, 9, 15), "Absent"),
            (new DateOnly(2026, 9, 16), "Late"),
            (new DateOnly(2026, 9, 17), "Excused"),
            (new DateOnly(2026, 9, 18), "Absent")
        })
        {
            await EvaluationScenario.PostAsync<AttendanceBatchRecordResultDto>(client, school.Director,
                "/api/tenant/attendance/batch", new RecordSectionAttendanceBatchRequest(school.SectionId, date,
                    [new(school.EnrollmentId, status, status == "Excused" ? "Motivo privado" : null)], assignment.Id), HttpStatusCode.OK);
        }
        var subject = await EvaluationScenario.PostAsync<SubjectDto>(client, school.Director,
            "/api/tenant/academic/subjects", new CreateSubjectRequest("HIS", "Historia"));
        var otherCourse = await scenario.AssignTeacherAsync(client, school, subjectId: subject.Id);
        await EvaluationScenario.PostAsync<AttendanceBatchRecordResultDto>(client, school.Director,
            "/api/tenant/attendance/batch", new RecordSectionAttendanceBatchRequest(school.SectionId, EvaluationScenario.ClassDate,
                [new(school.EnrollmentId, "Absent", null)], otherCourse.Id), HttpStatusCode.OK);
        var student = await EvaluationScenario.PostAsync<StudentDto>(client, school.Director,
            "/api/tenant/students", new CreateStudentRequest("EST-NEW", "Alumno", "Sin registros", new DateOnly(2010, 4, 18)));
        var pending = await EvaluationScenario.PostAsync<StudentEnrollmentDto>(client, school.Director,
            "/api/tenant/enrollments", new EnrollStudentRequest(student.Id, school.SectionId));
        using (var withdrawn = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post,
            $"/api/tenant/enrollments/{school.EnrollmentId}/withdraw"))
            Assert.Equal(HttpStatusCode.NoContent, withdrawn.StatusCode);

        using var response = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get,
            $"/api/tenant/attendance/summary?teacherAssignmentId={assignment.Id}&startDate=2026-09-14&endDate=2026-09-17");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var summary = (await response.Content.ReadFromJsonAsync<CourseAttendanceSummaryDto>())!;
        Assert.Equal(assignment.Id, summary.TeacherAssignmentId);
        Assert.Equal(new AttendanceRangeMetricsDto(2, 4, 4, 1, 1, 1, 1, 75m), summary.Metrics);
        var historical = Assert.Single(summary.Students, x => x.EnrollmentId == school.EnrollmentId);
        Assert.Equal(4, historical.RecordedCount);
        Assert.Equal(75m, historical.AttendancePercentage);
        var withoutRecords = Assert.Single(summary.Students, x => x.EnrollmentId == pending.Id);
        Assert.Equal(0, withoutRecords.RecordedCount);
        Assert.Equal(0, withoutRecords.AbsentCount);
        Assert.DoesNotContain("Motivo privado", await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Summary_RejectsInvalidDatesAndForeignCourses_AndAllowsEmptyResults()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var first = await scenario.CreateSchoolAsync(client);
        var second = await scenario.CreateSchoolAsync(client);
        var own = await scenario.AssignTeacherAsync(client, first);
        var foreign = await scenario.AssignTeacherAsync(client, second);
        var subject = await EvaluationScenario.PostAsync<SubjectDto>(client, first.Director,
            "/api/tenant/academic/subjects", new CreateSubjectRequest("OTRO", "Otra materia"));
        var colleague = new EvaluationScenario.Actor($"teacher-{Guid.NewGuid():N}", $"teacher-{Guid.NewGuid():N}@example.test", first.Director.Host);
        var colleagueCourse = await scenario.AssignTeacherAsync(client, first, colleague, subject.Id);
        foreach (var id in new[] { foreign.Id, colleagueCourse.Id })
        {
            using var denied = await EvaluationScenario.SendAsync(client, first.Director, HttpMethod.Get,
                $"/api/tenant/attendance/summary?teacherAssignmentId={id}&startDate=2026-09-14&endDate=2026-09-17");
            await EvaluationScenario.AssertProblemAsync(denied, HttpStatusCode.NotFound, "Attendance.CourseNotFound");
        }
        foreach (var (start, end, error) in new[]
        {
            ("2026-09-17", "2026-09-14", "Attendance.InvalidDateRange"),
            ("2026-08-23", "2026-09-17", "Attendance.DateOutsideAcademicYear"),
            ("2026-09-14", DateOnly.FromDateTime(DateTimeOffset.UtcNow.ToOffset(TimeSpan.FromHours(-4)).DateTime).AddDays(1).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture), "Attendance.InvalidDateRange")
        })
        {
            using var invalid = await EvaluationScenario.SendAsync(client, first.Director, HttpMethod.Get,
                $"/api/tenant/attendance/summary?teacherAssignmentId={own.Id}&startDate={start}&endDate={end}");
            await EvaluationScenario.AssertProblemAsync(invalid, HttpStatusCode.BadRequest, error);
        }
        using var empty = await EvaluationScenario.SendAsync(client, first.Director, HttpMethod.Get,
            $"/api/tenant/attendance/summary?teacherAssignmentId={own.Id}&startDate=2026-09-14&endDate=2026-09-17");
        Assert.Equal(HttpStatusCode.OK, empty.StatusCode);
        var summary = (await empty.Content.ReadFromJsonAsync<CourseAttendanceSummaryDto>())!;
        Assert.Equal(0, summary.Metrics.RecordedCount);
        Assert.Equal(0, summary.Metrics.AbsentCount);
        Assert.Equal(0m, summary.Metrics.AttendancePercentage);
        Assert.Single(summary.Students);
    }
}

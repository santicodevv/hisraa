using System.Net;
using System.Net.Http.Json;
using Knorooms.Api.Contracts;
using Knorooms.IntegrationTests.Infrastructure;
using Knorooms.Modules.Modules.Academic.Contracts;
using Knorooms.Modules.Modules.Attendance.Contracts;
using Knorooms.Modules.Modules.Enrollments.Contracts;
using Knorooms.Modules.Modules.Identity.Contracts;
using Knorooms.Modules.Modules.Students.Contracts;
using Npgsql;

namespace Knorooms.IntegrationTests.Evaluation;

[Collection(PostgresDatabaseCollection.Name)]
public sealed class AttendanceIntegrationTests(PostgresIntegrationDatabaseFixture fixture)
{
    [Fact]
    public async Task AttendanceBatch_CreatesRecordsAndRetriesIdempotently_RejectsDuplicateEnrollments_AndEnforcesRls()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var first = await scenario.CreateSchoolAsync(client);
        var second = await scenario.CreateSchoolAsync(client);
        const string path = "/api/tenant/attendance/batch";

        foreach (var school in new[] { first, second })
        {
            var assignment = await scenario.AssignTeacherAsync(client, school);
            var entry = new AttendanceEntryItemRequest(school.EnrollmentId, "Present", null);
            var batch = new RecordSectionAttendanceBatchRequest(school.SectionId, EvaluationScenario.ClassDate, [entry], assignment.Id);
            var created = await EvaluationScenario.PostAsync<AttendanceBatchRecordResultDto>(client, school.Director, path, batch, HttpStatusCode.OK);
            Assert.Equal(1, created.CreatedCount);
            Assert.Equal(0, created.UpdatedCount);

            var updated = await EvaluationScenario.PostAsync<AttendanceBatchRecordResultDto>(
                client, school.Director, path, batch, HttpStatusCode.OK);
            Assert.Equal(0, updated.CreatedCount);
            Assert.Equal(0, updated.UpdatedCount);

            using var invalid = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post, path,
                batch with { Entries = [entry, entry] });
            await EvaluationScenario.AssertProblemAsync(invalid, HttpStatusCode.BadRequest, "Attendance.DuplicateEnrollmentInBatch");
        }

        await AssertOwnerIsolationAsync(client, first, second);
    }

    [Fact]
    public async Task Attendance_SavedStudentsAreImmutable_PendingStudentsCanBeAdded_AndConflictingBatchesAreAtomic()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var assignment = await scenario.AssignTeacherAsync(client, school);
        var secondEnrollment = await AddEnrollmentAsync("EST-502", "Ana");
        var thirdEnrollment = await AddEnrollmentAsync("EST-503", "Luis");
        const string path = "/api/tenant/attendance/batch";
        var firstEntry = new AttendanceEntryItemRequest(school.EnrollmentId, "Excused", "Cita médica");
        var secondEntry = new AttendanceEntryItemRequest(secondEnrollment.Id, "Present", "Observación original");
        var batch = new RecordSectionAttendanceBatchRequest(school.SectionId, EvaluationScenario.ClassDate, [firstEntry], assignment.Id);
        await EvaluationScenario.PostAsync<AttendanceBatchRecordResultDto>(client, school.Director, path, batch, HttpStatusCode.OK);
        var original = (await OverviewAsync()).Roster.Single(x => x.EnrollmentId == school.EnrollmentId);
        Assert.NotNull(original.AttendanceRecordId);
        Assert.Null((await OverviewAsync()).Roster.Single(x => x.EnrollmentId == secondEnrollment.Id).AttendanceRecordId);

        var appended = await EvaluationScenario.PostAsync<AttendanceBatchRecordResultDto>(client, school.Director, path,
            batch with { Entries = [firstEntry, secondEntry] }, HttpStatusCode.OK);
        Assert.Equal(2, appended.ProcessedCount);
        Assert.Equal(1, appended.CreatedCount);
        Assert.Equal(0, appended.UpdatedCount);

        var retried = await EvaluationScenario.PostAsync<AttendanceBatchRecordResultDto>(client, school.Director, path,
            batch with { Entries = [firstEntry with { JustificationNote = "  Cita médica  " }, secondEntry] }, HttpStatusCode.OK);
        Assert.Equal(2, retried.ProcessedCount);
        Assert.Equal(0, retried.CreatedCount);
        Assert.Equal(0, retried.UpdatedCount);

        foreach (var changed in new[]
        {
            firstEntry with { Status = "Absent", JustificationNote = null },
            firstEntry with { JustificationNote = "Otro motivo" },
            secondEntry with { JustificationNote = "Observación cambiada" },
            secondEntry with { JustificationNote = null }
        })
        {
            using var rejected = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post, path,
                batch with { Entries = [changed] });
            await EvaluationScenario.AssertProblemAsync(rejected, HttpStatusCode.Conflict, "Attendance.RecordImmutable");
        }

        using var mixed = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post, path,
            batch with { Entries = [new(thirdEnrollment.Id, "Present", null), firstEntry with { JustificationNote = "Cambio prohibido" }] });
        await EvaluationScenario.AssertProblemAsync(mixed, HttpStatusCode.Conflict, "Attendance.RecordImmutable");
        var overview = await OverviewAsync();
        Assert.Equal(2, overview.Metrics.RecordedCount);
        Assert.Equal(original, overview.Roster.Single(x => x.EnrollmentId == school.EnrollmentId));
        Assert.Equal("Observación original", overview.Roster.Single(x => x.EnrollmentId == secondEnrollment.Id).JustificationNote);
        Assert.Null(overview.Roster.Single(x => x.EnrollmentId == thirdEnrollment.Id).AttendanceRecordId);

        async Task<StudentEnrollmentDto> AddEnrollmentAsync(string code, string name)
        {
            var student = await EvaluationScenario.PostAsync<StudentDto>(client, school.Director, "/api/tenant/students",
                new CreateStudentRequest(code, name, "Pérez", new DateOnly(2010, 4, 18)));
            return await EvaluationScenario.PostAsync<StudentEnrollmentDto>(client, school.Director, "/api/tenant/enrollments",
                new EnrollStudentRequest(student.Id, school.SectionId));
        }

        async Task<SectionAttendanceOverviewDto> OverviewAsync()
        {
            using var response = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get,
                $"/api/tenant/attendance?teacherAssignmentId={assignment.Id}&attendanceDate=2026-09-15");
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            return (await response.Content.ReadFromJsonAsync<SectionAttendanceOverviewDto>())!;
        }
    }

    [Fact]
    public async Task Attendance_IsPrivatePerTeacherAndSubject_AndRejectsForgedContexts()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var otherSchool = await scenario.CreateSchoolAsync(client);
        var math = await scenario.AssignTeacherAsync(client, school);
        var secondSubject = await EvaluationScenario.PostAsync<SubjectDto>(client, school.Director,
            "/api/tenant/academic/subjects", new CreateSubjectRequest("LEN", "Lengua española"));
        var otherTeacher = new EvaluationScenario.Actor($"teacher-{Guid.NewGuid():N}", $"teacher-{Guid.NewGuid():N}@example.test", school.Director.Host);
        var language = await scenario.AssignTeacherAsync(client, school, otherTeacher, secondSubject.Id);
        var thirdSubject = await EvaluationScenario.PostAsync<SubjectDto>(client, school.Director,
            "/api/tenant/academic/subjects", new CreateSubjectRequest("HIS", "Historia"));
        var history = await scenario.AssignTeacherAsync(client, school, subjectId: thirdSubject.Id);
        var foreignCourse = await scenario.AssignTeacherAsync(client, otherSchool);

        await SaveAsync(school.Director, math.Id, "Excused");
        await SaveAsync(otherTeacher, language.Id, "Absent");
        await SaveAsync(school.Director, history.Id, "Late");
        await SaveAsync(school.Director, math.Id, "Excused");

        foreach (var (actor, assignment, expected) in new[]
        {
            (school.Director, math.Id, "Excused"),
            (otherTeacher, language.Id, "Absent"),
            (school.Director, history.Id, "Late")
        })
        {
            using var response = await EvaluationScenario.SendAsync(client, actor, HttpMethod.Get,
                $"/api/tenant/attendance?teacherAssignmentId={assignment}&attendanceDate=2026-09-15");
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            var overview = (await response.Content.ReadFromJsonAsync<SectionAttendanceOverviewDto>())!;
            var row = Assert.Single(overview.Roster);
            Assert.Equal(expected, row.Status);
            if (expected == "Excused") Assert.Equal("Cita médica", row.JustificationNote);
            Assert.Equal(1, row.CumulativeSummary.TotalDaysRecorded);
        }

        await AssertTeacherSqlIsolationAsync();

        var concurrentBatch = Batch(math.Id, "Present") with { AttendanceDate = EvaluationScenario.ClassDate.AddDays(1) };
        var concurrent = await Task.WhenAll(
            EvaluationScenario.PostAsync<AttendanceBatchRecordResultDto>(client, school.Director,
                "/api/tenant/attendance/batch", concurrentBatch, HttpStatusCode.OK),
            EvaluationScenario.PostAsync<AttendanceBatchRecordResultDto>(client, school.Director,
                "/api/tenant/attendance/batch", concurrentBatch, HttpStatusCode.OK));
        Assert.Equal(1, concurrent.Sum(r => r.CreatedCount));
        Assert.Equal(0, concurrent.Sum(r => r.UpdatedCount));

        using (var coursesResponse = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get,
            "/api/tenant/attendance/courses?attendanceDate=2026-09-15"))
        {
            Assert.Equal(HttpStatusCode.OK, coursesResponse.StatusCode);
            var courses = (await coursesResponse.Content.ReadFromJsonAsync<List<TeacherAttendanceCourseDto>>())!;
            Assert.Equal(2, courses.Count);
            Assert.DoesNotContain(courses, c => c.TeacherAssignmentId == language.Id || c.TeacherAssignmentId == foreignCourse.Id);
            Assert.All(courses, c => Assert.Equal(1, c.RecordedCount));
        }

        foreach (var assignment in new[] { language.Id, foreignCourse.Id })
        {
            using var read = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get,
                $"/api/tenant/attendance?teacherAssignmentId={assignment}&attendanceDate=2026-09-15");
            Assert.Equal(HttpStatusCode.NotFound, read.StatusCode);
            using var write = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post,
                "/api/tenant/attendance/batch", Batch(assignment, "Present"));
            Assert.Equal(HttpStatusCode.NotFound, write.StatusCode);
        }

        using (var unscoped = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get,
            $"/api/tenant/attendance?sectionId={school.SectionId}&attendanceDate=2026-09-15"))
        {
            Assert.Equal(HttpStatusCode.OK, unscoped.StatusCode);
            Assert.Empty((await unscoped.Content.ReadFromJsonAsync<SectionAttendanceOverviewDto>())!.Roster);
        }

        foreach (var invalid in new[]
        {
            Batch(math.Id, "Present") with { Entries = [new(otherSchool.EnrollmentId, "Present", null)] },
            Batch(math.Id, "Present") with { AttendanceDate = new DateOnly(2026, 1, 1) },
            Batch(math.Id, "999"),
            Batch(math.Id, "Excused"),
            Batch(math.Id, "Excused") with { Entries = [new(school.EnrollmentId, "Excused", "   ")] },
            Batch(math.Id, "Present") with { TeacherAssignmentId = Guid.Empty }
        })
        {
            using var invalidResponse = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post,
                "/api/tenant/attendance/batch", invalid);
            Assert.Equal(HttpStatusCode.BadRequest, invalidResponse.StatusCode);
        }

        using (var wrongSection = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post,
            "/api/tenant/attendance/batch", Batch(math.Id, "Present") with { SectionId = otherSchool.SectionId }))
        {
            Assert.Equal(HttpStatusCode.NotFound, wrongSection.StatusCode);
        }

        using (var nullEntry = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post,
            "/api/tenant/attendance/batch", new
            {
                school.SectionId,
                AttendanceDate = EvaluationScenario.ClassDate,
                TeacherAssignmentId = math.Id,
                Entries = new object?[] { null }
            }))
        {
            Assert.Equal(HttpStatusCode.BadRequest, nullEntry.StatusCode);
        }

        using (var closed = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post,
            $"/api/tenant/academic/years/{school.YearId}/close"))
        {
            Assert.Equal(HttpStatusCode.NoContent, closed.StatusCode);
        }
        using var blocked = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post,
            "/api/tenant/attendance/batch", Batch(math.Id, "Present"));
        Assert.Equal(HttpStatusCode.Conflict, blocked.StatusCode);

        RecordSectionAttendanceBatchRequest Batch(Guid assignment, string status) =>
            new(school.SectionId, EvaluationScenario.ClassDate, [new(school.EnrollmentId, status, null)], assignment);

        async Task SaveAsync(EvaluationScenario.Actor actor, Guid assignment, string status)
        {
            var batch = Batch(assignment, status);
            if (status == "Excused")
                batch = batch with { Entries = [new(school.EnrollmentId, status, "Cita médica")] };
            await EvaluationScenario.PostAsync<AttendanceBatchRecordResultDto>(client, actor,
                "/api/tenant/attendance/batch", batch, HttpStatusCode.OK);
        }

        async Task AssertTeacherSqlIsolationAsync()
        {
            await using var connection = new NpgsqlConnection(fixture.AppRoleConnectionString);
            await connection.OpenAsync();
            foreach (var (actor, expected) in new[] { (school.Director, 2L), (otherTeacher, 1L) })
            {
                using var profileResponse = await EvaluationScenario.SendAsync(client, actor, HttpMethod.Get, "/api/me");
                var profile = (await profileResponse.Content.ReadFromJsonAsync<CurrentUserProfileDto>())!;
                await using var transaction = await connection.BeginTransactionAsync();
                await using var context = new NpgsqlCommand("""
                    SELECT set_config('app.current_tenant_id', @tenant, true),
                           set_config('app.current_user_id', @user, true),
                           set_config('app.execution_mode', 'tenant', true);
                    """, connection, transaction);
                context.Parameters.AddWithValue("tenant", school.TenantId.ToString());
                context.Parameters.AddWithValue("user", profile.UserId.ToString());
                await context.ExecuteNonQueryAsync();
                await using var count = new NpgsqlCommand("SELECT count(*) FROM course_attendance_records WHERE tenant_id = @tenant", connection, transaction);
                count.Parameters.AddWithValue("tenant", school.TenantId);
                Assert.Equal(expected, (long)(await count.ExecuteScalarAsync())!);
                if (actor == school.Director)
                {
                    await using var rewrite = new NpgsqlCommand("""
                        UPDATE course_attendance_records SET recorded_by_membership_id = @other
                        WHERE teacher_assignment_id = @assignment;
                        """, connection, transaction);
                    rewrite.Parameters.AddWithValue("other", language.TeacherMembershipId);
                    rewrite.Parameters.AddWithValue("assignment", math.Id);
                    var denied = await Assert.ThrowsAsync<PostgresException>(async () => await rewrite.ExecuteNonQueryAsync());
                    Assert.Equal(PostgresErrorCodes.InsufficientPrivilege, denied.SqlState);
                }
                await transaction.RollbackAsync();
            }
        }
    }

    private async Task AssertOwnerIsolationAsync(HttpClient client, EvaluationScenario.School first, EvaluationScenario.School second)
    {
        var firstUser = await UserIdAsync(first.Director);
        var secondUser = await UserIdAsync(second.Director);
        await using var connection = new NpgsqlConnection(fixture.AppRoleConnectionString);
        await connection.OpenAsync();
        foreach (var (tenant, user, mode, expected) in new[]
        {
            (first.TenantId, firstUser, "tenant", 1L),
            (second.TenantId, secondUser, "tenant", 1L),
            (first.TenantId, secondUser, "tenant", 0L),
            (first.TenantId, firstUser, "platform", 0L)
        })
        {
            await using var transaction = await connection.BeginTransactionAsync();
            await using var context = new NpgsqlCommand("""
                SELECT set_config('app.current_tenant_id', @tenant, true),
                       set_config('app.current_user_id', @user, true),
                       set_config('app.execution_mode', @mode, true);
                """, connection, transaction);
            context.Parameters.AddWithValue("tenant", tenant.ToString());
            context.Parameters.AddWithValue("user", user.ToString());
            context.Parameters.AddWithValue("mode", mode);
            await context.ExecuteNonQueryAsync();
            await using var query = new NpgsqlCommand("SELECT count(*) FROM course_attendance_records WHERE tenant_id IN (@first, @second)", connection, transaction);
            query.Parameters.AddWithValue("first", first.TenantId);
            query.Parameters.AddWithValue("second", second.TenantId);
            Assert.Equal(expected, (long)(await query.ExecuteScalarAsync())!);
            if (mode == "tenant" && tenant == first.TenantId && user == firstUser)
            {
                await using var update = new NpgsqlCommand("UPDATE course_attendance_records SET tenant_id = @other WHERE tenant_id = @first", connection, transaction);
                update.Parameters.AddWithValue("other", second.TenantId);
                update.Parameters.AddWithValue("first", first.TenantId);
                var denied = await Assert.ThrowsAsync<PostgresException>(async () => await update.ExecuteNonQueryAsync());
                Assert.Equal(PostgresErrorCodes.InsufficientPrivilege, denied.SqlState);
            }
            await transaction.RollbackAsync();
        }

        async Task<Guid> UserIdAsync(EvaluationScenario.Actor actor)
        {
            using var response = await EvaluationScenario.SendAsync(client, actor, HttpMethod.Get, "/api/me");
            return (await response.Content.ReadFromJsonAsync<CurrentUserProfileDto>())!.UserId;
        }
    }
}

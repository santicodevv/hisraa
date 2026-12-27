using System.Net;
using System.Net.Http.Json;
using Hisraa.Api.Contracts;
using Hisraa.IntegrationTests.Evaluation;
using Hisraa.IntegrationTests.Infrastructure;
using Hisraa.Modules.Modules.Academic.Contracts;
using Hisraa.Modules.Modules.Attendance.Contracts;
using Hisraa.Modules.Modules.Enrollments.Contracts;
using Hisraa.Modules.Modules.Entitlements.Contracts;
using Hisraa.Modules.Modules.Grading.Contracts;
using Hisraa.Modules.Modules.Students.Contracts;
using Hisraa.Modules.Modules.TechnicalTracks.Contracts;
using Npgsql;

namespace Hisraa.IntegrationTests.Api;

/// <summary>
/// Fase 4 de técnicas: el docente de un módulo técnico califica, publica y pasa asistencia a los estudiantes de su
/// técnica, de varias secciones, en una sola lista. Las clases de sección se comportan igual que siempre.
/// </summary>
[Collection(PostgresDatabaseCollection.Name)]
public sealed class TechnicalClassesIntegrationTests(PostgresIntegrationDatabaseFixture fixture)
{
    private const string Tracks = "/api/tenant/technical-tracks";
    private const string Academic = "/api/tenant/academic";
    private const string Courses = "/api/tenant/courses";
    private const string Grading = "/api/tenant/grading";
    private const string Attendance = "/api/tenant/attendance";
    internal static readonly string[] WithTechnical = ["students", "academic", "enrollments", "attendance", "grading", "reportcards", "technical"];
    internal static readonly string[] WithoutTechnical = ["students", "academic", "enrollments", "attendance", "grading", "reportcards"];

    [Fact]
    public async Task Teacher_GradesPublishesAndReopens_StudentsOfSeveralSections()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var t = await PrepareAsync(scenario, client);
        var policy = await EvaluationScenario.CreatePolicyAsync(client, t.School);

        var course = Assert.Single(await GetAsync<List<GradingCourseDto>>(client, t.Teacher, $"{Grading}/courses"));
        Assert.Equal((t.Class.Id, null, "Informática · 4.º Técnico"), (course.TeacherAssignmentId, course.SectionId, course.SectionLabel));
        Assert.NotNull(course.TechnicalGroupId);

        var overview = await GradebookAsync(client, t);
        Assert.Equal([(t.A.Id, "A"), (t.C.Id, "C")], overview.GradebookRows.Select(r => (r.EnrollmentId, r.SectionCode!)).OrderBy(r => r.Item2));
        Assert.True(overview.CanRecord);

        // Ni la otra técnica ni quien no eligió técnica pertenecen a la clase.
        foreach (var outsider in new[] { t.OtherTrack.Id, t.NoTrack.Id, t.School.EnrollmentId })
        {
            using var rejected = await RecordAsync(client, t, policy.Id, "P1", (outsider, 80m));
            Assert.Equal(HttpStatusCode.BadRequest, rejected.StatusCode);
        }

        using (var partial = await RecordAsync(client, t, policy.Id, "P1", (t.A.Id, 91m)))
            Assert.True(partial.IsSuccessStatusCode, await partial.Content.ReadAsStringAsync());
        using (var incomplete = await PublishAsync(client, t, policy.Id, "P1"))
            Assert.False(incomplete.IsSuccessStatusCode);
        using (var rest = await RecordAsync(client, t, policy.Id, "P1", (t.C.Id, 72m)))
            Assert.True(rest.IsSuccessStatusCode, await rest.Content.ReadAsStringAsync());
        using (var published = await PublishAsync(client, t, policy.Id, "P1"))
            Assert.True(published.IsSuccessStatusCode, await published.Content.ReadAsStringAsync());
        Assert.True((await GradebookAsync(client, t)).PeriodPublications!.Single(p => p.PeriodCode == "P1").IsPublished);
        using (var locked = await RecordAsync(client, t, policy.Id, "P1", (t.A.Id, 60m)))
            Assert.False(locked.IsSuccessStatusCode);

        // Reabrir incluye la nota de quien ya cambió de técnica; publicar de nuevo usa la lista vigente.
        using (var moved = await EvaluationScenario.SendAsync(client, t.School.Director, HttpMethod.Put, $"{Tracks}/enrollments/{t.C.Id}",
                   new AssignEnrollmentTechnicalTrackRequest(t.OtherTrackId)))
            Assert.True(moved.IsSuccessStatusCode, await moved.Content.ReadAsStringAsync());
        using (var reopened = await EvaluationScenario.SendAsync(client, t.Teacher, HttpMethod.Post,
                   $"{Grading}/courses/{t.Class.Id}/periods/P1/reopen", new ReopenGradePeriodRequest("Corrección de la nota")))
            Assert.True(reopened.IsSuccessStatusCode, await reopened.Content.ReadAsStringAsync());
        using (var corrected = await RecordAsync(client, t, policy.Id, "P1", (t.A.Id, 95m)))
            Assert.True(corrected.IsSuccessStatusCode, await corrected.Content.ReadAsStringAsync());
        using (var again = await PublishAsync(client, t, policy.Id, "P1"))
            Assert.True(again.IsSuccessStatusCode, await again.Content.ReadAsStringAsync());
        overview = await GradebookAsync(client, t);
        Assert.Equal((t.A.Id, 95m), (Assert.Single(overview.GradebookRows).EnrollmentId, overview.GradebookRows[0].NumericScore));
        Assert.Equal(2, overview.PeriodPublications!.Single(p => p.PeriodCode == "P1").VersionNumber);
    }

    [Fact]
    public async Task Teacher_TakesAttendance_OfStudentsOfSeveralSections()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var t = await PrepareAsync(scenario, client);

        using (var outsider = await AttendAsync(client, t, t.NoTrack.Id))
            Assert.False(outsider.IsSuccessStatusCode);
        using (var wrongSection = await EvaluationScenario.SendAsync(client, t.Teacher, HttpMethod.Post, $"{Attendance}/batch",
                   new RecordSectionAttendanceBatchRequest(t.A.SectionId, EvaluationScenario.ClassDate, [new(t.A.Id, "Present")], t.Class.Id)))
            Assert.False(wrongSection.IsSuccessStatusCode);
        using (var saved = await AttendAsync(client, t, t.A.Id, t.C.Id))
        {
            Assert.True(saved.IsSuccessStatusCode, await saved.Content.ReadAsStringAsync());
            Assert.Equal((null, 2), ((await saved.Content.ReadFromJsonAsync<AttendanceBatchRecordResultDto>())! is var r ? (r.SectionId, r.CreatedCount) : default));
        }

        var course = Assert.Single(await GetAsync<List<TeacherAttendanceCourseDto>>(client, t.Teacher, $"{Attendance}/courses?attendanceDate=2026-09-15"));
        Assert.Equal((null, "Informática · 4.º Técnico", 2, 2), (course.SectionId, course.SectionLabel, course.ActiveStudentCount, course.RecordedCount));
        var overview = await GetAsync<SectionAttendanceOverviewDto>(client, t.Teacher, $"{Attendance}?teacherAssignmentId={t.Class.Id}&attendanceDate=2026-09-15");
        Assert.Equal(["A", "C"], overview.Roster.Select(r => r.SectionCode).Order());
        Assert.All(overview.Roster, r => Assert.Equal("Present", r.Status));

        // El resumen conserva a quien ya tiene registros aunque salga de la técnica.
        using (var moved = await EvaluationScenario.SendAsync(client, t.School.Director, HttpMethod.Put, $"{Tracks}/enrollments/{t.C.Id}",
                   new AssignEnrollmentTechnicalTrackRequest(t.OtherTrackId)))
            Assert.True(moved.IsSuccessStatusCode);
        var summary = await GetAsync<CourseAttendanceSummaryDto>(client, t.Teacher,
            $"{Attendance}/summary?teacherAssignmentId={t.Class.Id}&startDate=2026-09-14&endDate=2026-09-18");
        Assert.Equal(["A", "C"], summary.Students.Select(s => s.SectionCode).Order());
        Assert.Equal(1, Assert.Single(await GetAsync<List<TeacherAttendanceCourseDto>>(client, t.Teacher, $"{Attendance}/courses?attendanceDate=2026-09-15")).RecordedCount);
    }

    [Fact]
    public async Task TeacherWithOnlyTechnicalClasses_FindsThemInCourses_AndLosesThemWithoutTheModule()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var t = await PrepareAsync(scenario, client);
        var policy = await EvaluationScenario.CreatePolicyAsync(client, t.School);

        var list = await GetAsync<CourseListDto>(client, t.Teacher, Courses);
        Assert.Empty(list.Courses);
        var technical = Assert.Single(list.TechnicalClasses);
        Assert.Equal((t.Class.Id, "Redes I", "Informática", "4.º Técnico", 2),
            (technical.TeacherAssignmentId, technical.SubjectName, technical.TechnicalTrackName, technical.GradeLevelName, technical.StudentCount));
        Assert.Equal(["A", "C"], technical.SectionCodes);
        var detail = await GetAsync<TechnicalClassDetailDto>(client, t.Teacher, $"{Courses}/technical-classes/{t.Class.Id}");
        Assert.Equal(["A", "C"], detail.Students.Select(s => s.SectionCode).Order());
        Assert.Equal([(t.A.SectionId, "A"), (t.C.SectionId, "C")], detail.Sections.Select(s => (s.SectionId, s.SectionCode)));
        var tracks = (await GetAsync<CourseDetailDto>(client, t.School.Director, $"{Courses}/{t.A.SectionId}")).TechnicalTracks;
        Assert.Equal([("Contabilidad", 1), ("Informática", 1)], tracks.Select(x => (x.Name, x.StudentCount)));

        // La dirección no imparte la clase: no aparece entre las suyas ni puede abrirla por su identificador.
        Assert.Empty((await GetAsync<CourseListDto>(client, t.School.Director, Courses)).TechnicalClasses);
        await AssertProblemAsync(client, t.School.Director, HttpMethod.Get, $"{Courses}/technical-classes/{t.Class.Id}", null, HttpStatusCode.NotFound, "Course.NotFound");

        // La materia técnica no cuenta como carga por sección.
        var subjects = await GetAsync<List<SubjectDto>>(client, t.School.Director, $"{Academic}/subjects");
        Assert.Equal(0, subjects.Single(s => s.Id == t.Class.SubjectId).AssignedSectionsCount);

        await SetModulesAsync(client, t.School.TenantId, WithoutTechnical);
        Assert.Empty((await GetAsync<CourseDetailDto>(client, t.School.Director, $"{Courses}/{t.A.SectionId}")).TechnicalTracks);
        Assert.Empty((await GetAsync<CourseListDto>(client, t.Teacher, Courses)).TechnicalClasses);
        Assert.Empty(await GetAsync<List<GradingCourseDto>>(client, t.Teacher, $"{Grading}/courses"));
        Assert.Empty(await GetAsync<List<TeacherAttendanceCourseDto>>(client, t.Teacher, $"{Attendance}/courses?attendanceDate=2026-09-15"));
        await AssertProblemAsync(client, t.Teacher, HttpMethod.Get, $"{Courses}/technical-classes/{t.Class.Id}", null, HttpStatusCode.NotFound, "Entitlement.ModuleDisabled");
        using (var grade = await RecordAsync(client, t, policy.Id, "P1", (t.A.Id, 80m)))
            Assert.False(grade.IsSuccessStatusCode);
        using (var attend = await AttendAsync(client, t, t.A.Id))
            Assert.False(attend.IsSuccessStatusCode);

        await SetModulesAsync(client, t.School.TenantId, WithTechnical);
        Assert.Equal(t.Class.Id, Assert.Single((await GetAsync<CourseListDto>(client, t.Teacher, Courses)).TechnicalClasses).TeacherAssignmentId);
    }

    [Fact]
    public async Task Records_BelongToExactlyOneClass_AndSchoolsStayIsolated()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var mine = await PrepareAsync(scenario, client);
        var other = await PrepareAsync(scenario, client);
        foreach (var t in new[] { mine, other })
        {
            var policy = await EvaluationScenario.CreatePolicyAsync(client, t.School);
            using var grades = await RecordAsync(client, t, policy.Id, "P1", (t.A.Id, 90m), (t.C.Id, 80m));
            Assert.True(grades.IsSuccessStatusCode, await grades.Content.ReadAsStringAsync());
            using var published = await PublishAsync(client, t, policy.Id, "P1");
            Assert.True(published.IsSuccessStatusCode, await published.Content.ReadAsStringAsync());
            using var attendance = await AttendAsync(client, t, t.A.Id, t.C.Id);
            Assert.True(attendance.IsSuccessStatusCode, await attendance.Content.ReadAsStringAsync());
        }

        await scenario.AssertIsolationAsync("student_enrollments", mine.School, other.School);
        foreach (var (method, path, body) in new (HttpMethod, string, object?)[]
        {
            (HttpMethod.Get, $"{Courses}/technical-classes/{mine.Class.Id}", null),
            (HttpMethod.Get, $"{Attendance}?teacherAssignmentId={mine.Class.Id}&attendanceDate=2026-09-15", null),
            (HttpMethod.Get, $"{Attendance}/summary?teacherAssignmentId={mine.Class.Id}&startDate=2026-09-14&endDate=2026-09-18", null),
            (HttpMethod.Post, $"{Grading}/courses/{mine.Class.Id}/periods/P1/reopen", new ReopenGradePeriodRequest("Intento desde otro colegio")),
            (HttpMethod.Post, $"{Attendance}/batch", new RecordSectionAttendanceBatchRequest(null, EvaluationScenario.ClassDate, [new(mine.A.Id, "Absent")], mine.Class.Id))
        })
        {
            using var response = await EvaluationScenario.SendAsync(client, other.Teacher, method, path, body);
            Assert.False(response.IsSuccessStatusCode, path);
        }

        await using var connection = new NpgsqlConnection(fixture.MigratorConnectionString);
        await connection.OpenAsync();
        foreach (var table in new[] { "grade_period_publications", "course_attendance_records" })
        {
            foreach (var change in new[] { $"section_id = '{mine.A.SectionId}'", "technical_group_id = NULL" })
            {
                var broken = await FailAsync(connection, mine.School.TenantId, $"UPDATE {table} SET {change} WHERE teacher_assignment_id = '{mine.Class.Id}'");
                Assert.Equal(PostgresErrorCodes.CheckViolation, broken.SqlState);
            }

            var foreign = await FailAsync(connection, mine.School.TenantId, $"UPDATE {table} SET technical_group_id = '{other.Class.TechnicalGroupId}' WHERE teacher_assignment_id = '{mine.Class.Id}'");
            Assert.Contains(foreign.SqlState, new[] { PostgresErrorCodes.ForeignKeyViolation, PostgresErrorCodes.CheckViolation });
        }
    }

    [Fact]
    public async Task DatabaseRules_RejectGradesAttendanceAndPublications_OutsideTheTechnicalClass()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var t = await PrepareAsync(scenario, client);
        var policy = await EvaluationScenario.CreatePolicyAsync(client, t.School);
        await using var connection = new NpgsqlConnection(fixture.AppRoleConnectionString);
        await connection.OpenAsync();
        await using var userQuery = new NpgsqlCommand($"SELECT id FROM users WHERE email = '{t.Teacher.Email}'", connection);
        var user = (Guid)(await userQuery.ExecuteScalarAsync())!;
        var (tenant, member, group) = (t.School.TenantId, t.Class.TeacherMembershipId, t.Class.TechnicalGroupId!.Value);

        string Grade(Guid enrollment) => $"""
            INSERT INTO grade_entries(id, tenant_id, teacher_assignment_id, enrollment_id, subject_id, evaluation_policy_version_id, period_code, numeric_score, status, recorded_by_membership_id, created_at_utc)
            VALUES (gen_random_uuid(), '{tenant}', '{t.Class.Id}', '{enrollment}', '{t.Class.SubjectId}', '{policy.Id}', 'P1', 86, 'Draft', '{member}', now())
            """;
        string Presence(Guid enrollment, string section, string technicalGroup) => $"""
            INSERT INTO course_attendance_records(id, tenant_id, teacher_assignment_id, enrollment_id, section_id, technical_group_id, attendance_date, status, recorded_by_membership_id, created_at_utc)
            VALUES (gen_random_uuid(), '{tenant}', '{t.Class.Id}', '{enrollment}', {section}, {technicalGroup}, '2026-09-15', 'Present', '{member}', now())
            """;
        string Publication(string section, string technicalGroup) => $"""
            INSERT INTO grade_period_publications(id, tenant_id, teacher_assignment_id, section_id, technical_group_id, academic_year_id, evaluation_policy_version_id,
                period_code, version_number, published_by_membership_id, published_at_utc, is_current, roster_fingerprint, enrollment_count, created_at_utc)
            VALUES (gen_random_uuid(), '{tenant}', '{t.Class.Id}', {section}, {technicalGroup}, '{t.School.YearId}', '{policy.Id}', 'P1', 1, '{member}', now(), true, repeat('a', 64), 1, now())
            """;

        Assert.Null(await TryAsync(Grade(t.A.Id)));
        Assert.Null(await TryAsync(Presence(t.A.Id, "NULL", $"'{group}'")));
        foreach (var outside in new[] { Grade(t.OtherTrack.Id), Grade(t.NoTrack.Id), Presence(t.A.Id, $"'{t.A.SectionId}'", "NULL"),
                     Presence(t.OtherTrack.Id, "NULL", $"'{group}'"), Presence(t.NoTrack.Id, "NULL", $"'{group}'"), Publication($"'{t.A.SectionId}'", "NULL") })
            Assert.Equal(PostgresErrorCodes.InsufficientPrivilege, await TryAsync(outside));
        // Publicar sin las notas de toda la clase no pasa la validación diferida.
        Assert.Equal(PostgresErrorCodes.CheckViolation, await TryAsync(Publication("NULL", $"'{group}'")));

        async Task<string?> TryAsync(string sql)
        {
            await using var transaction = await connection.BeginTransactionAsync();
            await using (var context = new NpgsqlCommand($"""
                SELECT set_config('app.current_tenant_id', '{tenant}', true), set_config('app.current_user_id', '{user}', true), set_config('app.execution_mode', 'tenant', true)
                """, connection, transaction))
                await context.ExecuteNonQueryAsync();
            try
            {
                await using var command = new NpgsqlCommand(sql, connection, transaction);
                await command.ExecuteNonQueryAsync();
                await using var check = new NpgsqlCommand("SET CONSTRAINTS ALL IMMEDIATE", connection, transaction);
                await check.ExecuteNonQueryAsync();
                await transaction.RollbackAsync();
                return null;
            }
            catch (PostgresException exception)
            {
                await transaction.RollbackAsync();
                return exception.SqlState;
            }
        }
    }

    private static async Task<PostgresException> FailAsync(NpgsqlConnection connection, Guid tenantId, string sql)
    {
        await using var transaction = await connection.BeginTransactionAsync();
        await using var context = new NpgsqlCommand(
            $"SELECT set_config('app.current_tenant_id', '{tenantId}', true), set_config('app.execution_mode', 'tenant', true)", connection, transaction);
        await context.ExecuteNonQueryAsync();
        await using var command = new NpgsqlCommand(sql, connection, transaction);
        var error = await Assert.ThrowsAsync<PostgresException>(() => command.ExecuteNonQueryAsync());
        await transaction.RollbackAsync();
        return error;
    }

    /// <summary>4.º con secciones A y C, dos técnicas y un docente que solo imparte Redes I de Informática.</summary>
    internal sealed record Prepared(EvaluationScenario.School School, EvaluationScenario.Actor Teacher, TeacherAssignmentDto Class, Guid OtherTrackId,
        StudentEnrollmentDto A, StudentEnrollmentDto C, StudentEnrollmentDto OtherTrack, StudentEnrollmentDto NoTrack);

    internal static async Task<Prepared> PrepareAsync(EvaluationScenario scenario, HttpClient client)
    {
        var school = await scenario.CreateSchoolAsync(client);
        await SetModulesAsync(client, school.TenantId, WithTechnical);
        var director = school.Director;
        var teacher = new EvaluationScenario.Actor($"teacher-{Guid.NewGuid():N}", $"teacher-{Guid.NewGuid():N}@example.test", director.Host);
        var general = await scenario.AssignTeacherAsync(client, school, teacher);
        await TeacherAssignmentTestData.KeepOnlyTeacherRoleAsync(scenario.Services, school.TenantId, general.TeacherMembershipId);
        using (var removed = await EvaluationScenario.SendAsync(client, director, HttpMethod.Delete, $"{Academic}/teacher-assignments/{general.Id}"))
            Assert.True(removed.IsSuccessStatusCode, await removed.Content.ReadAsStringAsync());

        var grade = await EvaluationScenario.PostAsync<GradeLevelDto>(client, director, $"{Academic}/grade-levels",
            new CreateGradeLevelRequest("Secondary", 10, $"T{Guid.NewGuid():N}"[..8], "4.º Técnico", "SecondCycle", "TechnicalProfessional"));
        var sectionA = await SectionAsync("A");
        var sectionC = await SectionAsync("C");
        var networks = await SubjectAsync("RED", "Redes I");
        var accounting = await SubjectAsync("CON", "Contabilidad I");
        var informatics = await TrackAsync("INF", "Informática", networks.Id);
        var other = await TrackAsync("CON", "Contabilidad", accounting.Id);
        var technicalClass = await EvaluationScenario.PostAsync<TeacherAssignmentDto>(client, director, $"{Tracks}/teacher-assignments",
            new AssignTechnicalTeacherRequest(school.YearId, grade.Id, informatics, networks.Id, general.TeacherMembershipId));

        return new Prepared(school, teacher, technicalClass, other,
            await EnrollAsync("Ana", sectionA.Id, informatics), await EnrollAsync("Carlos", sectionC.Id, informatics),
            await EnrollAsync("Otra", sectionA.Id, other), await EnrollAsync("Sin", sectionC.Id, null));

        Task<SchoolSectionDto> SectionAsync(string code) => EvaluationScenario.PostAsync<SchoolSectionDto>(client, director, $"{Academic}/sections",
            new CreateSchoolSectionRequest(school.YearId, grade.Id, code, "Morning", 30));
        Task<SubjectDto> SubjectAsync(string code, string name) => EvaluationScenario.PostAsync<SubjectDto>(client, director, $"{Academic}/subjects",
            new CreateSubjectRequest($"{code}-{Guid.NewGuid():N}"[..12], name, true));
        async Task<Guid> TrackAsync(string code, string name, Guid subjectId)
        {
            var track = await EvaluationScenario.PostAsync<TechnicalTrackDto>(client, director, Tracks, new SaveTechnicalTrackRequest(code, name, null, null));
            using var plan = await EvaluationScenario.SendAsync(client, director, HttpMethod.Put, $"{Tracks}/{track.Id}/grade-levels/{grade.Id}/subjects", new UpdateTechnicalPlanRequest([subjectId]));
            Assert.True(plan.IsSuccessStatusCode, await plan.Content.ReadAsStringAsync());
            return track.Id;
        }

        async Task<StudentEnrollmentDto> EnrollAsync(string name, Guid sectionId, Guid? trackId)
        {
            var student = await EvaluationScenario.PostAsync<StudentDto>(client, director, "/api/tenant/students",
                new CreateStudentRequest($"{name}-{Guid.NewGuid():N}"[..14], name, "Prueba", new DateOnly(2010, 5, 4)));
            return await EvaluationScenario.PostAsync<StudentEnrollmentDto>(client, director, "/api/tenant/enrollments",
                new EnrollStudentRequest(student.Id, sectionId, TechnicalTrackId: trackId));
        }
    }

    private static Task<GradingWorkspaceOverviewDto> GradebookAsync(HttpClient client, Prepared t) =>
        GetAsync<GradingWorkspaceOverviewDto>(client, t.Teacher, $"{Grading}?teacherAssignmentId={t.Class.Id}&periodCode=P1");

    private static Task<HttpResponseMessage> RecordAsync(HttpClient client, Prepared t, Guid policyId, string period, params (Guid Enrollment, decimal Score)[] grades) =>
        EvaluationScenario.SendAsync(client, t.Teacher, HttpMethod.Post, $"{Grading}/entries/batch", new RecordSectionGradesBatchRequest(
            null, t.Class.SubjectId, policyId, period, grades.Select(g => new StudentGradeItemRequest(g.Enrollment, g.Score)).ToList(), t.Class.Id));

    private static Task<HttpResponseMessage> PublishAsync(HttpClient client, Prepared t, Guid policyId, string period) =>
        EvaluationScenario.SendAsync(client, t.Teacher, HttpMethod.Post, $"{Grading}/courses/{t.Class.Id}/periods/{period}/publish", new PublishGradePeriodRequest(policyId));

    private static Task<HttpResponseMessage> AttendAsync(HttpClient client, Prepared t, params Guid[] enrollments) =>
        EvaluationScenario.SendAsync(client, t.Teacher, HttpMethod.Post, $"{Attendance}/batch", new RecordSectionAttendanceBatchRequest(
            null, EvaluationScenario.ClassDate, enrollments.Select(id => new AttendanceEntryItemRequest(id, "Present")).ToList(), t.Class.Id));

    internal static async Task AssertProblemAsync(HttpClient client, EvaluationScenario.Actor actor, HttpMethod method, string path, object? body, HttpStatusCode status, string title)
    {
        using var response = await EvaluationScenario.SendAsync(client, actor, method, path, body);
        await EvaluationScenario.AssertProblemAsync(response, status, title);
    }

    internal static async Task<T> GetAsync<T>(HttpClient client, EvaluationScenario.Actor actor, string path)
    {
        using var response = await EvaluationScenario.SendAsync(client, actor, HttpMethod.Get, path);
        Assert.True(response.StatusCode == HttpStatusCode.OK, await response.Content.ReadAsStringAsync());
        return (await response.Content.ReadFromJsonAsync<T>())!;
    }

    internal static async Task SetModulesAsync(HttpClient client, Guid institutionId, string[] modules)
    {
        var admin = new EvaluationScenario.Actor($"admin-classes-{Guid.NewGuid():N}", $"admin-{Guid.NewGuid():N}@example.test", "admin.localhost:3000", "PlatformAdmin");
        using (var me = await EvaluationScenario.SendAsync(client, admin with { Host = "localhost:3000" }, HttpMethod.Get, "/api/me"))
            Assert.Equal(HttpStatusCode.OK, me.StatusCode);
        var path = $"/api/platform/institution-management/{institutionId}/modules";
        var version = (await GetAsync<InstitutionModulesDto>(client, admin, path)).Version;
        using var updated = await EvaluationScenario.SendAsync(client, admin, HttpMethod.Put, path, new UpdateInstitutionModulesCommand(modules, version));
        Assert.True(updated.StatusCode == HttpStatusCode.OK, await updated.Content.ReadAsStringAsync());
    }
}

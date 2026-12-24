using System.Net;
using System.Net.Http.Json;
using Hisraa.Api.Contracts;
using Hisraa.IntegrationTests.Evaluation;
using Hisraa.IntegrationTests.Infrastructure;
using Hisraa.Modules.Modules.Academic.Contracts;
using Hisraa.Modules.Modules.Enrollments.Contracts;
using Hisraa.Modules.Modules.Entitlements.Contracts;
using Hisraa.Modules.Modules.Students.Contracts;
using Hisraa.Modules.Modules.TechnicalTracks.Contracts;
using Npgsql;

namespace Hisraa.IntegrationTests.Api;

/// <summary>
/// Fase 3 de técnicas: cada módulo técnico de un grupo (técnica + grado + año) tiene su docente, sin mezclarse
/// con la carga por sección. Un colegio sin el módulo no nota ningún cambio.
/// </summary>
[Collection(PostgresDatabaseCollection.Name)]
public sealed class TechnicalLoadIntegrationTests(PostgresIntegrationDatabaseFixture fixture)
{
    private const string Tracks = "/api/tenant/technical-tracks";
    private const string Academic = "/api/tenant/academic";
    private static readonly string[] WithTechnical = ["students", "academic", "enrollments", "attendance", "grading", "reportcards", "technical"];
    private static readonly string[] WithoutTechnical = ["students", "academic", "enrollments", "attendance", "grading", "reportcards"];

    [Fact]
    public async Task TechnicalBoard_CoversTheWholeGroup_AndKeepsSectionLoadUntouched()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        await SetModulesAsync(client, school.TenantId, WithTechnical);
        var general = await scenario.AssignTeacherAsync(client, school);
        var tech = await CreateTrackAsync(client, school);
        var sectionB = await SectionAsync(client, school, tech.Grade.Id, "B");
        await EnrollAsync(client, school, "A1", tech.Section.Id, tech.Track.Id);
        await EnrollAsync(client, school, "B1", sectionB.Id, tech.Track.Id);
        var sectionsBefore = await GetAsync<TeacherLoadBoardDto>(client, school, $"{Academic}/teacher-load?academicYearId={school.YearId}");

        // Un solo grupo con los estudiantes de A y B, y sus dos módulos sin docente.
        var board = await BoardAsync(client, school);
        var group = Assert.Single(board.Items);
        Assert.Equal((tech.Track.Id, tech.Grade.Id, 2, 2, 0), (group.TechnicalTrackId, group.GradeLevelId, group.StudentsCount, group.PlannedCount, group.CoveredCount));
        Assert.Equal((1, 0, 2, 0), (board.GroupsCount, board.CompleteGroups, board.MissingAssignments, board.GroupsWithoutPlan));

        var first = await AssignOkAsync(client, school, tech, tech.Networks.Id, general.TeacherMembershipId);
        Assert.Equal((null, null, "Informática", tech.Grade.DisplayName), (first.SectionId, first.SectionCode, first.TechnicalTrackName, first.GradeLevelName));
        var second = await AssignOkAsync(client, school, tech, tech.Hardware.Id, general.TeacherMembershipId);
        Assert.NotNull(first.TechnicalGroupId);
        Assert.Equal(first.TechnicalGroupId, second.TechnicalGroupId);

        group = Assert.Single((await BoardAsync(client, school, "&status=complete")).Items);
        Assert.Equal((2, 2), (group.PlannedCount, group.CoveredCount));
        Assert.Equal(0, (await BoardAsync(client, school, "&status=incomplete")).Total);
        Assert.Equal(1, (await BoardAsync(client, school, "&search=Redes")).Total);
        Assert.Equal(0, (await BoardAsync(client, school, "&search=zzz-nada")).Total);
        foreach (var bad in new[] { "&status=otra", "&pageSize=51", "&page=0" })
        {
            using var invalid = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get, $"{Tracks}/teacher-load?academicYearId={school.YearId}{bad}");
            await EvaluationScenario.AssertProblemAsync(invalid, HttpStatusCode.BadRequest, "TeacherLoad.InvalidQuery");
        }

        // "Por curso" y los listados por sección no cambian; "Por docente" suma las clases técnicas.
        var sectionsAfter = await GetAsync<TeacherLoadBoardDto>(client, school, $"{Academic}/teacher-load?academicYearId={school.YearId}");
        Assert.Equal(
            sectionsBefore.Items.Select(i => (i.SectionId, i.PlannedCount, i.CoveredCount, i.Slots.Count)),
            sectionsAfter.Items.Select(i => (i.SectionId, i.PlannedCount, i.CoveredCount, i.Slots.Count)));
        Assert.Equal(general.Id, Assert.Single(await GetAsync<List<TeacherAssignmentDto>>(client, school, $"{Academic}/teacher-assignments")).Id);
        var teacher = Assert.Single((await ByTeacherAsync(client, school)).Items);
        Assert.Equal(3, teacher.Assignments.Count);
        Assert.Equal(2, teacher.Assignments.Count(a => a.TechnicalTrackName == "Informática" && a.SectionId is null));
        Assert.Equal(school.SectionId, teacher.Assignments.Single(a => a.TechnicalGroupId is null).SectionId);
        Assert.Equal(2, Assert.Single((await ByTeacherAsync(client, school, "&search=Informática")).Items).Assignments.Count);

        // Reglas de asignación.
        await AssertAssignFailsAsync(client, school, tech, tech.Networks.Id, general.TeacherMembershipId, HttpStatusCode.Conflict, "TeacherAssignment.Duplicate");
        await AssertAssignFailsAsync(client, school, tech, school.SubjectId, general.TeacherMembershipId, HttpStatusCode.BadRequest, "TechnicalLoad.SubjectNotInPlan");
        await AssertAssignFailsAsync(client, school, tech, tech.Networks.Id, Guid.NewGuid(), HttpStatusCode.BadRequest, "TeacherAssignment.InactiveOrMissingMember");
        await AssertAssignFailsAsync(client, school, tech, Guid.Empty, general.TeacherMembershipId, HttpStatusCode.BadRequest, null);

        // Cambiar y retirar usan los endpoints de siempre.
        var art = await EvaluationScenario.PostAsync<SubjectDto>(client, school.Director, $"{Academic}/subjects", new CreateSubjectRequest("ART-T3", "Artística"));
        var substitute = await scenario.AssignTeacherAsync(client, school,
            new EvaluationScenario.Actor($"teacher-{Guid.NewGuid():N}", $"teacher-{Guid.NewGuid():N}@example.test", school.Director.Host), art.Id);
        using (var change = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Put,
                   $"{Academic}/teacher-assignments/{first.Id}/teacher", new { substitute.TeacherMembershipId }))
            Assert.True(change.IsSuccessStatusCode, await change.Content.ReadAsStringAsync());
        Assert.Equal(substitute.TeacherMembershipId,
            Assert.Single((await BoardAsync(client, school)).Items).Slots.Single(s => s.SubjectId == tech.Networks.Id).TeacherMembershipId);
        using (var subjectInUse = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Delete, $"{Academic}/subjects/{tech.Networks.Id}"))
            await EvaluationScenario.AssertProblemAsync(subjectInUse, HttpStatusCode.Conflict, "Subject.HasDependencies");

        // Un módulo que sale del plan conserva su docente y se muestra fuera del plan.
        await PutAsync<TechnicalTrackDto>(client, school, $"{Tracks}/{tech.Track.Id}/grade-levels/{tech.Grade.Id}/subjects", new UpdateTechnicalPlanRequest([tech.Networks.Id]));
        group = Assert.Single((await BoardAsync(client, school)).Items);
        Assert.Equal((1, 1), (group.PlannedCount, group.CoveredCount));
        Assert.False(group.Slots.Single(s => s.SubjectId == tech.Hardware.Id).InPlan);

        foreach (var id in new[] { first.Id, second.Id })
            await DeleteOkAsync(client, school, $"{Academic}/teacher-assignments/{id}");
        Assert.Equal(0, Assert.Single((await BoardAsync(client, school)).Items).CoveredCount);
        // Al volver a asignar nace un grupo nuevo: el anterior se retiró con su último docente.
        Assert.NotEqual(first.TechnicalGroupId, (await AssignOkAsync(client, school, tech, tech.Networks.Id, general.TeacherMembershipId)).TechnicalGroupId);
    }

    [Fact]
    public async Task TechnicalClasses_BlockGradeDeletion_ClosedYearsAndInactiveTracks()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        await SetModulesAsync(client, school.TenantId, WithTechnical);
        var teacher = (await scenario.AssignTeacherAsync(client, school)).TeacherMembershipId;
        var tech = await CreateTrackAsync(client, school);
        var assignment = await AssignOkAsync(client, school, tech, tech.Networks.Id, teacher);

        await DeleteOkAsync(client, school, $"{Academic}/sections/{tech.Section.Id}");
        using (var grade = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Delete, $"{Academic}/grade-levels/{tech.Grade.Id}"))
            await EvaluationScenario.AssertProblemAsync(grade, HttpStatusCode.Conflict, "GradeLevel.HasTechnicalClasses");
        Assert.Equal(assignment.Id, Assert.Single((await BoardAsync(client, school)).Items).Slots.Single(s => s.AssignmentId is not null).AssignmentId);

        await PutAsync<TechnicalTrackDto>(client, school, $"{Tracks}/{tech.Track.Id}", new SaveTechnicalTrackRequest("INF", "Informática", null, false));
        await AssertAssignFailsAsync(client, school, tech, tech.Hardware.Id, teacher, HttpStatusCode.Conflict, "TechnicalLoad.TrackInactive");
        Assert.False(Assert.Single((await BoardAsync(client, school)).Items).IsTrackActive);
        await PutAsync<TechnicalTrackDto>(client, school, $"{Tracks}/{tech.Track.Id}", new SaveTechnicalTrackRequest("INF", "Informática", null, true));

        using (var close = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post, $"{Academic}/years/{school.YearId}/close"))
            Assert.True(close.IsSuccessStatusCode);
        await AssertAssignFailsAsync(client, school, tech, tech.Hardware.Id, teacher, HttpStatusCode.Conflict, "AcademicYear.Closed");
        Assert.True((await BoardAsync(client, school)).YearClosed);

        await DeleteOkAsync(client, school, $"{Academic}/teacher-assignments/{assignment.Id}");
        Assert.Empty((await BoardAsync(client, school)).Items);
        await DeleteOkAsync(client, school, $"{Academic}/grade-levels/{tech.Grade.Id}");
    }

    [Fact]
    public async Task SchoolWithoutModule_SeesNoChange_AndSchoolsStayIsolated()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var other = await scenario.CreateSchoolAsync(client);
        await SetModulesAsync(client, school.TenantId, WithTechnical);
        await SetModulesAsync(client, other.TenantId, WithTechnical);
        var general = await scenario.AssignTeacherAsync(client, school);
        var otherGeneral = await scenario.AssignTeacherAsync(client, other);
        var tech = await CreateTrackAsync(client, school);
        var otherTech = await CreateTrackAsync(client, other);
        var mine = await AssignOkAsync(client, school, tech, tech.Networks.Id, general.TeacherMembershipId);
        await AssignOkAsync(client, other, otherTech, otherTech.Networks.Id, otherGeneral.TeacherMembershipId);

        // La base de datos exige exactamente una clase por asignación: sección o grupo técnico.
        await AssertSingleClassAsync($"UPDATE teacher_assignments SET section_id = '{tech.Section.Id}' WHERE id = '{mine.Id}'");
        await AssertSingleClassAsync($"UPDATE teacher_assignments SET technical_group_id = NULL WHERE id = '{mine.Id}'");

        // Aislamiento en base de datos y por identificadores ajenos.
        await scenario.AssertIsolationAsync("technical_groups", school, other);
        await scenario.AssertIsolationAsync("teacher_assignments", school, other);
        var foreign = new (AssignTechnicalTeacherRequest Request, string Problem, HttpStatusCode Status)[]
        {
            (Request(other, otherTech, otherTech.Hardware.Id, otherGeneral.TeacherMembershipId) with { AcademicYearId = school.YearId }, "AcademicYear.NotFound", HttpStatusCode.NotFound),
            (Request(other, otherTech, otherTech.Hardware.Id, otherGeneral.TeacherMembershipId) with { GradeLevelId = tech.Grade.Id }, "GradeLevel.NotFound", HttpStatusCode.NotFound),
            (Request(other, otherTech, otherTech.Hardware.Id, otherGeneral.TeacherMembershipId) with { TechnicalTrackId = tech.Track.Id }, "TechnicalTrack.NotFound", HttpStatusCode.NotFound),
            (Request(other, otherTech, tech.Hardware.Id, otherGeneral.TeacherMembershipId), "TechnicalLoad.SubjectNotInPlan", HttpStatusCode.BadRequest),
            (Request(other, otherTech, otherTech.Hardware.Id, general.TeacherMembershipId), "TeacherAssignment.InactiveOrMissingMember", HttpStatusCode.BadRequest),
        };
        foreach (var (request, problem, status) in foreign)
        {
            using var response = await EvaluationScenario.SendAsync(client, other.Director, HttpMethod.Post, $"{Tracks}/teacher-assignments", request);
            await EvaluationScenario.AssertProblemAsync(response, status, problem);
        }

        using (var foreignBoard = await EvaluationScenario.SendAsync(client, other.Director, HttpMethod.Get, $"{Tracks}/teacher-load?academicYearId={school.YearId}"))
            await EvaluationScenario.AssertProblemAsync(foreignBoard, HttpStatusCode.NotFound, "AcademicYear.NotFound");
        using (var foreignDelete = await EvaluationScenario.SendAsync(client, other.Director, HttpMethod.Delete, $"{Academic}/teacher-assignments/{mine.Id}"))
            await EvaluationScenario.AssertProblemAsync(foreignDelete, HttpStatusCode.NotFound, "TeacherAssignment.NotFound");

        using (var foreignChange = await EvaluationScenario.SendAsync(client, other.Director, HttpMethod.Put,
                   $"{Academic}/teacher-assignments/{mine.Id}/teacher", new { otherGeneral.TeacherMembershipId }))
            await EvaluationScenario.AssertProblemAsync(foreignChange, HttpStatusCode.NotFound, "TeacherAssignment.NotFound");
        await AssertForeignGroupRejectedAsync(other, otherTech.Hardware.Id, otherGeneral.TeacherMembershipId, mine.TechnicalGroupId!.Value);

        // Sin el módulo: rutas inexistentes, "Por docente" solo con materias generales y todo lo general igual.
        await SetModulesAsync(client, school.TenantId, WithoutTechnical);
        using (var hidden = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get, $"{Tracks}/teacher-load"))
            await EvaluationScenario.AssertProblemAsync(hidden, HttpStatusCode.NotFound, "Entitlement.ModuleDisabled");
        using (var hiddenPost = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post, $"{Tracks}/teacher-assignments",
                   Request(school, tech, tech.Hardware.Id, general.TeacherMembershipId)))
            await EvaluationScenario.AssertProblemAsync(hiddenPost, HttpStatusCode.NotFound, "Entitlement.ModuleDisabled");
        using (var guarded = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Delete, $"{Academic}/teacher-assignments/{mine.Id}"))
            await EvaluationScenario.AssertProblemAsync(guarded, HttpStatusCode.Forbidden, "Entitlement.ReadOnly");
        var substitute = await scenario.AssignTeacherAsync(client, school,
            new EvaluationScenario.Actor($"teacher-{Guid.NewGuid():N}", $"teacher-{Guid.NewGuid():N}@example.test", school.Director.Host), tech.Hardware.Id);
        using (var guardedChange = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Put,
                   $"{Academic}/teacher-assignments/{mine.Id}/teacher", new { substitute.TeacherMembershipId }))
            await EvaluationScenario.AssertProblemAsync(guardedChange, HttpStatusCode.Forbidden, "Entitlement.ReadOnly");
        await DeleteOkAsync(client, school, $"{Academic}/teacher-assignments/{substitute.Id}");
        using (var blocked = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Delete, $"{Academic}/subjects/{tech.Networks.Id}"))
        {
            Assert.Equal(HttpStatusCode.Conflict, blocked.StatusCode);
            Assert.Contains("clases técnicas", System.Text.RegularExpressions.Regex.Unescape(await blocked.Content.ReadAsStringAsync()));
        }

        Assert.Equal(general.Id, Assert.Single(Assert.Single((await ByTeacherAsync(client, school)).Items).Assignments).Id);
        var paged = await GetAsync<TeacherAssignmentPageDto>(client, school, $"{Academic}/teacher-assignments/paged?academicYearId={school.YearId}");
        Assert.Equal(general.Id, Assert.Single(paged.Items).Id);
        await DeleteOkAsync(client, school, $"{Academic}/teacher-assignments/{general.Id}");
        await scenario.AssignTeacherAsync(client, school);

        // Al reactivarlo, la carga técnica sigue ahí.
        await SetModulesAsync(client, school.TenantId, WithTechnical);
        Assert.Equal(mine.Id, Assert.Single((await BoardAsync(client, school)).Items).Slots.Single(s => s.AssignmentId is not null).AssignmentId);
    }

    private async Task AssertSingleClassAsync(string sql)
    {
        await using var connection = new NpgsqlConnection(fixture.MigratorConnectionString);
        await connection.OpenAsync();
        await using var command = new NpgsqlCommand(sql, connection);
        var rejected = await Assert.ThrowsAsync<PostgresException>(() => command.ExecuteNonQueryAsync());
        Assert.Equal((PostgresErrorCodes.CheckViolation, "ck_teacher_assignments_single_class"), (rejected.SqlState, rejected.ConstraintName));
    }

    /// <summary>La FK compuesta impide que un colegio apunte al grupo técnico de otro, incluso sin RLS de por medio.</summary>
    private async Task AssertForeignGroupRejectedAsync(EvaluationScenario.School school, Guid subjectId, Guid membershipId, Guid foreignGroupId)
    {
        await using var connection = new NpgsqlConnection(fixture.MigratorConnectionString);
        await connection.OpenAsync();
        await using var command = new NpgsqlCommand("""
            INSERT INTO teacher_assignments (id, tenant_id, academic_year_id, technical_group_id, subject_id, teacher_membership_id, created_at_utc)
            VALUES (gen_random_uuid(), @tenant, @year, @group, @subject, @member, now())
            """, connection);
        command.Parameters.AddWithValue("tenant", school.TenantId);
        command.Parameters.AddWithValue("year", school.YearId);
        command.Parameters.AddWithValue("group", foreignGroupId);
        command.Parameters.AddWithValue("subject", subjectId);
        command.Parameters.AddWithValue("member", membershipId);
        var rejected = await Assert.ThrowsAsync<PostgresException>(() => command.ExecuteNonQueryAsync());
        Assert.Equal(PostgresErrorCodes.ForeignKeyViolation, rejected.SqlState);
        Assert.StartsWith("FK_teacher_assignments_technical_groups", rejected.ConstraintName);
    }

    private sealed record Technical(GradeLevelDto Grade, SchoolSectionDto Section, TechnicalTrackDto Track, SubjectDto Networks, SubjectDto Hardware);

    private static async Task<Technical> CreateTrackAsync(HttpClient client, EvaluationScenario.School school)
    {
        var grade = await EvaluationScenario.PostAsync<GradeLevelDto>(client, school.Director, $"{Academic}/grade-levels",
            new CreateGradeLevelRequest("Secondary", 10, $"T{Guid.NewGuid():N}"[..8], "4.º Técnico", "SecondCycle", "TechnicalProfessional"));
        var section = await SectionAsync(client, school, grade.Id, "A");
        var networks = await SubjectAsync(client, school, "RED", "Redes I");
        var hardware = await SubjectAsync(client, school, "HAR", "Soporte técnico");
        var track = await EvaluationScenario.PostAsync<TechnicalTrackDto>(client, school.Director, Tracks, new SaveTechnicalTrackRequest("INF", "Informática", null, null));
        await PutAsync<TechnicalTrackDto>(client, school, $"{Tracks}/{track.Id}/grade-levels/{grade.Id}/subjects", new UpdateTechnicalPlanRequest([networks.Id, hardware.Id]));
        return new Technical(grade, section, track, networks, hardware);
    }

    private static Task<SchoolSectionDto> SectionAsync(HttpClient client, EvaluationScenario.School school, Guid gradeId, string code) =>
        EvaluationScenario.PostAsync<SchoolSectionDto>(client, school.Director, $"{Academic}/sections",
            new CreateSchoolSectionRequest(school.YearId, gradeId, code, "Morning", 30));

    private static Task<SubjectDto> SubjectAsync(HttpClient client, EvaluationScenario.School school, string code, string name) =>
        EvaluationScenario.PostAsync<SubjectDto>(client, school.Director, $"{Academic}/subjects",
            new CreateSubjectRequest($"{code}-{Guid.NewGuid():N}"[..12], name, true));

    private static async Task EnrollAsync(HttpClient client, EvaluationScenario.School school, string code, Guid sectionId, Guid trackId)
    {
        var student = await EvaluationScenario.PostAsync<StudentDto>(client, school.Director, "/api/tenant/students",
            new CreateStudentRequest($"{code}-{Guid.NewGuid():N}"[..12], "Estudiante", code, new DateOnly(2010, 5, 4)));
        await EvaluationScenario.PostAsync<StudentEnrollmentDto>(client, school.Director, "/api/tenant/enrollments",
            new EnrollStudentRequest(student.Id, sectionId, TechnicalTrackId: trackId));
    }

    private static AssignTechnicalTeacherRequest Request(EvaluationScenario.School school, Technical tech, Guid subjectId, Guid membershipId) =>
        new(school.YearId, tech.Grade.Id, tech.Track.Id, subjectId, membershipId);

    private static Task<TeacherAssignmentDto> AssignOkAsync(HttpClient client, EvaluationScenario.School school, Technical tech, Guid subjectId, Guid membershipId) =>
        EvaluationScenario.PostAsync<TeacherAssignmentDto>(client, school.Director, $"{Tracks}/teacher-assignments", Request(school, tech, subjectId, membershipId));

    private static async Task AssertAssignFailsAsync(HttpClient client, EvaluationScenario.School school, Technical tech, Guid subjectId, Guid membershipId, HttpStatusCode status, string? problem)
    {
        using var response = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Post, $"{Tracks}/teacher-assignments", Request(school, tech, subjectId, membershipId));
        if (problem is null) Assert.Equal(status, response.StatusCode);
        else await EvaluationScenario.AssertProblemAsync(response, status, problem);
    }

    private static Task<TechnicalLoadBoardDto> BoardAsync(HttpClient client, EvaluationScenario.School school, string extra = "") =>
        GetAsync<TechnicalLoadBoardDto>(client, school, $"{Tracks}/teacher-load?academicYearId={school.YearId}{extra}");

    private static Task<TeacherAssignmentGroupPageDto> ByTeacherAsync(HttpClient client, EvaluationScenario.School school, string extra = "") =>
        GetAsync<TeacherAssignmentGroupPageDto>(client, school, $"{Academic}/teacher-assignments/by-teacher?academicYearId={school.YearId}{extra}");

    private static async Task DeleteOkAsync(HttpClient client, EvaluationScenario.School school, string path)
    {
        using var response = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Delete, path);
        Assert.True(response.IsSuccessStatusCode, await response.Content.ReadAsStringAsync());
    }

    private static async Task<T> GetAsync<T>(HttpClient client, EvaluationScenario.School school, string path)
    {
        using var response = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Get, path);
        Assert.True(response.StatusCode == HttpStatusCode.OK, await response.Content.ReadAsStringAsync());
        return (await response.Content.ReadFromJsonAsync<T>())!;
    }

    private static async Task<T> PutAsync<T>(HttpClient client, EvaluationScenario.School school, string path, object body)
    {
        using var response = await EvaluationScenario.SendAsync(client, school.Director, HttpMethod.Put, path, body);
        Assert.True(response.StatusCode == HttpStatusCode.OK, await response.Content.ReadAsStringAsync());
        return (await response.Content.ReadFromJsonAsync<T>())!;
    }

    private static async Task SetModulesAsync(HttpClient client, Guid institutionId, string[] modules)
    {
        var admin = new EvaluationScenario.Actor($"admin-load-{Guid.NewGuid():N}", $"admin-{Guid.NewGuid():N}@example.test", "admin.localhost:3000", "PlatformAdmin");
        using (var me = await EvaluationScenario.SendAsync(client, admin with { Host = "localhost:3000" }, HttpMethod.Get, "/api/me"))
            Assert.Equal(HttpStatusCode.OK, me.StatusCode);
        using var current = await EvaluationScenario.SendAsync(client, admin, HttpMethod.Get, $"/api/platform/institution-management/{institutionId}/modules");
        Assert.Equal(HttpStatusCode.OK, current.StatusCode);
        var version = (await current.Content.ReadFromJsonAsync<InstitutionModulesDto>())!.Version;
        using var updated = await EvaluationScenario.SendAsync(client, admin, HttpMethod.Put, $"/api/platform/institution-management/{institutionId}/modules",
            new UpdateInstitutionModulesCommand(modules, version));
        Assert.True(updated.StatusCode == HttpStatusCode.OK, await updated.Content.ReadAsStringAsync());
    }
}

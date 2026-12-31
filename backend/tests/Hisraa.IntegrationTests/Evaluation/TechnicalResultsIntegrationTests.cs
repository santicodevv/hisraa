using System.Net;
using System.Text;
using Hisraa.Api.Contracts;
using Hisraa.IntegrationTests.Api;
using Hisraa.IntegrationTests.Infrastructure;
using Hisraa.Modules.Modules.Academic.Contracts;
using Hisraa.Modules.Modules.Authorization.Contracts;
using Hisraa.Modules.Modules.Enrollments.Contracts;
using Hisraa.Modules.Modules.Grading.Contracts;
using Hisraa.Modules.Modules.ReportCards.Contracts;
using Npgsql;
using static Hisraa.IntegrationTests.Api.TechnicalClassesIntegrationTests;

namespace Hisraa.IntegrationTests.Evaluation;

/// <summary>
/// Boletines por período y resultados con técnicas: en una misma sección cada estudiante se evalúa por las materias
/// generales y solo por los módulos de su técnica, en el boletín, la final, la promoción y las recuperaciones.
/// </summary>
[Collection(PostgresDatabaseCollection.Name)]
public sealed class TechnicalResultsIntegrationTests(PostgresIntegrationDatabaseFixture fixture)
{
    private const string Cards = "/api/tenant/report-cards";

    [Fact]
    public async Task PeriodReportCard_IsReadyPerStudent_AndOnlyVisibleToOfficeAndTutor()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var s = await PrepareResultsAsync(scenario, client);
        var (t, director) = (s.T, s.T.School.Director);
        await PublishAsync(client, s, s.Math, "P1", (t.A.Id, 80), (t.OtherTrack.Id, 90));
        await PublishAsync(client, s, t.Class, "P1", (t.A.Id, 60), (t.C.Id, 75));

        // La dirección no imparte ni es tutora, y aun así ve las notas publicadas.
        var section = await GetAsync<ReportCardSectionWorkspaceDto>(client, director, $"{Cards}/sections/{t.A.SectionId}");
        var p1 = section.Periods.Single(x => x.PeriodCode == "P1");
        Assert.Equal(("Missing", 1), (p1.Status, p1.ReadyStudents));
        Assert.Equal(["Contabilidad I"], p1.PendingSubjects);
        Assert.Equal("NotStarted", section.Periods.Single(x => x.PeriodCode == "P2").Status);
        Assert.False(section.CanWriteObservations);
        var ana = section.Students.Single(x => x.EnrollmentId == t.A.Id);
        Assert.Equal(["P1"], ana.ReadyPeriods);
        Assert.Equal(["P1"], ana.AtRiskPeriods);
        Assert.Equal("Informática", ana.TechnicalTrackName);
        Assert.Empty(section.Students.Single(x => x.EnrollmentId == t.OtherTrack.Id).ReadyPeriods);

        var card = await DocumentAsync(client, director, t.A.Id, "P1");
        Assert.Equal(("Matemáticas", 80m, true), Row(Assert.Single(card.Subjects)));
        Assert.Equal(("Redes I", 60m, false), Row(Assert.Single(card.TechnicalSubjects)));
        Assert.Equal(70m, card.Average);
        await AssertProblemAsync(client, director, HttpMethod.Get, DocumentPath(t.OtherTrack.Id, "P1"), null, HttpStatusCode.Conflict, "ReportCard.IncompletePeriod");
        await AssertProblemAsync(client, director, HttpMethod.Get, DocumentPath(t.A.Id, "P9"), null, HttpStatusCode.BadRequest, "ReportCard.InvalidPeriod");

        // El docente que no es tutor no entra; el tutor sí, solo a su sección.
        using (var teacher = await EvaluationScenario.SendAsync(client, t.Teacher, HttpMethod.Get, DocumentPath(t.A.Id, "P1")))
            Assert.Equal(HttpStatusCode.Forbidden, teacher.StatusCode);
        Assert.Equal(t.A.SectionId, Assert.Single((await GetAsync<ReportCardSectionListDto>(client, s.Tutor, $"{Cards}/sections")).Sections).SectionId);
        Assert.Contains((await GetAsync<ReportCardSectionListDto>(client, director, $"{Cards}/sections")).Sections, x => x.SectionId == t.C.SectionId);
        Assert.Equal(70m, (await DocumentAsync(client, s.Tutor, t.A.Id, "P1")).Average);
        await AssertProblemAsync(client, s.Tutor, HttpMethod.Get, DocumentPath(t.C.Id, "P1"), null, HttpStatusCode.NotFound, "Enrollment.NotFound");

        // Observación: solo la escribe el tutor.
        var observation = new SaveReportCardObservationRequest("P1", "Participa mucho en clase.");
        var path = $"{Cards}/enrollments/{t.A.Id}/observation";
        using (var denied = await EvaluationScenario.SendAsync(client, director, HttpMethod.Put, path, observation))
            Assert.Equal(HttpStatusCode.Forbidden, denied.StatusCode);
        using (var saved = await EvaluationScenario.SendAsync(client, s.Tutor, HttpMethod.Put, path, observation))
            Assert.True(saved.StatusCode == HttpStatusCode.NoContent, await saved.Content.ReadAsStringAsync());
        using (var tooLong = await EvaluationScenario.SendAsync(client, s.Tutor, HttpMethod.Put, path, observation with { Text = new string('a', 401) }))
            Assert.Equal(HttpStatusCode.BadRequest, tooLong.StatusCode);
        Assert.Equal(observation.Text, (await DocumentAsync(client, director, t.A.Id, "P1")).Observation);
        using (var cleared = await EvaluationScenario.SendAsync(client, s.Tutor, HttpMethod.Put, path, observation with { Text = " " }))
            Assert.Equal(HttpStatusCode.NoContent, cleared.StatusCode);
        Assert.Null((await DocumentAsync(client, director, t.A.Id, "P1")).Observation);

        // El PDF de la sección trae solo los boletines listos.
        using (var pdf = await EvaluationScenario.SendAsync(client, director, HttpMethod.Get, $"{Cards}/sections/{t.A.SectionId}/pdf?periodCode=P1"))
        {
            Assert.Equal(HttpStatusCode.OK, pdf.StatusCode);
            var text = Encoding.ASCII.GetString(await pdf.Content.ReadAsByteArrayAsync());
            Assert.Contains("/Count 1 >>", text);
            Assert.Contains("(Ana Prueba)", text);
            Assert.DoesNotContain("(Otra Prueba)", text);
        }
        await AssertProblemAsync(client, director, HttpMethod.Get, $"{Cards}/sections/{t.A.SectionId}/pdf?periodCode=P2", null, HttpStatusCode.Conflict, "ReportCard.IncompletePeriod");

        // Sin el módulo, lo ya publicado se conserva y lo que nadie puede publicar deja de exigirse.
        await SetModulesAsync(client, t.School.TenantId, WithoutTechnical);
        Assert.Equal("Redes I", Assert.Single((await DocumentAsync(client, director, t.A.Id, "P1")).TechnicalSubjects).SubjectName);
        var other = await DocumentAsync(client, director, t.OtherTrack.Id, "P1");
        Assert.Equal((90m, 0), (other.Average, other.TechnicalSubjects.Count));
    }

    [Fact]
    public async Task FinalPromotionAndRecovery_EvaluateEachStudentOnlyByTheirOwnTrack()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var s = await PrepareResultsAsync(scenario, client);
        var (t, director) = (s.T, s.T.School.Director);
        foreach (var period in GradingWorkflowRules.Periods)
        {
            await PublishAsync(client, s, s.Math, period, (t.A.Id, 80), (t.OtherTrack.Id, 90));
            await PublishAsync(client, s, t.Class, period, (t.A.Id, 60), (t.C.Id, 75));
            if (period != "P4") await PublishAsync(client, s, s.Accounting, period, (t.OtherTrack.Id, 88));
        }

        var finalPath = $"{Cards}/final-review?sectionId={t.A.SectionId}";
        var pending = await GetAsync<FinalReviewWorkspaceDto>(client, s.Tutor, finalPath);
        Assert.Equal(("Contabilidad I", "P4"), (Assert.Single(pending.PendingPublications).SubjectName, pending.PendingPublications[0].PeriodCode));
        await PublishAsync(client, s, s.Accounting, "P4", (t.OtherTrack.Id, 88));

        var review = await GetAsync<FinalReviewWorkspaceDto>(client, s.Tutor, finalPath);
        Assert.True(review.CanApprove, review.BlockedReason);
        Assert.Equal([80m, 60m], review.Students.Single(x => x.EnrollmentId == t.A.Id).Subjects.Select(x => x.FinalScore));
        Assert.Equal([90m, 88m], review.Students.Single(x => x.EnrollmentId == t.OtherTrack.Id).Subjects.Select(x => x.FinalScore));
        var waiting = await GetAsync<ReportCardSectionWorkspaceDto>(client, director, $"{Cards}/sections/{t.A.SectionId}");
        Assert.Equal("AwaitingTutor", waiting.Periods.Single(x => x.PeriodCode == "FINAL").Status);
        await EvaluationScenario.PostAsync<SectionFinalReviewDto>(client, s.Tutor, $"{Cards}/final-review/approve",
            new ApproveSectionFinalRequest(t.A.SectionId, review.SourceFingerprint!), HttpStatusCode.OK);
        await EvaluationScenario.PostAsync<FinalPublicationResultDto>(client, s.Tutor, $"{Cards}/final/publish",
            new PublishSectionFinalRequest(t.A.SectionId, review.SourceFingerprint!), HttpStatusCode.OK);

        var ready = await GetAsync<ReportCardSectionWorkspaceDto>(client, director, $"{Cards}/sections/{t.A.SectionId}");
        Assert.Equal(("Ready", 2), (ready.Periods.Single(x => x.PeriodCode == "FINAL").Status, ready.Periods.Single(x => x.PeriodCode == "FINAL").ReadyStudents));
        var final = await DocumentAsync(client, director, t.A.Id, "FINAL");
        Assert.Equal((70m, "Informática", false), (final.Average, final.TechnicalTrackName, final.IsOutdated));
        Assert.Equal(("Redes I", false), (Assert.Single(final.TechnicalSubjects).SubjectName, final.TechnicalSubjects[0].IsPassing));
        Assert.Equal("Contabilidad I", Assert.Single((await DocumentAsync(client, director, t.OtherTrack.Id, "FINAL")).TechnicalSubjects).SubjectName);

        // Promoción vista por una dirección que no es docente: reprobar Redes solo afecta a quien cursa Informática.
        var (nextYear, _) = await ReinscriptionsIntegrationTests.CreateNextYearAsync(client, t.School);
        var overview = await ReinscriptionsIntegrationTests.OverviewAsync(client, t.School, nextYear.Id);
        var ana = overview.Rows.Single(x => x.SourceEnrollmentId == t.A.Id);
        var other = overview.Rows.Single(x => x.SourceEnrollmentId == t.OtherTrack.Id);
        Assert.Equal(["Matemáticas", "Redes I"], ana.Subjects.Select(x => x.SubjectName));
        Assert.Equal(["Contabilidad I", "Matemáticas"], other.Subjects.Select(x => x.SubjectName));
        Assert.Equal((1, "PendingRecovery"), (ana.FailedSubjectsCount, ana.ComputedResult));
        Assert.Equal((0, "Promoted"), (other.FailedSubjectsCount, other.ComputedResult));

        // El docente del módulo registra el completivo y el boletín final lo muestra sin tocar la nota aprobada.
        var recoveries = $"/api/tenant/courses/{t.A.SectionId}/subjects/{t.Class.SubjectId}/recoveries";
        Assert.Contains((await GetAsync<TechnicalClassDetailDto>(client, t.Teacher, $"/api/tenant/courses/technical-classes/{t.Class.Id}")).Sections, x => x.SectionId == t.A.SectionId);
        var recovery = await GetAsync<CourseSubjectRecoveryDto>(client, t.Teacher, recoveries);
        Assert.Equal((true, t.A.Id), (recovery.CanManage, Assert.Single(recovery.Rows).EnrollmentId));
        using (var saved = await EvaluationScenario.SendAsync(client, t.Teacher, HttpMethod.Put, $"{recoveries}/{t.A.Id}", new { completiveScore = 80m }))
            Assert.True(saved.IsSuccessStatusCode, await saved.Content.ReadAsStringAsync());
        var recovered = await DocumentAsync(client, director, t.A.Id, "FINAL");
        var module = Assert.Single(recovered.TechnicalSubjects);
        Assert.Equal(("Redes I", 60m), (module.SubjectName, module.Final));
        Assert.Equal(new ReportCardRecoveryDto("Recovered", new ReportCardExamDto(30m, 80m, 40m, 70m), null), module.Recovery);
        Assert.All(recovered.Subjects, x => Assert.Null(x.Recovery));
        Assert.Equal("Ready", (await GetAsync<ReportCardSectionWorkspaceDto>(client, director, $"{Cards}/sections/{t.A.SectionId}")).Periods.Single(x => x.PeriodCode == "FINAL").Status);
    }

    [Fact]
    public async Task Recovery_TechnicalTeacherOnlyReachesTheirOwnTrack_WhenTwoTracksShareAModule()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var s = await PrepareResultsAsync(scenario, client);
        var (t, director) = (s.T, s.T.School.Director);

        // Contabilidad también cursa Redes I, con otro docente.
        var grade = (await GetAsync<List<SchoolSectionDto>>(client, director, "/api/tenant/academic/sections")).Single(x => x.Id == t.A.SectionId).GradeLevelId;
        using (var plan = await EvaluationScenario.SendAsync(client, director, HttpMethod.Put, $"/api/tenant/technical-tracks/{t.OtherTrackId}/grade-levels/{grade}/subjects",
                   new UpdateTechnicalPlanRequest([s.Accounting.SubjectId, t.Class.SubjectId])))
            Assert.True(plan.IsSuccessStatusCode, await plan.Content.ReadAsStringAsync());
        var colleague = new EvaluationScenario.Actor($"colleague-{Guid.NewGuid():N}", $"colleague-{Guid.NewGuid():N}@example.test", director.Host);
        var language = await EvaluationScenario.PostAsync<SubjectDto>(client, director, "/api/tenant/academic/subjects",
            new CreateSubjectRequest($"LEN-{Guid.NewGuid():N}"[..12], "Lengua Española"));
        var elsewhere = await scenario.AssignTeacherAsync(client, t.School, colleague, language.Id);
        await TeacherAssignmentTestData.KeepOnlyTeacherRoleAsync(scenario.Services, t.School.TenantId, elsewhere.TeacherMembershipId);
        var shared = await EvaluationScenario.PostAsync<TeacherAssignmentDto>(client, director, "/api/tenant/technical-tracks/teacher-assignments",
            new AssignTechnicalTeacherRequest(t.School.YearId, grade, t.OtherTrackId, t.Class.SubjectId, elsewhere.TeacherMembershipId));
        foreach (var period in GradingWorkflowRules.Periods)
        {
            await PublishAsync(client, s, t.Class, period, (t.A.Id, 60), (t.C.Id, 75));
            await PublishAsync(client, s, shared, period, colleague, (t.OtherTrack.Id, 50));
        }

        await ReinscriptionsIntegrationTests.CreateNextYearAsync(client, t.School);
        var path = $"/api/tenant/courses/{t.A.SectionId}/subjects/{t.Class.SubjectId}/recoveries";
        var mine = await GetAsync<CourseSubjectRecoveryDto>(client, t.Teacher, path);
        Assert.Equal(t.A.Id, Assert.Single(mine.Rows).EnrollmentId);
        var theirs = await GetAsync<CourseSubjectRecoveryDto>(client, colleague, path);
        Assert.Equal(t.OtherTrack.Id, Assert.Single(theirs.Rows).EnrollmentId);
        await AssertProblemAsync(client, colleague, HttpMethod.Put, $"{path}/{t.A.Id}", new { completiveScore = 90m }, HttpStatusCode.NotFound, "Recovery.EnrollmentNotFound");
        using (var saved = await EvaluationScenario.SendAsync(client, colleague, HttpMethod.Put, $"{path}/{t.OtherTrack.Id}", new { completiveScore = 90m }))
            Assert.True(saved.IsSuccessStatusCode, await saved.Content.ReadAsStringAsync());

        // Con el módulo apagado, la clase técnica deja de dar acceso.
        await SetModulesAsync(client, t.School.TenantId, WithoutTechnical);
        await AssertProblemAsync(client, colleague, HttpMethod.Get, path, null, HttpStatusCode.NotFound, "Course.NotFound");
    }

    [Fact]
    public async Task Observations_AreIsolatedBetweenSchools_AndOnlyTheTutorWritesThemInTheDatabase()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var mine = await PrepareResultsAsync(scenario, client);
        var other = await PrepareResultsAsync(scenario, client);
        foreach (var s in new[] { mine, other })
        {
            using var saved = await EvaluationScenario.SendAsync(client, s.Tutor, HttpMethod.Put, $"{Cards}/enrollments/{s.T.A.Id}/observation",
                new SaveReportCardObservationRequest("P1", "Observación privada"));
            Assert.Equal(HttpStatusCode.NoContent, saved.StatusCode);
            await PublishAsync(client, s, s.Math, "P1", (s.T.A.Id, 80), (s.T.OtherTrack.Id, 90));
        }
        foreach (var actor in new[] { other.T.School.Director, other.Tutor })
        {
            await AssertProblemAsync(client, actor, HttpMethod.Get, $"{Cards}/sections/{mine.T.A.SectionId}", null, HttpStatusCode.NotFound, "ReportCard.SectionNotFound");
            await AssertProblemAsync(client, actor, HttpMethod.Get, DocumentPath(mine.T.A.Id, "P1"), null, HttpStatusCode.NotFound, "Enrollment.NotFound");
        }

        await using var connection = new NpgsqlConnection(fixture.AppRoleConnectionString);
        await connection.OpenAsync();
        var (tenant, foreignTenant) = (mine.T.School.TenantId, other.T.School.TenantId);
        const string All = "SELECT count(*) FROM report_card_observations";
        Assert.Equal(1L, await ScalarAsync(tenant, mine.Tutor, All));
        Assert.Equal(1L, await ScalarAsync(tenant, mine.T.School.Director, All));
        Assert.Equal(0L, await ScalarAsync(tenant, mine.T.Teacher, All));
        Assert.Equal(0L, await ScalarAsync(tenant, other.T.School.Director, All));
        Assert.Equal(0L, await ScalarAsync(foreignTenant, mine.Tutor, All));
        Assert.Equal(0L, await ScalarAsync(tenant, mine.Tutor, $"{All} WHERE tenant_id = '{foreignTenant}'"));

        // Las notas publicadas: la dirección lee las de su colegio y nunca las de otro.
        const string Scores = "SELECT count(*) FROM published_grade_scores";
        Assert.Equal(2L, await ScalarAsync(tenant, mine.T.School.Director, Scores));
        Assert.Equal(0L, await ScalarAsync(tenant, mine.T.School.Director, $"{Scores} WHERE tenant_id = '{foreignTenant}'"));
        foreach (var table in new[] { "published_grade_scores", "report_card_snapshots", "section_final_reviews", "grade_entries" })
            Assert.Equal(0L, await ScalarAsync(tenant, other.T.School.Director, $"SELECT count(*) FROM {table}"));
        Assert.Equal(0L, await ScalarAsync(tenant, mine.T.School.Director, "SELECT count(*) FROM grade_entries"));

        // Ni la dirección ni otro docente pueden escribirla saltándose la aplicación.
        const string Update = "WITH changed AS (UPDATE report_card_observations SET text = 'x' RETURNING 1) SELECT count(*) FROM changed";
        Assert.Equal(0L, await ScalarAsync(tenant, mine.T.School.Director, Update));
        Assert.Equal(0L, await ScalarAsync(tenant, mine.T.Teacher, Update));
        var insert = $"""
            WITH added AS (INSERT INTO report_card_observations(id, tenant_id, enrollment_id, period_code, text, author_membership_id, created_at_utc)
            SELECT gen_random_uuid(), m.tenant_id, '{mine.T.A.Id}', 'P2', 'x', m.id, now() FROM tenant_memberships m JOIN users u ON u.id = m.user_id
            WHERE m.tenant_id = '{tenant}' AND u.id = app_current_user_id() RETURNING 1) SELECT count(*) FROM added
            """;
        Assert.Equal(1L, await ScalarAsync(tenant, mine.Tutor, insert));
        foreach (var actor in new[] { mine.T.School.Director, mine.T.Teacher })
        {
            var denied = await Assert.ThrowsAsync<PostgresException>(() => ScalarAsync(tenant, actor, insert));
            Assert.Equal(PostgresErrorCodes.InsufficientPrivilege, denied.SqlState);
        }

        async Task<long> ScalarAsync(Guid tenantId, EvaluationScenario.Actor actor, string sql)
        {
            await using var userQuery = new NpgsqlCommand("SELECT id FROM users WHERE email = @email", connection);
            userQuery.Parameters.AddWithValue("email", actor.Email);
            var user = (Guid)(await userQuery.ExecuteScalarAsync())!;
            await using var transaction = await connection.BeginTransactionAsync();
            await using var context = new NpgsqlCommand("SELECT set_config('app.execution_mode','tenant',true),set_config('app.current_tenant_id',@tenant,true),set_config('app.current_user_id',@user,true)", connection, transaction);
            context.Parameters.AddWithValue("tenant", tenantId.ToString());
            context.Parameters.AddWithValue("user", user.ToString());
            await context.ExecuteNonQueryAsync();
            await using var command = new NpgsqlCommand(sql, connection, transaction);
            return (long)(await command.ExecuteScalarAsync())!;
        }
    }

    /// <summary>Sección A con Matemáticas y dos técnicas; el tutor es docente de otra sección y la dirección no imparte clases.</summary>
    private sealed record Results(Prepared T, EvaluationScenario.Actor Tutor, Guid PolicyId, TeacherAssignmentDto Math, TeacherAssignmentDto Accounting);

    private static async Task<Results> PrepareResultsAsync(EvaluationScenario scenario, HttpClient client)
    {
        var t = await PrepareAsync(scenario, client);
        var director = t.School.Director;
        var policy = await EvaluationScenario.CreatePolicyAsync(client, t.School);
        var tutor = new EvaluationScenario.Actor($"tutor-{Guid.NewGuid():N}", $"tutor-{Guid.NewGuid():N}@example.test", director.Host);
        var elsewhere = await scenario.AssignTeacherAsync(client, t.School, tutor);
        await TeacherAssignmentTestData.KeepOnlyTeacherRoleAsync(scenario.Services, t.School.TenantId, elsewhere.TeacherMembershipId);
        using (var appointed = await EvaluationScenario.SendAsync(client, director, HttpMethod.Put, $"/api/tenant/academic/sections/{t.A.SectionId}/tutor",
                   new AssignSectionTutorRequest(elsewhere.TeacherMembershipId)))
            Assert.True(appointed.IsSuccessStatusCode, await appointed.Content.ReadAsStringAsync());
        var grade = (await GetAsync<List<SchoolSectionDto>>(client, director, "/api/tenant/academic/sections")).Single(x => x.Id == t.A.SectionId).GradeLevelId;
        var accounting = (await GetAsync<List<SubjectDto>>(client, director, "/api/tenant/academic/subjects")).Single(x => x.Name == "Contabilidad I");
        return new Results(t, tutor, policy.Id,
            await EvaluationScenario.PostAsync<TeacherAssignmentDto>(client, director, "/api/tenant/academic/teacher-assignments",
                new AssignTeacherRequest(t.A.SectionId, t.School.SubjectId, t.Class.TeacherMembershipId)),
            await EvaluationScenario.PostAsync<TeacherAssignmentDto>(client, director, "/api/tenant/technical-tracks/teacher-assignments",
                new AssignTechnicalTeacherRequest(t.School.YearId, grade, t.OtherTrackId, accounting.Id, t.Class.TeacherMembershipId)));
    }

    private static Task PublishAsync(HttpClient client, Results s, TeacherAssignmentDto item, string period, params (Guid Enrollment, decimal Score)[] grades) =>
        PublishAsync(client, s, item, period, s.T.Teacher, grades);

    private static async Task PublishAsync(HttpClient client, Results s, TeacherAssignmentDto item, string period, EvaluationScenario.Actor teacher, params (Guid Enrollment, decimal Score)[] grades)
    {
        await EvaluationScenario.PostAsync<GradesBatchRecordResultDto>(client, teacher, "/api/tenant/grading/entries/batch", new RecordSectionGradesBatchRequest(
            item.SectionId, item.SubjectId, s.PolicyId, period, grades.Select(g => new StudentGradeItemRequest(g.Enrollment, g.Score)).ToList(), item.Id), HttpStatusCode.OK);
        await EvaluationScenario.PostAsync<PeriodPublicationDto>(client, teacher, $"/api/tenant/grading/courses/{item.Id}/periods/{period}/publish",
            new PublishGradePeriodRequest(s.PolicyId), HttpStatusCode.OK);
    }

    private static string DocumentPath(Guid enrollmentId, string period) => $"{Cards}/enrollments/{enrollmentId}/document?periodCode={period}";

    private static Task<ReportCardDocumentDto> DocumentAsync(HttpClient client, EvaluationScenario.Actor actor, Guid enrollmentId, string period) =>
        GetAsync<ReportCardDocumentDto>(client, actor, DocumentPath(enrollmentId, period));

    private static (string, decimal?, bool) Row(ReportCardRowDto row) => (row.SubjectName, row.P1, row.IsPassing);
}

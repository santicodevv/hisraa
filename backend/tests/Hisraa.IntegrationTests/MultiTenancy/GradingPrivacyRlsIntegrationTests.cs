using System.Net.Http.Json;
using Hisraa.Api.Contracts;
using Hisraa.IntegrationTests.Evaluation;
using Hisraa.IntegrationTests.Infrastructure;
using Hisraa.Modules.Modules.Academic.Contracts;
using Npgsql;

namespace Hisraa.IntegrationTests.MultiTenancy;

public sealed class GradingPrivacyRlsIntegrationTests(PostgresIntegrationDatabaseFixture fixture)
    : IClassFixture<PostgresIntegrationDatabaseFixture>
{
    [Fact]
    public async Task Rls_KeepsDraftsPrivate_AndReleasesEachCompletePeriodToTheCurrentTutor()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var foreignSchool = await scenario.CreateSchoolAsync(client);
        var firstAssignment = await scenario.AssignTeacherAsync(client, school);
        var otherTeacher = new EvaluationScenario.Actor($"teacher-{Guid.NewGuid():N}", $"teacher-{Guid.NewGuid():N}@example.test", school.Director.Host);
        var otherSubject = await EvaluationScenario.PostAsync<SubjectDto>(client, school.Director, "/api/tenant/academic/subjects",
            new CreateSubjectRequest("LEN", "Lengua Española"));
        var secondAssignment = await scenario.AssignTeacherAsync(client, school, otherTeacher, otherSubject.Id);
        // Solo docente: un rol administrativo ya vería las notas publicadas de todo el colegio.
        await TeacherAssignmentTestData.KeepOnlyTeacherRoleAsync(scenario.Services, school.TenantId, secondAssignment.TeacherMembershipId);
        var firstUser = await UserAsync(school.Director.Email);
        var secondUser = await UserAsync(otherTeacher.Email);
        var firstMembership = firstAssignment.TeacherMembershipId;
        var secondMembership = secondAssignment.TeacherMembershipId;
        var policy = Guid.NewGuid();
        var firstGrade = Guid.NewGuid();
        var secondGrade = Guid.NewGuid();

        await AsAsync(school.TenantId, firstUser, async (connection, transaction) =>
        {
            await ExecuteAsync(connection, transaction, """
                INSERT INTO evaluation_policy_versions(id, tenant_id, academic_year_id, policy_code, version_number, name, rules_specification_json, is_validated_with_pilot_school, created_at_utc)
                VALUES (@policy, @tenant, @year, 'FOUR-PERIODS', 1, 'Política de evaluación', '{"EnabledPeriods":["P1","P2","P3","P4"],"FinalCalculation":"FourPeriodArithmeticMean"}', false, now());
                INSERT INTO section_tutor_assignments(id, tenant_id, section_id, tutor_membership_id, revision_number, created_at_utc)
                VALUES (@tutor, @tenant, @section, @membership, 1, now());
                """, ("policy", policy), ("tenant", school.TenantId), ("year", school.YearId),
                ("tutor", Guid.NewGuid()), ("section", school.SectionId), ("membership", firstMembership));
            return 0;
        });
        await InsertGradeAsync(school.TenantId, firstUser, firstGrade, firstAssignment, school.EnrollmentId, policy);
        await InsertGradeAsync(school.TenantId, secondUser, secondGrade, secondAssignment, school.EnrollmentId, policy);
        await AsAsync(school.TenantId, firstUser, async (connection, transaction) =>
        {
            await ExecuteAsync(connection, transaction, """
                INSERT INTO audit_logs(id, tenant_id, actor_user_id, actor_access_type, action, resource_type, resource_id, summary, metadata_json, created_at_utc)
                VALUES (@audit, @tenant, @user, 'Member', 'grading.entry_approved', 'GradeEntry', @entry, 'Calificación histórica 99', '{}', now());
                """, ("audit", Guid.NewGuid()), ("tenant", school.TenantId), ("user", firstUser), ("entry", firstGrade.ToString()));
            return 0;
        });

        Assert.Equal(1, await CountAsync(school.TenantId, firstUser, "grade_entries"));
        Assert.Equal(1, await CountAsync(school.TenantId, secondUser, "grade_entries"));
        Assert.Equal(0, await CountAsync(school.TenantId, secondUser, "audit_logs", "action = 'grading.entry_approved'"));
        Assert.Equal(1, await CountAsync(school.TenantId, firstUser, "audit_logs", "action = 'grading.entry_approved'"));
        Assert.Equal(0, await CountAsync(school.TenantId, Guid.Empty, "grade_entries", mode: "platform"));
        Assert.Equal(0, await CountAsync(school.TenantId, Guid.Empty, "audit_logs", "action = 'grading.entry_approved'", "platform"));
        Assert.Equal(0, await CountAsync(foreignSchool.TenantId, firstUser, "grade_entries"));

        foreach (var period in new[] { "P1", "P2", "P3", "P4" })
            await PublishAsync(school.TenantId, firstUser, firstAssignment, school.EnrollmentId, policy, period);
        Assert.Equal(4, await CountAsync(school.TenantId, firstUser, "published_grade_scores"));
        foreach (var period in new[] { "P1", "P2", "P3" })
            await PublishAsync(school.TenantId, secondUser, secondAssignment, school.EnrollmentId, policy, period);
        // La dirección, también tutora, suma los tres períodos del otro docente; ese docente solo ve lo suyo.
        Assert.Equal(7, await CountAsync(school.TenantId, firstUser, "published_grade_scores"));
        Assert.Equal(3, await CountAsync(school.TenantId, secondUser, "published_grade_scores"));
        Assert.False(await ReadyAsync(school.TenantId, firstUser, school.SectionId, policy));

        await PublishAsync(school.TenantId, secondUser, secondAssignment, school.EnrollmentId, policy, "P4");
        Assert.True(await ReadyAsync(school.TenantId, firstUser, school.SectionId, policy));
        Assert.Equal(8, await CountAsync(school.TenantId, firstUser, "published_grade_scores"));
        Assert.Equal(4, await CountAsync(school.TenantId, secondUser, "published_grade_scores"));
        Assert.Equal(1, await CountAsync(school.TenantId, firstUser, "grade_entries"));
        Assert.Equal(0, await CountAsync(school.TenantId, secondUser, "audit_logs", "action = 'grading.entry_approved'"));
        Assert.Equal(0, await CountAsync(foreignSchool.TenantId, firstUser, "published_grade_scores"));
        Assert.Equal(0, await CountAsync(school.TenantId, firstUser, "published_grade_scores", mode: "platform"));

        var overwrite = await Assert.ThrowsAsync<PostgresException>(() => AsAsync(school.TenantId, firstUser, async (connection, transaction) =>
        {
            await ExecuteAsync(connection, transaction, "UPDATE grade_entries SET numeric_score = 99 WHERE id = @grade", ("grade", firstGrade));
            return 0;
        }));
        Assert.Equal("23514", overwrite.SqlState);
        var append = await Assert.ThrowsAsync<PostgresException>(() => AsAsync(school.TenantId, firstUser, async (connection, transaction) =>
        {
            await ExecuteAsync(connection, transaction, """
                INSERT INTO published_grade_scores(id, tenant_id, publication_id, enrollment_id, numeric_score, created_at_utc)
                SELECT @id, p.tenant_id, p.id, @enrollment, 99, now() FROM grade_period_publications p
                WHERE p.teacher_assignment_id = @assignment AND p.period_code = 'P1' AND p.is_current;
                """, ("id", Guid.NewGuid()), ("enrollment", school.EnrollmentId), ("assignment", firstAssignment.Id));
            return 0;
        }));
        Assert.Equal("42501", append.SqlState);

        await AsAsync(school.TenantId, firstUser, async (connection, transaction) =>
        {
            await ExecuteAsync(connection, transaction, """
                UPDATE section_tutor_assignments SET tutor_membership_id = @membership, revision_number = revision_number + 1
                WHERE tenant_id = @tenant AND section_id = @section;
                """, ("membership", secondMembership), ("tenant", school.TenantId), ("section", school.SectionId));
            return 0;
        });
        // La dirección ya no es tutora y conserva su acceso administrativo; el docente gana el de su sección.
        Assert.Equal(8, await CountAsync(school.TenantId, firstUser, "published_grade_scores"));
        Assert.Equal(8, await CountAsync(school.TenantId, secondUser, "published_grade_scores"));

        await AsAsync(school.TenantId, firstUser, async (connection, transaction) =>
        {
            await ExecuteAsync(connection, transaction, """
                UPDATE student_enrollments SET status = 'Withdrawn' WHERE tenant_id = @tenant AND id = @enrollment;
                """, ("tenant", school.TenantId), ("enrollment", school.EnrollmentId));
            return 0;
        });
        Assert.False(await ReadyAsync(school.TenantId, secondUser, school.SectionId, policy));
        // Retirar al estudiante bloquea la final, pero el tutor conserva lo ya publicado de su sección.
        Assert.Equal(8, await CountAsync(school.TenantId, secondUser, "published_grade_scores"));
    }

    [Fact]
    public async Task Rls_RejectsForgedAuthorCrossTenantAndIncompletePublication_WithoutBypassingRowSecurity()
    {
        await using var scenario = new EvaluationScenario(fixture);
        using var client = scenario.CreateClient();
        var school = await scenario.CreateSchoolAsync(client);
        var assignment = await scenario.AssignTeacherAsync(client, school);
        var user = await UserAsync(school.Director.Email);
        var policy = Guid.NewGuid();
        await AsAsync(school.TenantId, user, async (connection, transaction) =>
        {
            await ExecuteAsync(connection, transaction, """
                INSERT INTO evaluation_policy_versions(id, tenant_id, academic_year_id, policy_code, version_number, name, rules_specification_json, is_validated_with_pilot_school, created_at_utc)
                VALUES (@policy, @tenant, @year, 'FOUR-PERIODS', 1, 'Política de evaluación', '{"EnabledPeriods":["P1","P2","P3","P4"],"FinalCalculation":"FourPeriodArithmeticMean"}', false, now());
                """, ("policy", policy), ("tenant", school.TenantId), ("year", school.YearId));
            return 0;
        });
        var incomplete = await Assert.ThrowsAsync<PostgresException>(() => PublishAsync(school.TenantId, user,
            assignment, school.EnrollmentId, policy, "P1", false));
        Assert.Equal("23514", incomplete.SqlState);
        Assert.Equal(0, await CountAsync(school.TenantId, user, "grade_period_publications"));

        var forged = await Assert.ThrowsAsync<PostgresException>(() => InsertGradeAsync(school.TenantId, Guid.NewGuid(),
            Guid.NewGuid(), assignment, school.EnrollmentId, policy));
        Assert.Equal("42501", forged.SqlState);
        var crossTenant = await Assert.ThrowsAsync<PostgresException>(() => AsAsync(school.TenantId, user, async (connection, transaction) =>
        {
            await ExecuteAsync(connection, transaction, """
                INSERT INTO section_tutor_assignments(id, tenant_id, section_id, tutor_membership_id, revision_number, created_at_utc)
                VALUES (@id, @foreign, @section, @membership, 1, now());
                """, ("id", Guid.NewGuid()), ("foreign", Guid.NewGuid()), ("section", school.SectionId), ("membership", assignment.TeacherMembershipId));
            return 0;
        }));
        Assert.Equal("42501", crossTenant.SqlState);
        await AsAsync(school.TenantId, user, async (connection, transaction) =>
        {
            await using var check = new NpgsqlCommand("SELECT current_user = 'hisraa_app' AND NOT rolbypassrls AND NOT rolsuper FROM pg_roles WHERE rolname = current_user", connection, transaction);
            Assert.True((bool)(await check.ExecuteScalarAsync())!);
            await using var policies = new NpgsqlCommand("""
                SELECT count(*) FROM pg_class WHERE relname IN
                    ('grade_entries', 'report_card_snapshots', 'section_tutor_assignments', 'grade_period_publications', 'published_grade_scores', 'section_final_reviews')
                    AND relrowsecurity AND relforcerowsecurity;
                """, connection, transaction);
            Assert.Equal(6L, await policies.ExecuteScalarAsync());
            return 0;
        });
    }

    private async Task InsertGradeAsync(Guid tenant, Guid user, Guid id, TeacherAssignmentDto assignment, Guid enrollment, Guid policy)
    {
        await AsAsync(tenant, user, async (connection, transaction) =>
        {
            await ExecuteAsync(connection, transaction, """
                INSERT INTO grade_entries(id, tenant_id, teacher_assignment_id, enrollment_id, subject_id, evaluation_policy_version_id, period_code, numeric_score, status, recorded_by_membership_id, created_at_utc)
                VALUES (@id, @tenant, @assignment, @enrollment, @subject, @policy, 'P1', 86, 'Draft', @membership, now());
                """, ("id", id), ("tenant", tenant), ("assignment", assignment.Id), ("enrollment", enrollment),
                ("subject", assignment.SubjectId), ("policy", policy), ("membership", assignment.TeacherMembershipId));
            return 0;
        });
    }

    private async Task PublishAsync(Guid tenant, Guid user, TeacherAssignmentDto assignment, Guid enrollment, Guid policy, string period, bool includeScore = true)
    {
        await AsAsync(tenant, user, async (connection, transaction) =>
        {
            var publication = Guid.NewGuid();
            await ExecuteAsync(connection, transaction, "SAVEPOINT grading_publication_save");
            await ExecuteAsync(connection, transaction, """
                INSERT INTO grade_period_publications(id, tenant_id, teacher_assignment_id, section_id, academic_year_id, evaluation_policy_version_id,
                    period_code, version_number, published_by_membership_id, published_at_utc, is_current, roster_fingerprint, enrollment_count, created_at_utc)
                VALUES (@publication, @tenant, @assignment, @section, @year, @policy, @period, 1, @membership, now(), true,
                    public.app_grading_roster_fingerprint(@tenant, @section), 1, now());
                """, ("publication", publication), ("tenant", tenant), ("assignment", assignment.Id), ("section", assignment.SectionId!.Value),
                ("year", assignment.AcademicYearId), ("policy", policy), ("period", period), ("membership", assignment.TeacherMembershipId));
            if (includeScore)
                await ExecuteAsync(connection, transaction, """
                    INSERT INTO published_grade_scores(id, tenant_id, publication_id, enrollment_id, numeric_score, created_at_utc)
                    VALUES (@id, @tenant, @publication, @enrollment, 86, now());
                    """, ("id", Guid.NewGuid()), ("tenant", tenant), ("publication", publication), ("enrollment", enrollment));
            await ExecuteAsync(connection, transaction, "RELEASE SAVEPOINT grading_publication_save");
            return 0;
        });
    }

    private Task<bool> ReadyAsync(Guid tenant, Guid user, Guid section, Guid policy) => AsAsync(tenant, user, async (connection, transaction) =>
    {
        await using var command = new NpgsqlCommand("SELECT public.app_grading_can_review(@tenant, @section, @policy)", connection, transaction);
        command.Parameters.AddWithValue("tenant", tenant);
        command.Parameters.AddWithValue("section", section);
        command.Parameters.AddWithValue("policy", policy);
        return (bool)(await command.ExecuteScalarAsync())!;
    });

    private async Task<Guid> UserAsync(string email)
    {
        await using var connection = new NpgsqlConnection(fixture.AppRoleConnectionString);
        await connection.OpenAsync();
        await using var command = new NpgsqlCommand("SELECT id FROM users WHERE email = @email", connection);
        command.Parameters.AddWithValue("email", email);
        return (Guid)(await command.ExecuteScalarAsync())!;
    }

    private Task<int> CountAsync(Guid tenant, Guid user, string table, string predicate = "true", string mode = "tenant") =>
        AsAsync(tenant, user, async (connection, transaction) =>
        {
            await using var command = new NpgsqlCommand($"SELECT count(*) FROM {table} WHERE {predicate}", connection, transaction);
            return checked((int)(long)(await command.ExecuteScalarAsync())!);
        }, mode);

    private async Task<T> AsAsync<T>(Guid tenant, Guid user, Func<NpgsqlConnection, NpgsqlTransaction, Task<T>> action, string mode = "tenant")
    {
        await using var connection = new NpgsqlConnection(fixture.AppRoleConnectionString);
        await connection.OpenAsync();
        await using var transaction = await connection.BeginTransactionAsync();
        await ExecuteAsync(connection, transaction, """
            SELECT set_config('app.current_tenant_id', @tenant, true), set_config('app.current_user_id', @user, true), set_config('app.execution_mode', @mode, true);
            """, ("tenant", tenant.ToString()), ("user", user.ToString()), ("mode", mode));
        var result = await action(connection, transaction);
        await transaction.CommitAsync();
        return result;
    }

    private static async Task ExecuteAsync(NpgsqlConnection connection, NpgsqlTransaction transaction, string sql, params (string Name, object Value)[] parameters)
    {
        await using var command = new NpgsqlCommand(sql, connection, transaction);
        foreach (var (name, value) in parameters) command.Parameters.AddWithValue(name, value);
        await command.ExecuteNonQueryAsync();
    }
}

using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Hisraa.Modules.Common.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddPendingExamAttempts : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "pending_exam_attempts",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    source_enrollment_id = table.Column<Guid>(type: "uuid", nullable: false),
                    subject_id = table.Column<Guid>(type: "uuid", nullable: false),
                    number = table.Column<int>(type: "integer", nullable: false),
                    score = table.Column<decimal>(type: "numeric(5,2)", precision: 5, scale: 2, nullable: true),
                    recorded_by_user_id = table.Column<Guid>(type: "uuid", nullable: true),
                    recorded_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    granted_by_user_id = table.Column<Guid>(type: "uuid", nullable: true),
                    grant_reason = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: true),
                    created_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    updated_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    tenant_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_pending_exam_attempts", x => x.id);
                    table.CheckConstraint("ck_pending_exam_attempts_number", "number >= 1");
                    table.CheckConstraint("ck_pending_exam_attempts_retry_reason", "number = 1 OR (granted_by_user_id IS NOT NULL AND grant_reason IS NOT NULL)");
                    table.CheckConstraint("ck_pending_exam_attempts_score", "score IS NULL OR score BETWEEN 0 AND 100");
                    table.ForeignKey(
                        name: "FK_pending_exam_attempts_student_enrollments_tenant_id_source_~",
                        columns: x => new { x.tenant_id, x.source_enrollment_id },
                        principalTable: "student_enrollments",
                        principalColumns: new[] { "tenant_id", "id" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_pending_exam_attempts_subjects_tenant_id_subject_id",
                        columns: x => new { x.tenant_id, x.subject_id },
                        principalTable: "subjects",
                        principalColumns: new[] { "tenant_id", "id" },
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_pending_exam_attempts_tenant_id_subject_id",
                table: "pending_exam_attempts",
                columns: new[] { "tenant_id", "subject_id" });

            migrationBuilder.CreateIndex(
                name: "ux_pending_exam_attempts_tenant_enrollment_subject_number",
                table: "pending_exam_attempts",
                columns: new[] { "tenant_id", "source_enrollment_id", "subject_id", "number" },
                unique: true);

            migrationBuilder.Sql(PostgresRlsPolicySql.BuildPendingExamAttemptsUpSql());

            // La nota única que ya existía pasa a ser el intento 1, colegio por colegio para respetar RLS.
            migrationBuilder.Sql("""
                DO $$
                DECLARE school_id uuid;
                BEGIN
                    FOR school_id IN SELECT id FROM public.institutions LOOP
                        PERFORM set_config('app.execution_mode', 'tenant', true);
                        PERFORM set_config('app.current_tenant_id', school_id::text, true);
                        INSERT INTO public.pending_exam_attempts
                            (id, tenant_id, source_enrollment_id, subject_id, number, score, recorded_by_user_id, recorded_at, created_at_utc)
                        SELECT gen_random_uuid(), r.tenant_id, r.enrollment_id, r.subject_id, 1, r.pending_exam_score,
                               r.recorded_by_user_id, COALESCE(r.updated_at_utc, r.created_at_utc), COALESCE(r.updated_at_utc, r.created_at_utc)
                        FROM public.subject_recoveries r
                        WHERE r.tenant_id = school_id AND r.pending_exam_score IS NOT NULL
                        ON CONFLICT DO NOTHING;
                    END LOOP;
                    PERFORM set_config('app.execution_mode', 'none', true);
                    PERFORM set_config('app.current_tenant_id', '', true);
                END
                $$;
                """);

            migrationBuilder.DropCheckConstraint(
                name: "ck_subject_recoveries_scores",
                table: "subject_recoveries");

            migrationBuilder.DropColumn(
                name: "pending_exam_score",
                table: "subject_recoveries");

            migrationBuilder.AddCheckConstraint(
                name: "ck_subject_recoveries_scores",
                table: "subject_recoveries",
                sql: "(completive_score IS NULL OR completive_score BETWEEN 0 AND 100) AND (extraordinary_score IS NULL OR extraordinary_score BETWEEN 0 AND 100) AND (extraordinary_score IS NULL OR completive_score IS NOT NULL)");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "ck_subject_recoveries_scores",
                table: "subject_recoveries");

            migrationBuilder.AddColumn<decimal>(
                name: "pending_exam_score",
                table: "subject_recoveries",
                type: "numeric(5,2)",
                precision: 5,
                scale: 2,
                nullable: true);

            migrationBuilder.AddCheckConstraint(
                name: "ck_subject_recoveries_scores",
                table: "subject_recoveries",
                sql: "(completive_score IS NULL OR completive_score BETWEEN 0 AND 100) AND (extraordinary_score IS NULL OR extraordinary_score BETWEEN 0 AND 100) AND (extraordinary_score IS NULL OR completive_score IS NOT NULL) AND (pending_exam_score IS NULL OR pending_exam_score BETWEEN 0 AND 100)");

            // Vuelve a la nota única: la del último intento con nota.
            migrationBuilder.Sql("""
                DO $$
                DECLARE school_id uuid;
                BEGIN
                    FOR school_id IN SELECT id FROM public.institutions LOOP
                        PERFORM set_config('app.execution_mode', 'tenant', true);
                        PERFORM set_config('app.current_tenant_id', school_id::text, true);
                        UPDATE public.subject_recoveries r SET pending_exam_score = a.score
                        FROM (
                            SELECT DISTINCT ON (source_enrollment_id, subject_id) source_enrollment_id, subject_id, score
                            FROM public.pending_exam_attempts
                            WHERE tenant_id = school_id AND score IS NOT NULL
                            ORDER BY source_enrollment_id, subject_id, number DESC
                        ) a
                        WHERE r.tenant_id = school_id AND r.enrollment_id = a.source_enrollment_id AND r.subject_id = a.subject_id;
                    END LOOP;
                    PERFORM set_config('app.execution_mode', 'none', true);
                    PERFORM set_config('app.current_tenant_id', '', true);
                END
                $$;
                """);

            migrationBuilder.DropTable(
                name: "pending_exam_attempts");
        }
    }
}

using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Hisraa.Modules.Common.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddGradeLevelSubjects : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "grade_level_subjects",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    grade_level_id = table.Column<Guid>(type: "uuid", nullable: false),
                    subject_id = table.Column<Guid>(type: "uuid", nullable: false),
                    created_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    updated_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    tenant_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_grade_level_subjects", x => x.id);
                    table.UniqueConstraint("ak_grade_level_subjects_tenant_id", x => new { x.tenant_id, x.id });
                    table.ForeignKey(
                        name: "FK_grade_level_subjects_grade_levels_tenant_id_grade_level_id",
                        columns: x => new { x.tenant_id, x.grade_level_id },
                        principalTable: "grade_levels",
                        principalColumns: new[] { "tenant_id", "id" },
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_grade_level_subjects_subjects_tenant_id_subject_id",
                        columns: x => new { x.tenant_id, x.subject_id },
                        principalTable: "subjects",
                        principalColumns: new[] { "tenant_id", "id" },
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "ix_grade_level_subjects_tenant_subject",
                table: "grade_level_subjects",
                columns: new[] { "tenant_id", "subject_id" });

            migrationBuilder.CreateIndex(
                name: "ux_grade_level_subjects_tenant_grade_subject",
                table: "grade_level_subjects",
                columns: new[] { "tenant_id", "grade_level_id", "subject_id" },
                unique: true);

            migrationBuilder.Sql(PostgresRlsPolicySql.BuildGradeLevelSubjectsUpSql());

            // Plan inicial de cada grado: las materias que ya tienen docente en algún curso del grado,
            // colegio por colegio para respetar RLS.
            migrationBuilder.Sql("""
                DO $$
                DECLARE school_id uuid;
                BEGIN
                    FOR school_id IN SELECT id FROM public.institutions LOOP
                        PERFORM set_config('app.execution_mode', 'tenant', true);
                        PERFORM set_config('app.current_tenant_id', school_id::text, true);
                        INSERT INTO public.grade_level_subjects (id, tenant_id, grade_level_id, subject_id, created_at_utc)
                        SELECT gen_random_uuid(), plan.tenant_id, plan.grade_level_id, plan.subject_id, now()
                        FROM (
                            SELECT DISTINCT a.tenant_id, s.grade_level_id, a.subject_id
                            FROM public.teacher_assignments a
                            JOIN public.school_sections s ON s.tenant_id = a.tenant_id AND s.id = a.section_id
                            WHERE a.tenant_id = school_id
                        ) plan
                        ON CONFLICT DO NOTHING;
                    END LOOP;
                    PERFORM set_config('app.execution_mode', 'none', true);
                    PERFORM set_config('app.current_tenant_id', '', true);
                END
                $$;
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "grade_level_subjects");
        }
    }
}

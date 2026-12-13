using System;
using System.Collections.Generic;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Hisraa.Modules.Common.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddReinscriptionsAndPromotionRules : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "promotion_rules",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    repeat_threshold = table.Column<int>(type: "integer", nullable: false),
                    created_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    updated_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    tenant_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_promotion_rules", x => x.id);
                    table.CheckConstraint("ck_promotion_rules_threshold", "repeat_threshold BETWEEN 1 AND 20");
                });

            migrationBuilder.CreateTable(
                name: "student_reinscriptions",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    student_id = table.Column<Guid>(type: "uuid", nullable: false),
                    source_enrollment_id = table.Column<Guid>(type: "uuid", nullable: false),
                    target_academic_year_id = table.Column<Guid>(type: "uuid", nullable: false),
                    target_grade_level_id = table.Column<Guid>(type: "uuid", nullable: true),
                    status = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    computed_result = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    final_result = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    failed_subjects_count = table.Column<int>(type: "integer", nullable: false),
                    received_requirement_ids = table.Column<List<Guid>>(type: "uuid[]", nullable: false),
                    notes = table.Column<string>(type: "character varying(1000)", maxLength: 1000, nullable: true),
                    decided_by_user_id = table.Column<Guid>(type: "uuid", nullable: false),
                    created_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    updated_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    tenant_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_student_reinscriptions", x => x.id);
                    table.UniqueConstraint("ak_student_reinscriptions_tenant_id", x => new { x.tenant_id, x.id });
                    table.CheckConstraint("ck_student_reinscriptions_grade", "(status = 'Reinscribed' AND target_grade_level_id IS NOT NULL AND final_result <> 'Incomplete') OR (status = 'NotReturning' AND target_grade_level_id IS NULL)");
                    table.ForeignKey(
                        name: "FK_student_reinscriptions_academic_years_tenant_id_target_acad~",
                        columns: x => new { x.tenant_id, x.target_academic_year_id },
                        principalTable: "academic_years",
                        principalColumns: new[] { "tenant_id", "id" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_student_reinscriptions_grade_levels_tenant_id_target_grade_~",
                        columns: x => new { x.tenant_id, x.target_grade_level_id },
                        principalTable: "grade_levels",
                        principalColumns: new[] { "tenant_id", "id" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_student_reinscriptions_student_enrollments_tenant_id_source~",
                        columns: x => new { x.tenant_id, x.source_enrollment_id },
                        principalTable: "student_enrollments",
                        principalColumns: new[] { "tenant_id", "id" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_student_reinscriptions_students_tenant_id_student_id",
                        columns: x => new { x.tenant_id, x.student_id },
                        principalTable: "students",
                        principalColumns: new[] { "tenant_id", "id" },
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "ux_promotion_rules_tenant",
                table: "promotion_rules",
                column: "tenant_id",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_student_reinscriptions_tenant_id_student_id",
                table: "student_reinscriptions",
                columns: new[] { "tenant_id", "student_id" });

            migrationBuilder.CreateIndex(
                name: "IX_student_reinscriptions_tenant_id_target_grade_level_id",
                table: "student_reinscriptions",
                columns: new[] { "tenant_id", "target_grade_level_id" });

            migrationBuilder.CreateIndex(
                name: "ix_student_reinscriptions_tenant_target_status",
                table: "student_reinscriptions",
                columns: new[] { "tenant_id", "target_academic_year_id", "status" });

            migrationBuilder.CreateIndex(
                name: "ux_student_reinscriptions_tenant_source",
                table: "student_reinscriptions",
                columns: new[] { "tenant_id", "source_enrollment_id" },
                unique: true);

            migrationBuilder.Sql(PostgresRlsPolicySql.BuildReinscriptionsUpSql());
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "promotion_rules");

            migrationBuilder.DropTable(
                name: "student_reinscriptions");
        }
    }
}

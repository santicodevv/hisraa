using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Hisraa.Modules.Common.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddSubjectRecoveries : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "subject_recoveries",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    enrollment_id = table.Column<Guid>(type: "uuid", nullable: false),
                    subject_id = table.Column<Guid>(type: "uuid", nullable: false),
                    completive_score = table.Column<decimal>(type: "numeric(5,2)", precision: 5, scale: 2, nullable: true),
                    extraordinary_score = table.Column<decimal>(type: "numeric(5,2)", precision: 5, scale: 2, nullable: true),
                    recorded_by_user_id = table.Column<Guid>(type: "uuid", nullable: false),
                    created_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    updated_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    tenant_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_subject_recoveries", x => x.id);
                    table.CheckConstraint("ck_subject_recoveries_scores", "(completive_score IS NULL OR completive_score BETWEEN 0 AND 100) AND (extraordinary_score IS NULL OR extraordinary_score BETWEEN 0 AND 100) AND (extraordinary_score IS NULL OR completive_score IS NOT NULL)");
                    table.ForeignKey(
                        name: "FK_subject_recoveries_student_enrollments_tenant_id_enrollment~",
                        columns: x => new { x.tenant_id, x.enrollment_id },
                        principalTable: "student_enrollments",
                        principalColumns: new[] { "tenant_id", "id" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_subject_recoveries_subjects_tenant_id_subject_id",
                        columns: x => new { x.tenant_id, x.subject_id },
                        principalTable: "subjects",
                        principalColumns: new[] { "tenant_id", "id" },
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_subject_recoveries_tenant_id_subject_id",
                table: "subject_recoveries",
                columns: new[] { "tenant_id", "subject_id" });

            migrationBuilder.CreateIndex(
                name: "ux_subject_recoveries_tenant_enrollment_subject",
                table: "subject_recoveries",
                columns: new[] { "tenant_id", "enrollment_id", "subject_id" },
                unique: true);

            migrationBuilder.Sql(PostgresRlsPolicySql.BuildSubjectRecoveriesUpSql());
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "subject_recoveries");
        }
    }
}

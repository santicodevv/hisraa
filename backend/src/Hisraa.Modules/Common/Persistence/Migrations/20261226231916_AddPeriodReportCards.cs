using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Hisraa.Modules.Common.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddPeriodReportCards : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "report_card_observations",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    enrollment_id = table.Column<Guid>(type: "uuid", nullable: false),
                    period_code = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    text = table.Column<string>(type: "character varying(400)", maxLength: 400, nullable: false),
                    author_membership_id = table.Column<Guid>(type: "uuid", nullable: false),
                    created_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    updated_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    tenant_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_report_card_observations", x => x.id);
                    table.UniqueConstraint("ak_report_card_observations_tenant_id", x => new { x.tenant_id, x.id });
                    table.CheckConstraint("ck_report_card_observations_period", "period_code IN ('P1', 'P2', 'P3', 'P4', 'FINAL')");
                    table.ForeignKey(
                        name: "FK_report_card_observations_student_enrollments_tenant_id_enro~",
                        columns: x => new { x.tenant_id, x.enrollment_id },
                        principalTable: "student_enrollments",
                        principalColumns: new[] { "tenant_id", "id" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_report_card_observations_tenant_memberships_tenant_id_autho~",
                        columns: x => new { x.tenant_id, x.author_membership_id },
                        principalTable: "tenant_memberships",
                        principalColumns: new[] { "tenant_id", "id" },
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_report_card_observations_tenant_id_author_membership_id",
                table: "report_card_observations",
                columns: new[] { "tenant_id", "author_membership_id" });

            migrationBuilder.CreateIndex(
                name: "ux_report_card_observations_period",
                table: "report_card_observations",
                columns: new[] { "tenant_id", "enrollment_id", "period_code" },
                unique: true);

            migrationBuilder.Sql(PostgresRlsPolicySql.BuildPeriodReportCardsUpSql());
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(PostgresRlsPolicySql.BuildPeriodReportCardsDownSql());

            migrationBuilder.DropTable(
                name: "report_card_observations");
        }
    }
}

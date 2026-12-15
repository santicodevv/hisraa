using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Hisraa.Modules.Common.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddPromotionDecisions : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "is_technical",
                table: "subjects",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "allow_pending_subjects",
                table: "promotion_rules",
                type: "boolean",
                nullable: false,
                defaultValue: true);

            migrationBuilder.AddColumn<bool>(
                name: "technical_failure_repeats",
                table: "promotion_rules",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "use_special_evaluation",
                table: "promotion_rules",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.CreateTable(
                name: "promotion_decisions",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    student_enrollment_id = table.Column<Guid>(type: "uuid", nullable: false),
                    result = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    note = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true),
                    decided_by_user_id = table.Column<Guid>(type: "uuid", nullable: false),
                    decided_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    created_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    updated_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    tenant_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_promotion_decisions", x => x.id);
                    table.CheckConstraint("ck_promotion_decisions_result", "result IN ('Promoted', 'PromotedWithPending', 'SpecialEvaluation', 'Repeats')");
                    table.ForeignKey(
                        name: "FK_promotion_decisions_student_enrollments_tenant_id_student_e~",
                        columns: x => new { x.tenant_id, x.student_enrollment_id },
                        principalTable: "student_enrollments",
                        principalColumns: new[] { "tenant_id", "id" },
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "ux_promotion_decisions_tenant_enrollment",
                table: "promotion_decisions",
                columns: new[] { "tenant_id", "student_enrollment_id" },
                unique: true);

            migrationBuilder.Sql(PostgresRlsPolicySql.BuildPromotionDecisionsUpSql());
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "promotion_decisions");

            migrationBuilder.DropColumn(
                name: "is_technical",
                table: "subjects");

            migrationBuilder.DropColumn(
                name: "allow_pending_subjects",
                table: "promotion_rules");

            migrationBuilder.DropColumn(
                name: "technical_failure_repeats",
                table: "promotion_rules");

            migrationBuilder.DropColumn(
                name: "use_special_evaluation",
                table: "promotion_rules");
        }
    }
}

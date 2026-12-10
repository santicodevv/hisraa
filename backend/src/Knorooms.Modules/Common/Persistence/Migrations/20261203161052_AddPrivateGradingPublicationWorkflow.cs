using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Knorooms.Modules.Common.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddPrivateGradingPublicationWorkflow : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "final_review_id",
                table: "report_card_snapshots",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "teacher_assignment_id",
                table: "grade_entries",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "grade_period_publications",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    teacher_assignment_id = table.Column<Guid>(type: "uuid", nullable: false),
                    section_id = table.Column<Guid>(type: "uuid", nullable: false),
                    academic_year_id = table.Column<Guid>(type: "uuid", nullable: false),
                    evaluation_policy_version_id = table.Column<Guid>(type: "uuid", nullable: false),
                    period_code = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    version_number = table.Column<int>(type: "integer", nullable: false),
                    published_by_membership_id = table.Column<Guid>(type: "uuid", nullable: false),
                    published_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    is_current = table.Column<bool>(type: "boolean", nullable: false),
                    reopened_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    reopen_reason = table.Column<string>(type: "character varying(400)", maxLength: 400, nullable: true),
                    supersedes_publication_id = table.Column<Guid>(type: "uuid", nullable: true),
                    roster_fingerprint = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    enrollment_count = table.Column<int>(type: "integer", nullable: false),
                    created_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    updated_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    tenant_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_grade_period_publications", x => x.id);
                    table.UniqueConstraint("ak_grade_period_publications_tenant_id", x => new { x.tenant_id, x.id });
                    table.CheckConstraint("ck_grade_period_publications_period", "period_code IN ('P1', 'P2', 'P3', 'P4')");
                    table.CheckConstraint("ck_grade_period_publications_version", "version_number > 0 AND enrollment_count > 0");
                    table.ForeignKey(
                        name: "FK_grade_period_publications_academic_years_tenant_id_academic~",
                        columns: x => new { x.tenant_id, x.academic_year_id },
                        principalTable: "academic_years",
                        principalColumns: new[] { "tenant_id", "id" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_grade_period_publications_evaluation_policy_versions_tenant~",
                        columns: x => new { x.tenant_id, x.evaluation_policy_version_id },
                        principalTable: "evaluation_policy_versions",
                        principalColumns: new[] { "tenant_id", "id" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_grade_period_publications_grade_period_publications_tenant_~",
                        columns: x => new { x.tenant_id, x.supersedes_publication_id },
                        principalTable: "grade_period_publications",
                        principalColumns: new[] { "tenant_id", "id" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_grade_period_publications_school_sections_tenant_id_section~",
                        columns: x => new { x.tenant_id, x.section_id },
                        principalTable: "school_sections",
                        principalColumns: new[] { "tenant_id", "id" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_grade_period_publications_teacher_assignments_tenant_id_tea~",
                        columns: x => new { x.tenant_id, x.teacher_assignment_id },
                        principalTable: "teacher_assignments",
                        principalColumns: new[] { "tenant_id", "id" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_grade_period_publications_tenant_memberships_tenant_id_publ~",
                        columns: x => new { x.tenant_id, x.published_by_membership_id },
                        principalTable: "tenant_memberships",
                        principalColumns: new[] { "tenant_id", "id" },
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "section_final_reviews",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    section_id = table.Column<Guid>(type: "uuid", nullable: false),
                    evaluation_policy_version_id = table.Column<Guid>(type: "uuid", nullable: false),
                    tutor_membership_id = table.Column<Guid>(type: "uuid", nullable: false),
                    source_fingerprint = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    approved_by_membership_id = table.Column<Guid>(type: "uuid", nullable: false),
                    approved_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    created_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    updated_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    tenant_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_section_final_reviews", x => x.id);
                    table.UniqueConstraint("ak_section_final_reviews_tenant_id", x => new { x.tenant_id, x.id });
                    table.ForeignKey(
                        name: "FK_section_final_reviews_evaluation_policy_versions_tenant_id_~",
                        columns: x => new { x.tenant_id, x.evaluation_policy_version_id },
                        principalTable: "evaluation_policy_versions",
                        principalColumns: new[] { "tenant_id", "id" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_section_final_reviews_school_sections_tenant_id_section_id",
                        columns: x => new { x.tenant_id, x.section_id },
                        principalTable: "school_sections",
                        principalColumns: new[] { "tenant_id", "id" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_section_final_reviews_tenant_memberships_tenant_id_approved~",
                        columns: x => new { x.tenant_id, x.approved_by_membership_id },
                        principalTable: "tenant_memberships",
                        principalColumns: new[] { "tenant_id", "id" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_section_final_reviews_tenant_memberships_tenant_id_tutor_me~",
                        columns: x => new { x.tenant_id, x.tutor_membership_id },
                        principalTable: "tenant_memberships",
                        principalColumns: new[] { "tenant_id", "id" },
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "section_tutor_assignments",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    revision_number = table.Column<int>(type: "integer", nullable: false, defaultValue: 1),
                    section_id = table.Column<Guid>(type: "uuid", nullable: false),
                    tutor_membership_id = table.Column<Guid>(type: "uuid", nullable: false),
                    created_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    updated_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    tenant_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_section_tutor_assignments", x => x.id);
                    table.UniqueConstraint("ak_section_tutor_assignments_tenant_id", x => new { x.tenant_id, x.id });
                    table.ForeignKey(
                        name: "FK_section_tutor_assignments_school_sections_tenant_id_section~",
                        columns: x => new { x.tenant_id, x.section_id },
                        principalTable: "school_sections",
                        principalColumns: new[] { "tenant_id", "id" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_section_tutor_assignments_tenant_memberships_tenant_id_tuto~",
                        columns: x => new { x.tenant_id, x.tutor_membership_id },
                        principalTable: "tenant_memberships",
                        principalColumns: new[] { "tenant_id", "id" },
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "published_grade_scores",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    publication_id = table.Column<Guid>(type: "uuid", nullable: false),
                    enrollment_id = table.Column<Guid>(type: "uuid", nullable: false),
                    numeric_score = table.Column<decimal>(type: "numeric(5,2)", precision: 5, scale: 2, nullable: false),
                    created_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    updated_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    tenant_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_published_grade_scores", x => x.id);
                    table.UniqueConstraint("ak_published_grade_scores_tenant_id", x => new { x.tenant_id, x.id });
                    table.CheckConstraint("ck_published_grade_scores_score", "numeric_score BETWEEN 0 AND 100");
                    table.ForeignKey(
                        name: "FK_published_grade_scores_grade_period_publications_tenant_id_~",
                        columns: x => new { x.tenant_id, x.publication_id },
                        principalTable: "grade_period_publications",
                        principalColumns: new[] { "tenant_id", "id" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_published_grade_scores_student_enrollments_tenant_id_enroll~",
                        columns: x => new { x.tenant_id, x.enrollment_id },
                        principalTable: "student_enrollments",
                        principalColumns: new[] { "tenant_id", "id" },
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_report_card_snapshots_tenant_id_final_review_id",
                table: "report_card_snapshots",
                columns: new[] { "tenant_id", "final_review_id" });

            migrationBuilder.CreateIndex(
                name: "IX_grade_entries_tenant_id_teacher_assignment_id",
                table: "grade_entries",
                columns: new[] { "tenant_id", "teacher_assignment_id" });

            migrationBuilder.CreateIndex(
                name: "IX_grade_period_publications_tenant_id_academic_year_id",
                table: "grade_period_publications",
                columns: new[] { "tenant_id", "academic_year_id" });

            migrationBuilder.CreateIndex(
                name: "IX_grade_period_publications_tenant_id_evaluation_policy_versi~",
                table: "grade_period_publications",
                columns: new[] { "tenant_id", "evaluation_policy_version_id" });

            migrationBuilder.CreateIndex(
                name: "IX_grade_period_publications_tenant_id_published_by_membership~",
                table: "grade_period_publications",
                columns: new[] { "tenant_id", "published_by_membership_id" });

            migrationBuilder.CreateIndex(
                name: "IX_grade_period_publications_tenant_id_section_id_evaluation_p~",
                table: "grade_period_publications",
                columns: new[] { "tenant_id", "section_id", "evaluation_policy_version_id", "is_current" });

            migrationBuilder.CreateIndex(
                name: "IX_grade_period_publications_tenant_id_supersedes_publication_~",
                table: "grade_period_publications",
                columns: new[] { "tenant_id", "supersedes_publication_id" });

            migrationBuilder.CreateIndex(
                name: "ux_grade_period_publications_current",
                table: "grade_period_publications",
                columns: new[] { "tenant_id", "teacher_assignment_id", "period_code" },
                unique: true,
                filter: "is_current");

            migrationBuilder.CreateIndex(
                name: "ux_grade_period_publications_version",
                table: "grade_period_publications",
                columns: new[] { "tenant_id", "teacher_assignment_id", "period_code", "version_number" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_published_grade_scores_tenant_id_enrollment_id",
                table: "published_grade_scores",
                columns: new[] { "tenant_id", "enrollment_id" });

            migrationBuilder.CreateIndex(
                name: "ux_published_grade_scores_enrollment",
                table: "published_grade_scores",
                columns: new[] { "tenant_id", "publication_id", "enrollment_id" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_section_final_reviews_tenant_id_approved_by_membership_id",
                table: "section_final_reviews",
                columns: new[] { "tenant_id", "approved_by_membership_id" });

            migrationBuilder.CreateIndex(
                name: "IX_section_final_reviews_tenant_id_evaluation_policy_version_id",
                table: "section_final_reviews",
                columns: new[] { "tenant_id", "evaluation_policy_version_id" });

            migrationBuilder.CreateIndex(
                name: "IX_section_final_reviews_tenant_id_tutor_membership_id",
                table: "section_final_reviews",
                columns: new[] { "tenant_id", "tutor_membership_id" });

            migrationBuilder.CreateIndex(
                name: "ux_section_final_reviews_fingerprint",
                table: "section_final_reviews",
                columns: new[] { "tenant_id", "section_id", "evaluation_policy_version_id", "source_fingerprint" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_section_tutor_assignments_tenant_id_tutor_membership_id",
                table: "section_tutor_assignments",
                columns: new[] { "tenant_id", "tutor_membership_id" });

            migrationBuilder.CreateIndex(
                name: "ux_section_tutor_assignments_section",
                table: "section_tutor_assignments",
                columns: new[] { "tenant_id", "section_id" },
                unique: true);

            migrationBuilder.AddForeignKey(
                name: "FK_grade_entries_teacher_assignments_tenant_id_teacher_assignm~",
                table: "grade_entries",
                columns: new[] { "tenant_id", "teacher_assignment_id" },
                principalTable: "teacher_assignments",
                principalColumns: new[] { "tenant_id", "id" },
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_report_card_snapshots_section_final_reviews_tenant_id_final~",
                table: "report_card_snapshots",
                columns: new[] { "tenant_id", "final_review_id" },
                principalTable: "section_final_reviews",
                principalColumns: new[] { "tenant_id", "id" },
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddUniqueConstraint(
                name: "ak_report_card_snapshots_tenant_id",
                table: "report_card_snapshots",
                columns: new[] { "tenant_id", "id" });

            migrationBuilder.CreateIndex(
                name: "IX_report_card_snapshots_tenant_id_supersedes_snapshot_id",
                table: "report_card_snapshots",
                columns: new[] { "tenant_id", "supersedes_snapshot_id" });

            migrationBuilder.AddForeignKey(
                name: "FK_report_card_snapshots_report_card_snapshots_tenant_id_super~",
                table: "report_card_snapshots",
                columns: new[] { "tenant_id", "supersedes_snapshot_id" },
                principalTable: "report_card_snapshots",
                principalColumns: new[] { "tenant_id", "id" },
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.Sql(PostgresRlsPolicySql.BuildGradingWorkflowUpSql());
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(PostgresRlsPolicySql.BuildGradingWorkflowDownSql());

            migrationBuilder.DropForeignKey(
                name: "FK_report_card_snapshots_report_card_snapshots_tenant_id_super~",
                table: "report_card_snapshots");

            migrationBuilder.DropUniqueConstraint(
                name: "ak_report_card_snapshots_tenant_id",
                table: "report_card_snapshots");

            migrationBuilder.DropIndex(
                name: "IX_report_card_snapshots_tenant_id_supersedes_snapshot_id",
                table: "report_card_snapshots");

            migrationBuilder.DropForeignKey(
                name: "FK_grade_entries_teacher_assignments_tenant_id_teacher_assignm~",
                table: "grade_entries");

            migrationBuilder.DropForeignKey(
                name: "FK_report_card_snapshots_section_final_reviews_tenant_id_final~",
                table: "report_card_snapshots");

            migrationBuilder.DropTable(
                name: "published_grade_scores");

            migrationBuilder.DropTable(
                name: "section_final_reviews");

            migrationBuilder.DropTable(
                name: "section_tutor_assignments");

            migrationBuilder.DropTable(
                name: "grade_period_publications");

            migrationBuilder.DropIndex(
                name: "IX_report_card_snapshots_tenant_id_final_review_id",
                table: "report_card_snapshots");

            migrationBuilder.DropIndex(
                name: "IX_grade_entries_tenant_id_teacher_assignment_id",
                table: "grade_entries");

            migrationBuilder.DropColumn(
                name: "final_review_id",
                table: "report_card_snapshots");

            migrationBuilder.DropColumn(
                name: "teacher_assignment_id",
                table: "grade_entries");
        }
    }
}

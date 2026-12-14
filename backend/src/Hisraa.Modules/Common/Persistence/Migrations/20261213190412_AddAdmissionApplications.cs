using System;
using System.Collections.Generic;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Hisraa.Modules.Common.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddAdmissionApplications : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "admission_applications",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    academic_year_id = table.Column<Guid>(type: "uuid", nullable: false),
                    requested_grade_level_id = table.Column<Guid>(type: "uuid", nullable: false),
                    status = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    first_name = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    last_name = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    birth_date = table.Column<DateOnly>(type: "date", nullable: false),
                    sex = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    nationality = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    birth_place = table.Column<string>(type: "character varying(160)", maxLength: 160, nullable: true),
                    national_id_number = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: true),
                    province = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: true),
                    municipality = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: true),
                    sector = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: true),
                    street_address = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: true),
                    previous_school_name = table.Column<string>(type: "character varying(160)", maxLength: 160, nullable: true),
                    previous_school_code = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: true),
                    guardian_full_name = table.Column<string>(type: "character varying(160)", maxLength: 160, nullable: false),
                    guardian_relationship = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: false),
                    guardian_phone_number = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: true),
                    guardian_email = table.Column<string>(type: "character varying(254)", maxLength: 254, nullable: true),
                    guardian_national_id_number = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: true),
                    notes = table.Column<string>(type: "character varying(1000)", maxLength: 1000, nullable: true),
                    received_requirement_ids = table.Column<List<Guid>>(type: "uuid[]", nullable: false),
                    created_by_user_id = table.Column<Guid>(type: "uuid", nullable: false),
                    decided_by_user_id = table.Column<Guid>(type: "uuid", nullable: true),
                    decided_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    decision_reason = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true),
                    student_id = table.Column<Guid>(type: "uuid", nullable: true),
                    created_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    updated_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    tenant_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_admission_applications", x => x.id);
                    table.UniqueConstraint("ak_admission_applications_tenant_id", x => new { x.tenant_id, x.id });
                    table.CheckConstraint("ck_admission_applications_decision", "(status = 'Pending' AND decided_at_utc IS NULL AND student_id IS NULL) OR (status = 'Accepted' AND decided_at_utc IS NOT NULL AND student_id IS NOT NULL) OR (status = 'Rejected' AND decided_at_utc IS NOT NULL AND decision_reason IS NOT NULL AND student_id IS NULL)");
                    table.ForeignKey(
                        name: "FK_admission_applications_academic_years_tenant_id_academic_ye~",
                        columns: x => new { x.tenant_id, x.academic_year_id },
                        principalTable: "academic_years",
                        principalColumns: new[] { "tenant_id", "id" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_admission_applications_grade_levels_tenant_id_requested_gra~",
                        columns: x => new { x.tenant_id, x.requested_grade_level_id },
                        principalTable: "grade_levels",
                        principalColumns: new[] { "tenant_id", "id" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_admission_applications_students_tenant_id_student_id",
                        columns: x => new { x.tenant_id, x.student_id },
                        principalTable: "students",
                        principalColumns: new[] { "tenant_id", "id" },
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_admission_applications_tenant_id_academic_year_id",
                table: "admission_applications",
                columns: new[] { "tenant_id", "academic_year_id" });

            migrationBuilder.CreateIndex(
                name: "IX_admission_applications_tenant_id_requested_grade_level_id",
                table: "admission_applications",
                columns: new[] { "tenant_id", "requested_grade_level_id" });

            migrationBuilder.CreateIndex(
                name: "ix_admission_applications_tenant_status_created",
                table: "admission_applications",
                columns: new[] { "tenant_id", "status", "created_at_utc" });

            migrationBuilder.CreateIndex(
                name: "ux_admission_applications_tenant_student",
                table: "admission_applications",
                columns: new[] { "tenant_id", "student_id" },
                unique: true,
                filter: "student_id IS NOT NULL");

            migrationBuilder.Sql(PostgresRlsPolicySql.BuildAdmissionApplicationsUpSql());
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "admission_applications");
        }
    }
}

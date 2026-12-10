using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Knorooms.Modules.Common.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddCourseAttendance : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddUniqueConstraint(
                name: "ak_teacher_assignments_tenant_id",
                table: "teacher_assignments",
                columns: new[] { "tenant_id", "id" });

            migrationBuilder.CreateTable(
                name: "course_attendance_records",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    teacher_assignment_id = table.Column<Guid>(type: "uuid", nullable: false),
                    enrollment_id = table.Column<Guid>(type: "uuid", nullable: false),
                    section_id = table.Column<Guid>(type: "uuid", nullable: false),
                    attendance_date = table.Column<DateOnly>(type: "date", nullable: false),
                    status = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    recorded_by_membership_id = table.Column<Guid>(type: "uuid", nullable: false),
                    justification_note = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: true),
                    created_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    updated_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    tenant_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_course_attendance_records", x => x.id);
                    table.UniqueConstraint("ak_course_attendance_records_tenant_id", x => new { x.tenant_id, x.id });
                    table.ForeignKey(
                        name: "FK_course_attendance_records_school_sections_tenant_id_section~",
                        columns: x => new { x.tenant_id, x.section_id },
                        principalTable: "school_sections",
                        principalColumns: new[] { "tenant_id", "id" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_course_attendance_records_student_enrollments_tenant_id_enr~",
                        columns: x => new { x.tenant_id, x.enrollment_id },
                        principalTable: "student_enrollments",
                        principalColumns: new[] { "tenant_id", "id" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_course_attendance_records_teacher_assignments_tenant_id_tea~",
                        columns: x => new { x.tenant_id, x.teacher_assignment_id },
                        principalTable: "teacher_assignments",
                        principalColumns: new[] { "tenant_id", "id" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_course_attendance_records_tenant_memberships_tenant_id_reco~",
                        columns: x => new { x.tenant_id, x.recorded_by_membership_id },
                        principalTable: "tenant_memberships",
                        principalColumns: new[] { "tenant_id", "id" },
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_course_attendance_records_tenant_id_enrollment_id",
                table: "course_attendance_records",
                columns: new[] { "tenant_id", "enrollment_id" });

            migrationBuilder.CreateIndex(
                name: "IX_course_attendance_records_tenant_id_recorded_by_membership_~",
                table: "course_attendance_records",
                columns: new[] { "tenant_id", "recorded_by_membership_id" });

            migrationBuilder.CreateIndex(
                name: "IX_course_attendance_records_tenant_id_section_id",
                table: "course_attendance_records",
                columns: new[] { "tenant_id", "section_id" });

            migrationBuilder.CreateIndex(
                name: "ux_course_attendance_records_teacher_enrollment_date",
                table: "course_attendance_records",
                columns: new[] { "tenant_id", "teacher_assignment_id", "recorded_by_membership_id", "enrollment_id", "attendance_date" },
                unique: true);

            migrationBuilder.Sql(PostgresRlsPolicySql.BuildCourseAttendanceUpSql());
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "course_attendance_records");

            migrationBuilder.DropUniqueConstraint(
                name: "ak_teacher_assignments_tenant_id",
                table: "teacher_assignments");
        }
    }
}

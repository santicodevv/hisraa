using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Knorooms.Modules.Common.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddDominicanEnrollmentAndStudentDocuments : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "ux_guardians_tenant_email",
                table: "guardians");

            migrationBuilder.AddColumn<string>(
                name: "birth_certificate_reference",
                table: "students",
                type: "character varying(120)",
                maxLength: 120,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "birth_place",
                table: "students",
                type: "character varying(160)",
                maxLength: 160,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "municipality",
                table: "students",
                type: "character varying(64)",
                maxLength: 64,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "national_id_number",
                table: "students",
                type: "character varying(32)",
                maxLength: 32,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "nationality",
                table: "students",
                type: "character varying(64)",
                maxLength: 64,
                nullable: false,
                defaultValue: "Dominicana");

            migrationBuilder.AddColumn<string>(
                name: "province",
                table: "students",
                type: "character varying(64)",
                maxLength: 64,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "sector",
                table: "students",
                type: "character varying(80)",
                maxLength: 80,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "sex",
                table: "students",
                type: "character varying(16)",
                maxLength: 16,
                nullable: false,
                defaultValue: "Unspecified");

            migrationBuilder.AddColumn<string>(
                name: "street_address",
                table: "students",
                type: "character varying(200)",
                maxLength: 200,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "admission_type",
                table: "student_enrollments",
                type: "character varying(24)",
                maxLength: 24,
                nullable: false,
                defaultValue: "NewAdmission");

            migrationBuilder.AddColumn<bool>(
                name: "is_repeating_grade",
                table: "student_enrollments",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<string>(
                name: "previous_school_minerd_code",
                table: "student_enrollments",
                type: "character varying(32)",
                maxLength: 32,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "previous_school_name",
                table: "student_enrollments",
                type: "character varying(160)",
                maxLength: 160,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "scholarship_notes",
                table: "student_enrollments",
                type: "character varying(200)",
                maxLength: 200,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "scholarship_status",
                table: "student_enrollments",
                type: "character varying(24)",
                maxLength: 24,
                nullable: false,
                defaultValue: "None");

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "status_changed_at_utc",
                table: "student_enrollments",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "status_reason",
                table: "student_enrollments",
                type: "character varying(300)",
                maxLength: 300,
                nullable: true);

            migrationBuilder.AlterColumn<string>(
                name: "email",
                table: "guardians",
                type: "character varying(254)",
                maxLength: 254,
                nullable: true,
                oldClrType: typeof(string),
                oldType: "character varying(254)",
                oldMaxLength: 254);

            migrationBuilder.AddColumn<string>(
                name: "national_id_number",
                table: "guardians",
                type: "character varying(32)",
                maxLength: 32,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "occupation",
                table: "guardians",
                type: "character varying(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "secondary_phone_number",
                table: "guardians",
                type: "character varying(32)",
                maxLength: 32,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "workplace",
                table: "guardians",
                type: "character varying(120)",
                maxLength: 120,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "cycle",
                table: "grade_levels",
                type: "character varying(24)",
                maxLength: 24,
                nullable: false,
                defaultValue: "FirstCycle");

            migrationBuilder.AddColumn<string>(
                name: "modality",
                table: "grade_levels",
                type: "character varying(32)",
                maxLength: 32,
                nullable: false,
                defaultValue: "General");

            migrationBuilder.CreateTable(
                name: "enrollment_document_requirements",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    document_type_code = table.Column<string>(type: "character varying(48)", maxLength: 48, nullable: false),
                    display_name = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    description = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: true),
                    scope = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    applies_to_stage = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    applies_to_admission_type = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    is_mandatory = table.Column<bool>(type: "boolean", nullable: false, defaultValue: true),
                    is_active = table.Column<bool>(type: "boolean", nullable: false, defaultValue: true),
                    created_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    updated_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    tenant_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_enrollment_document_requirements", x => x.id);
                    table.UniqueConstraint("ak_enrollment_document_requirements_tenant_id", x => new { x.tenant_id, x.id });
                    table.ForeignKey(
                        name: "FK_enrollment_document_requirements_institutions_tenant_id",
                        column: x => x.tenant_id,
                        principalTable: "institutions",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "student_health_profiles",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    student_id = table.Column<Guid>(type: "uuid", nullable: false),
                    blood_type = table.Column<string>(type: "character varying(8)", maxLength: 8, nullable: true),
                    insurance_provider = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: true),
                    insurance_policy_number = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: true),
                    allergies = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true),
                    medical_conditions = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true),
                    special_educational_needs = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true),
                    emergency_contact_name = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: true),
                    emergency_contact_relationship = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: true),
                    emergency_contact_phone = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: true),
                    created_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    updated_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    tenant_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_student_health_profiles", x => x.id);
                    table.UniqueConstraint("ak_student_health_profiles_tenant_id", x => new { x.tenant_id, x.id });
                    table.ForeignKey(
                        name: "FK_student_health_profiles_students_tenant_id_student_id",
                        columns: x => new { x.tenant_id, x.student_id },
                        principalTable: "students",
                        principalColumns: new[] { "tenant_id", "id" },
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "student_document_submissions",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    student_id = table.Column<Guid>(type: "uuid", nullable: false),
                    enrollment_id = table.Column<Guid>(type: "uuid", nullable: true),
                    requirement_id = table.Column<Guid>(type: "uuid", nullable: false),
                    stored_file_id = table.Column<Guid>(type: "uuid", nullable: true),
                    status = table.Column<string>(type: "character varying(24)", maxLength: 24, nullable: false),
                    revision = table.Column<Guid>(type: "uuid", nullable: false),
                    reviewed_by_user_id = table.Column<Guid>(type: "uuid", nullable: true),
                    reviewed_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    review_notes = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: true),
                    expires_at_date = table.Column<DateOnly>(type: "date", nullable: true),
                    created_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    updated_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    tenant_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_student_document_submissions", x => x.id);
                    table.UniqueConstraint("ak_student_document_submissions_tenant_id", x => new { x.tenant_id, x.id });
                    table.ForeignKey(
                        name: "FK_student_document_submissions_enrollment_document_requiremen~",
                        columns: x => new { x.tenant_id, x.requirement_id },
                        principalTable: "enrollment_document_requirements",
                        principalColumns: new[] { "tenant_id", "id" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_student_document_submissions_stored_files_tenant_id_stored_~",
                        columns: x => new { x.tenant_id, x.stored_file_id },
                        principalTable: "stored_files",
                        principalColumns: new[] { "tenant_id", "id" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_student_document_submissions_student_enrollments_tenant_id_~",
                        columns: x => new { x.tenant_id, x.enrollment_id },
                        principalTable: "student_enrollments",
                        principalColumns: new[] { "tenant_id", "id" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_student_document_submissions_students_tenant_id_student_id",
                        columns: x => new { x.tenant_id, x.student_id },
                        principalTable: "students",
                        principalColumns: new[] { "tenant_id", "id" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_student_document_submissions_tenant_memberships_tenant_id_r~",
                        columns: x => new { x.tenant_id, x.reviewed_by_user_id },
                        principalTable: "tenant_memberships",
                        principalColumns: new[] { "tenant_id", "user_id" },
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "ux_guardians_tenant_email",
                table: "guardians",
                columns: new[] { "tenant_id", "email" },
                unique: true,
                filter: "email IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "ux_guardians_tenant_national_id",
                table: "guardians",
                columns: new[] { "tenant_id", "national_id_number" },
                unique: true,
                filter: "national_id_number IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "ux_enrollment_doc_requirements_tenant_code",
                table: "enrollment_document_requirements",
                columns: new[] { "tenant_id", "document_type_code" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_student_document_submissions_tenant_id_requirement_id",
                table: "student_document_submissions",
                columns: new[] { "tenant_id", "requirement_id" });

            migrationBuilder.CreateIndex(
                name: "IX_student_document_submissions_tenant_id_reviewed_by_user_id",
                table: "student_document_submissions",
                columns: new[] { "tenant_id", "reviewed_by_user_id" });

            migrationBuilder.CreateIndex(
                name: "IX_student_document_submissions_tenant_id_stored_file_id",
                table: "student_document_submissions",
                columns: new[] { "tenant_id", "stored_file_id" });

            migrationBuilder.CreateIndex(
                name: "ux_student_doc_submissions_annual",
                table: "student_document_submissions",
                columns: new[] { "tenant_id", "enrollment_id", "requirement_id" },
                unique: true,
                filter: "enrollment_id IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "ux_student_doc_submissions_permanent",
                table: "student_document_submissions",
                columns: new[] { "tenant_id", "student_id", "requirement_id" },
                unique: true,
                filter: "enrollment_id IS NULL");

            migrationBuilder.CreateIndex(
                name: "ux_student_health_profiles_tenant_student",
                table: "student_health_profiles",
                columns: new[] { "tenant_id", "student_id" },
                unique: true);

            // RLS estricto por colegio (sin bypass de administración global) para salud y documentos estudiantiles.
            migrationBuilder.Sql("""
                ALTER TABLE public.student_health_profiles ENABLE ROW LEVEL SECURITY;
                ALTER TABLE public.student_health_profiles FORCE ROW LEVEL SECURITY;
                CREATE POLICY rls_student_health_profiles_tenant
                    ON public.student_health_profiles
                    FOR ALL
                    USING (public.app_execution_mode() = 'tenant' AND tenant_id = public.app_current_tenant_id())
                    WITH CHECK (public.app_execution_mode() = 'tenant' AND tenant_id = public.app_current_tenant_id());

                ALTER TABLE public.enrollment_document_requirements ENABLE ROW LEVEL SECURITY;
                ALTER TABLE public.enrollment_document_requirements FORCE ROW LEVEL SECURITY;
                CREATE POLICY rls_enrollment_document_requirements_tenant
                    ON public.enrollment_document_requirements
                    FOR ALL
                    USING (public.app_execution_mode() = 'tenant' AND tenant_id = public.app_current_tenant_id())
                    WITH CHECK (public.app_execution_mode() = 'tenant' AND tenant_id = public.app_current_tenant_id());

                ALTER TABLE public.student_document_submissions ENABLE ROW LEVEL SECURITY;
                ALTER TABLE public.student_document_submissions FORCE ROW LEVEL SECURITY;
                CREATE POLICY rls_student_document_submissions_tenant
                    ON public.student_document_submissions
                    FOR ALL
                    USING (public.app_execution_mode() = 'tenant' AND tenant_id = public.app_current_tenant_id())
                    WITH CHECK (public.app_execution_mode() = 'tenant' AND tenant_id = public.app_current_tenant_id());
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "student_document_submissions");

            migrationBuilder.DropTable(
                name: "student_health_profiles");

            migrationBuilder.DropTable(
                name: "enrollment_document_requirements");

            migrationBuilder.DropIndex(
                name: "ux_guardians_tenant_email",
                table: "guardians");

            migrationBuilder.DropIndex(
                name: "ux_guardians_tenant_national_id",
                table: "guardians");

            migrationBuilder.DropColumn(
                name: "birth_certificate_reference",
                table: "students");

            migrationBuilder.DropColumn(
                name: "birth_place",
                table: "students");

            migrationBuilder.DropColumn(
                name: "municipality",
                table: "students");

            migrationBuilder.DropColumn(
                name: "national_id_number",
                table: "students");

            migrationBuilder.DropColumn(
                name: "nationality",
                table: "students");

            migrationBuilder.DropColumn(
                name: "province",
                table: "students");

            migrationBuilder.DropColumn(
                name: "sector",
                table: "students");

            migrationBuilder.DropColumn(
                name: "sex",
                table: "students");

            migrationBuilder.DropColumn(
                name: "street_address",
                table: "students");

            migrationBuilder.DropColumn(
                name: "admission_type",
                table: "student_enrollments");

            migrationBuilder.DropColumn(
                name: "is_repeating_grade",
                table: "student_enrollments");

            migrationBuilder.DropColumn(
                name: "previous_school_minerd_code",
                table: "student_enrollments");

            migrationBuilder.DropColumn(
                name: "previous_school_name",
                table: "student_enrollments");

            migrationBuilder.DropColumn(
                name: "scholarship_notes",
                table: "student_enrollments");

            migrationBuilder.DropColumn(
                name: "scholarship_status",
                table: "student_enrollments");

            migrationBuilder.DropColumn(
                name: "status_changed_at_utc",
                table: "student_enrollments");

            migrationBuilder.DropColumn(
                name: "status_reason",
                table: "student_enrollments");

            migrationBuilder.DropColumn(
                name: "national_id_number",
                table: "guardians");

            migrationBuilder.DropColumn(
                name: "occupation",
                table: "guardians");

            migrationBuilder.DropColumn(
                name: "secondary_phone_number",
                table: "guardians");

            migrationBuilder.DropColumn(
                name: "workplace",
                table: "guardians");

            migrationBuilder.DropColumn(
                name: "cycle",
                table: "grade_levels");

            migrationBuilder.DropColumn(
                name: "modality",
                table: "grade_levels");

            migrationBuilder.AlterColumn<string>(
                name: "email",
                table: "guardians",
                type: "character varying(254)",
                maxLength: 254,
                nullable: false,
                defaultValue: "",
                oldClrType: typeof(string),
                oldType: "character varying(254)",
                oldMaxLength: 254,
                oldNullable: true);

            migrationBuilder.CreateIndex(
                name: "ux_guardians_tenant_email",
                table: "guardians",
                columns: new[] { "tenant_id", "email" },
                unique: true);
        }
    }
}

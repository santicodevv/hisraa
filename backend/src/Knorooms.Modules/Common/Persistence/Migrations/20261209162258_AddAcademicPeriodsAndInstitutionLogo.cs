using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Knorooms.Modules.Common.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddAcademicPeriodsAndInstitutionLogo : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "logo_file_id",
                table: "institutions",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "academic_periods",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    academic_year_id = table.Column<Guid>(type: "uuid", nullable: false),
                    code = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    name = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: false),
                    start_date = table.Column<DateOnly>(type: "date", nullable: false),
                    end_date = table.Column<DateOnly>(type: "date", nullable: false),
                    sequence_order = table.Column<int>(type: "integer", nullable: false),
                    is_closed = table.Column<bool>(type: "boolean", nullable: false, defaultValue: false),
                    created_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    updated_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    tenant_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_academic_periods", x => x.id);
                    table.UniqueConstraint("ak_academic_periods_tenant_id", x => new { x.tenant_id, x.id });
                    table.ForeignKey(
                        name: "FK_academic_periods_academic_years_tenant_id_academic_year_id",
                        columns: x => new { x.tenant_id, x.academic_year_id },
                        principalTable: "academic_years",
                        principalColumns: new[] { "tenant_id", "id" },
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "ux_academic_periods_tenant_year_code",
                table: "academic_periods",
                columns: new[] { "tenant_id", "academic_year_id", "code" },
                unique: true);

            // RLS estricto por colegio (sin bypass de plataforma) para períodos académicos.
            migrationBuilder.Sql("""
                ALTER TABLE public.academic_periods ENABLE ROW LEVEL SECURITY;
                ALTER TABLE public.academic_periods FORCE ROW LEVEL SECURITY;
                CREATE POLICY rls_academic_periods_tenant
                    ON public.academic_periods
                    FOR ALL
                    USING (public.app_execution_mode() = 'tenant' AND tenant_id = public.app_current_tenant_id())
                    WITH CHECK (public.app_execution_mode() = 'tenant' AND tenant_id = public.app_current_tenant_id());
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "academic_periods");

            migrationBuilder.DropColumn(
                name: "logo_file_id",
                table: "institutions");
        }
    }
}

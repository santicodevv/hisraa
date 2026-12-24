using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Hisraa.Modules.Common.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddTechnicalGroups : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AlterColumn<Guid>(
                name: "section_id",
                table: "teacher_assignments",
                type: "uuid",
                nullable: true,
                oldClrType: typeof(Guid),
                oldType: "uuid");

            migrationBuilder.AddColumn<Guid>(
                name: "technical_group_id",
                table: "teacher_assignments",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "technical_groups",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    academic_year_id = table.Column<Guid>(type: "uuid", nullable: false),
                    grade_level_id = table.Column<Guid>(type: "uuid", nullable: false),
                    technical_track_id = table.Column<Guid>(type: "uuid", nullable: false),
                    created_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    updated_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    tenant_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_technical_groups", x => x.id);
                    table.UniqueConstraint("ak_technical_groups_tenant_id", x => new { x.tenant_id, x.id });
                    table.ForeignKey(
                        name: "FK_technical_groups_academic_years_tenant_id_academic_year_id",
                        columns: x => new { x.tenant_id, x.academic_year_id },
                        principalTable: "academic_years",
                        principalColumns: new[] { "tenant_id", "id" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_technical_groups_grade_levels_tenant_id_grade_level_id",
                        columns: x => new { x.tenant_id, x.grade_level_id },
                        principalTable: "grade_levels",
                        principalColumns: new[] { "tenant_id", "id" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_technical_groups_technical_tracks_tenant_id_technical_track~",
                        columns: x => new { x.tenant_id, x.technical_track_id },
                        principalTable: "technical_tracks",
                        principalColumns: new[] { "tenant_id", "id" },
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "ux_teacher_assignments_tenant_technical_group_subject",
                table: "teacher_assignments",
                columns: new[] { "tenant_id", "technical_group_id", "subject_id" },
                unique: true);

            migrationBuilder.AddCheckConstraint(
                name: "ck_teacher_assignments_single_class",
                table: "teacher_assignments",
                sql: "num_nonnulls(section_id, technical_group_id) = 1");

            migrationBuilder.CreateIndex(
                name: "IX_technical_groups_tenant_id_grade_level_id",
                table: "technical_groups",
                columns: new[] { "tenant_id", "grade_level_id" });

            migrationBuilder.CreateIndex(
                name: "IX_technical_groups_tenant_id_technical_track_id",
                table: "technical_groups",
                columns: new[] { "tenant_id", "technical_track_id" });

            migrationBuilder.CreateIndex(
                name: "ux_technical_groups_tenant_year_grade_track",
                table: "technical_groups",
                columns: new[] { "tenant_id", "academic_year_id", "grade_level_id", "technical_track_id" },
                unique: true);

            migrationBuilder.AddForeignKey(
                name: "FK_teacher_assignments_technical_groups_tenant_id_technical_gr~",
                table: "teacher_assignments",
                columns: new[] { "tenant_id", "technical_group_id" },
                principalTable: "technical_groups",
                principalColumns: new[] { "tenant_id", "id" },
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.Sql(PostgresRlsPolicySql.BuildTechnicalGroupsUpSql());
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_teacher_assignments_technical_groups_tenant_id_technical_gr~",
                table: "teacher_assignments");

            migrationBuilder.DropTable(
                name: "technical_groups");

            migrationBuilder.DropIndex(
                name: "ux_teacher_assignments_tenant_technical_group_subject",
                table: "teacher_assignments");

            migrationBuilder.DropCheckConstraint(
                name: "ck_teacher_assignments_single_class",
                table: "teacher_assignments");

            migrationBuilder.DropColumn(
                name: "technical_group_id",
                table: "teacher_assignments");

            // Sin valor por defecto a propósito: si quedan docentes de grupos técnicos, revertir debe fallar
            // en lugar de inventarles una sección o borrar su carga.
            migrationBuilder.AlterColumn<Guid>(
                name: "section_id",
                table: "teacher_assignments",
                type: "uuid",
                nullable: false,
                oldClrType: typeof(Guid),
                oldType: "uuid",
                oldNullable: true);
        }
    }
}

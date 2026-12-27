using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Hisraa.Modules.Common.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddTechnicalClassRecords : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AlterColumn<Guid>(
                name: "section_id",
                table: "grade_period_publications",
                type: "uuid",
                nullable: true,
                oldClrType: typeof(Guid),
                oldType: "uuid");

            migrationBuilder.AddColumn<Guid>(
                name: "technical_group_id",
                table: "grade_period_publications",
                type: "uuid",
                nullable: true);

            migrationBuilder.AlterColumn<Guid>(
                name: "section_id",
                table: "course_attendance_records",
                type: "uuid",
                nullable: true,
                oldClrType: typeof(Guid),
                oldType: "uuid");

            migrationBuilder.AddColumn<Guid>(
                name: "technical_group_id",
                table: "course_attendance_records",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_grade_period_publications_tenant_id_technical_group_id",
                table: "grade_period_publications",
                columns: new[] { "tenant_id", "technical_group_id" });

            migrationBuilder.AddCheckConstraint(
                name: "ck_grade_period_publications_single_class",
                table: "grade_period_publications",
                sql: "num_nonnulls(section_id, technical_group_id) = 1");

            migrationBuilder.CreateIndex(
                name: "IX_course_attendance_records_tenant_id_technical_group_id",
                table: "course_attendance_records",
                columns: new[] { "tenant_id", "technical_group_id" });

            migrationBuilder.AddCheckConstraint(
                name: "ck_course_attendance_records_single_class",
                table: "course_attendance_records",
                sql: "num_nonnulls(section_id, technical_group_id) = 1");

            migrationBuilder.AddForeignKey(
                name: "FK_course_attendance_records_technical_groups_tenant_id_techni~",
                table: "course_attendance_records",
                columns: new[] { "tenant_id", "technical_group_id" },
                principalTable: "technical_groups",
                principalColumns: new[] { "tenant_id", "id" },
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_grade_period_publications_technical_groups_tenant_id_techni~",
                table: "grade_period_publications",
                columns: new[] { "tenant_id", "technical_group_id" },
                principalTable: "technical_groups",
                principalColumns: new[] { "tenant_id", "id" },
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.Sql(PostgresRlsPolicySql.BuildTechnicalClassesUpSql());
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // Primero las políticas: las nuevas dependen de las columnas que se retiran.
            migrationBuilder.Sql(PostgresRlsPolicySql.BuildTechnicalClassesDownSql());

            migrationBuilder.DropForeignKey(
                name: "FK_course_attendance_records_technical_groups_tenant_id_techni~",
                table: "course_attendance_records");

            migrationBuilder.DropForeignKey(
                name: "FK_grade_period_publications_technical_groups_tenant_id_techni~",
                table: "grade_period_publications");

            migrationBuilder.DropIndex(
                name: "IX_grade_period_publications_tenant_id_technical_group_id",
                table: "grade_period_publications");

            migrationBuilder.DropCheckConstraint(
                name: "ck_grade_period_publications_single_class",
                table: "grade_period_publications");

            migrationBuilder.DropIndex(
                name: "IX_course_attendance_records_tenant_id_technical_group_id",
                table: "course_attendance_records");

            migrationBuilder.DropCheckConstraint(
                name: "ck_course_attendance_records_single_class",
                table: "course_attendance_records");

            migrationBuilder.DropColumn(
                name: "technical_group_id",
                table: "grade_period_publications");

            migrationBuilder.DropColumn(
                name: "technical_group_id",
                table: "course_attendance_records");

            // Sin valor por defecto a propósito: si quedan notas o asistencias técnicas, revertir debe fallar
            // en lugar de inventarles una sección.
            migrationBuilder.AlterColumn<Guid>(
                name: "section_id",
                table: "grade_period_publications",
                type: "uuid",
                nullable: false,
                oldClrType: typeof(Guid),
                oldType: "uuid",
                oldNullable: true);

            migrationBuilder.AlterColumn<Guid>(
                name: "section_id",
                table: "course_attendance_records",
                type: "uuid",
                nullable: false,
                oldClrType: typeof(Guid),
                oldType: "uuid",
                oldNullable: true);
        }
    }
}

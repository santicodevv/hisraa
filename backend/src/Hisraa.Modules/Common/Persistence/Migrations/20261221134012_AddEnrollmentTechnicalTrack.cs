using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Hisraa.Modules.Common.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddEnrollmentTechnicalTrack : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_student_enrollments_tenant_id_academic_year_id",
                table: "student_enrollments");

            migrationBuilder.AddColumn<Guid>(
                name: "technical_track_id",
                table: "student_enrollments",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_student_enrollments_tenant_id_technical_track_id",
                table: "student_enrollments",
                columns: new[] { "tenant_id", "technical_track_id" });

            migrationBuilder.CreateIndex(
                name: "ix_student_enrollments_tenant_year_technical_track",
                table: "student_enrollments",
                columns: new[] { "tenant_id", "academic_year_id", "technical_track_id" });

            migrationBuilder.AddForeignKey(
                name: "FK_student_enrollments_technical_tracks_tenant_id_technical_tr~",
                table: "student_enrollments",
                columns: new[] { "tenant_id", "technical_track_id" },
                principalTable: "technical_tracks",
                principalColumns: new[] { "tenant_id", "id" },
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_student_enrollments_technical_tracks_tenant_id_technical_tr~",
                table: "student_enrollments");

            migrationBuilder.DropIndex(
                name: "IX_student_enrollments_tenant_id_technical_track_id",
                table: "student_enrollments");

            migrationBuilder.DropIndex(
                name: "ix_student_enrollments_tenant_year_technical_track",
                table: "student_enrollments");

            migrationBuilder.DropColumn(
                name: "technical_track_id",
                table: "student_enrollments");

            migrationBuilder.CreateIndex(
                name: "IX_student_enrollments_tenant_id_academic_year_id",
                table: "student_enrollments",
                columns: new[] { "tenant_id", "academic_year_id" });
        }
    }
}

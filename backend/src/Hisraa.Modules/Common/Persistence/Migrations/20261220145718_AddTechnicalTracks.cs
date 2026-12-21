using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Hisraa.Modules.Common.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddTechnicalTracks : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "technical_tracks",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    code = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    name = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    capacity = table.Column<int>(type: "integer", nullable: true),
                    is_active = table.Column<bool>(type: "boolean", nullable: false),
                    created_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    updated_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    tenant_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_technical_tracks", x => x.id);
                    table.UniqueConstraint("ak_technical_tracks_tenant_id", x => new { x.tenant_id, x.id });
                    table.CheckConstraint("ck_technical_tracks_capacity", "capacity IS NULL OR capacity >= 1");
                    table.ForeignKey(
                        name: "FK_technical_tracks_institutions_tenant_id",
                        column: x => x.tenant_id,
                        principalTable: "institutions",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "technical_track_subjects",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    technical_track_id = table.Column<Guid>(type: "uuid", nullable: false),
                    grade_level_id = table.Column<Guid>(type: "uuid", nullable: false),
                    subject_id = table.Column<Guid>(type: "uuid", nullable: false),
                    created_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    updated_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    tenant_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_technical_track_subjects", x => x.id);
                    table.UniqueConstraint("ak_technical_track_subjects_tenant_id", x => new { x.tenant_id, x.id });
                    table.ForeignKey(
                        name: "FK_technical_track_subjects_grade_levels_tenant_id_grade_level~",
                        columns: x => new { x.tenant_id, x.grade_level_id },
                        principalTable: "grade_levels",
                        principalColumns: new[] { "tenant_id", "id" },
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_technical_track_subjects_subjects_tenant_id_subject_id",
                        columns: x => new { x.tenant_id, x.subject_id },
                        principalTable: "subjects",
                        principalColumns: new[] { "tenant_id", "id" },
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_technical_track_subjects_technical_tracks_tenant_id_technic~",
                        columns: x => new { x.tenant_id, x.technical_track_id },
                        principalTable: "technical_tracks",
                        principalColumns: new[] { "tenant_id", "id" },
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "ix_technical_track_subjects_tenant_grade",
                table: "technical_track_subjects",
                columns: new[] { "tenant_id", "grade_level_id" });

            migrationBuilder.CreateIndex(
                name: "ix_technical_track_subjects_tenant_subject",
                table: "technical_track_subjects",
                columns: new[] { "tenant_id", "subject_id" });

            migrationBuilder.CreateIndex(
                name: "ux_technical_track_subjects_tenant_track_grade_subject",
                table: "technical_track_subjects",
                columns: new[] { "tenant_id", "technical_track_id", "grade_level_id", "subject_id" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ux_technical_tracks_tenant_code",
                table: "technical_tracks",
                columns: new[] { "tenant_id", "code" },
                unique: true);

            migrationBuilder.Sql(PostgresRlsPolicySql.BuildTechnicalTracksUpSql());
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "technical_track_subjects");

            migrationBuilder.DropTable(
                name: "technical_tracks");
        }
    }
}

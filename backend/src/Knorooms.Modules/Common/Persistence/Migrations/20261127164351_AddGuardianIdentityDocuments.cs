using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Knorooms.Modules.Common.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddGuardianIdentityDocuments : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "purpose",
                table: "stored_files",
                type: "character varying(32)",
                maxLength: 32,
                nullable: false,
                defaultValue: "General");

            migrationBuilder.CreateTable(
                name: "guardian_identity_documents",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    guardian_id = table.Column<Guid>(type: "uuid", nullable: false),
                    pdf_file_id = table.Column<Guid>(type: "uuid", nullable: true),
                    front_file_id = table.Column<Guid>(type: "uuid", nullable: true),
                    back_file_id = table.Column<Guid>(type: "uuid", nullable: true),
                    revision = table.Column<Guid>(type: "uuid", nullable: false),
                    verified_by_user_id = table.Column<Guid>(type: "uuid", nullable: true),
                    verified_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    created_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    updated_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    tenant_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_guardian_identity_documents", x => x.id);
                    table.UniqueConstraint("ak_guardian_identity_documents_tenant_id", x => new { x.tenant_id, x.id });
                    table.CheckConstraint("ck_guardian_identity_documents_files", "(pdf_file_id IS NOT NULL AND front_file_id IS NULL AND back_file_id IS NULL) OR (pdf_file_id IS NULL AND front_file_id IS NOT NULL AND back_file_id IS NOT NULL AND front_file_id <> back_file_id)");
                    table.CheckConstraint("ck_guardian_identity_documents_verification", "(verified_by_user_id IS NULL AND verified_at_utc IS NULL) OR (verified_by_user_id IS NOT NULL AND verified_at_utc IS NOT NULL)");
                    table.ForeignKey(
                        name: "FK_guardian_identity_documents_guardians_tenant_id_guardian_id",
                        columns: x => new { x.tenant_id, x.guardian_id },
                        principalTable: "guardians",
                        principalColumns: new[] { "tenant_id", "id" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_guardian_identity_documents_stored_files_tenant_id_back_fil~",
                        columns: x => new { x.tenant_id, x.back_file_id },
                        principalTable: "stored_files",
                        principalColumns: new[] { "tenant_id", "id" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_guardian_identity_documents_stored_files_tenant_id_front_fi~",
                        columns: x => new { x.tenant_id, x.front_file_id },
                        principalTable: "stored_files",
                        principalColumns: new[] { "tenant_id", "id" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_guardian_identity_documents_stored_files_tenant_id_pdf_file~",
                        columns: x => new { x.tenant_id, x.pdf_file_id },
                        principalTable: "stored_files",
                        principalColumns: new[] { "tenant_id", "id" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_guardian_identity_documents_tenant_memberships_tenant_id_ve~",
                        columns: x => new { x.tenant_id, x.verified_by_user_id },
                        principalTable: "tenant_memberships",
                        principalColumns: new[] { "tenant_id", "user_id" },
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_guardian_identity_documents_tenant_id_back_file_id",
                table: "guardian_identity_documents",
                columns: new[] { "tenant_id", "back_file_id" });

            migrationBuilder.CreateIndex(
                name: "IX_guardian_identity_documents_tenant_id_front_file_id",
                table: "guardian_identity_documents",
                columns: new[] { "tenant_id", "front_file_id" });

            migrationBuilder.CreateIndex(
                name: "IX_guardian_identity_documents_tenant_id_pdf_file_id",
                table: "guardian_identity_documents",
                columns: new[] { "tenant_id", "pdf_file_id" });

            migrationBuilder.CreateIndex(
                name: "IX_guardian_identity_documents_tenant_id_verified_by_user_id",
                table: "guardian_identity_documents",
                columns: new[] { "tenant_id", "verified_by_user_id" });

            migrationBuilder.CreateIndex(
                name: "ux_guardian_identity_documents_tenant_guardian",
                table: "guardian_identity_documents",
                columns: new[] { "tenant_id", "guardian_id" },
                unique: true);

            migrationBuilder.Sql(PostgresRlsPolicySql.BuildGuardianIdentityUpSql());
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "guardian_identity_documents");

            migrationBuilder.DropColumn(
                name: "purpose",
                table: "stored_files");
        }
    }
}

using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Knorooms.Modules.Common.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddMfaTotpSupport : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "has_multi_factor",
                table: "refresh_tokens",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.CreateTable(
                name: "mfa_login_challenges",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    user_id = table.Column<Guid>(type: "uuid", nullable: false),
                    token_hash = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    expires_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    consumed_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    failed_attempts = table.Column<int>(type: "integer", nullable: false, defaultValue: 0),
                    created_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    updated_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_mfa_login_challenges", x => x.id);
                    table.ForeignKey(
                        name: "FK_mfa_login_challenges_users_user_id",
                        column: x => x.user_id,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "user_mfa_enrollments",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    user_id = table.Column<Guid>(type: "uuid", nullable: false),
                    encrypted_secret = table.Column<string>(type: "character varying(512)", maxLength: 512, nullable: false),
                    is_enabled = table.Column<bool>(type: "boolean", nullable: false, defaultValue: false),
                    enrolled_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    last_used_time_step = table.Column<long>(type: "bigint", nullable: true),
                    failed_attempts = table.Column<int>(type: "integer", nullable: false, defaultValue: 0),
                    locked_until_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    created_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    updated_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_user_mfa_enrollments", x => x.id);
                    table.ForeignKey(
                        name: "FK_user_mfa_enrollments_users_user_id",
                        column: x => x.user_id,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "user_mfa_recovery_codes",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    user_id = table.Column<Guid>(type: "uuid", nullable: false),
                    code_hash = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    used_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    created_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    updated_at_utc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_user_mfa_recovery_codes", x => x.id);
                    table.ForeignKey(
                        name: "FK_user_mfa_recovery_codes_users_user_id",
                        column: x => x.user_id,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "ix_mfa_login_challenges_user_created",
                table: "mfa_login_challenges",
                columns: new[] { "user_id", "created_at_utc" });

            migrationBuilder.CreateIndex(
                name: "ux_mfa_login_challenges_token_hash",
                table: "mfa_login_challenges",
                column: "token_hash",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ux_user_mfa_enrollments_user_id",
                table: "user_mfa_enrollments",
                column: "user_id",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ux_user_mfa_recovery_codes_user_hash",
                table: "user_mfa_recovery_codes",
                columns: new[] { "user_id", "code_hash" },
                unique: true);

            // Secretos TOTP, códigos de recuperación y desafíos MFA pertenecen a la cuenta global;
            // solo los flujos de Identity en contexto de plataforma pueden leerlos o mutarlos.
            migrationBuilder.Sql("""
                ALTER TABLE public.user_mfa_enrollments ENABLE ROW LEVEL SECURITY;
                ALTER TABLE public.user_mfa_enrollments FORCE ROW LEVEL SECURITY;
                CREATE POLICY rls_user_mfa_enrollments_platform
                    ON public.user_mfa_enrollments
                    FOR ALL
                    USING (public.app_execution_mode() = 'platform')
                    WITH CHECK (public.app_execution_mode() = 'platform');

                ALTER TABLE public.user_mfa_recovery_codes ENABLE ROW LEVEL SECURITY;
                ALTER TABLE public.user_mfa_recovery_codes FORCE ROW LEVEL SECURITY;
                CREATE POLICY rls_user_mfa_recovery_codes_platform
                    ON public.user_mfa_recovery_codes
                    FOR ALL
                    USING (public.app_execution_mode() = 'platform')
                    WITH CHECK (public.app_execution_mode() = 'platform');

                ALTER TABLE public.mfa_login_challenges ENABLE ROW LEVEL SECURITY;
                ALTER TABLE public.mfa_login_challenges FORCE ROW LEVEL SECURITY;
                CREATE POLICY rls_mfa_login_challenges_platform
                    ON public.mfa_login_challenges
                    FOR ALL
                    USING (public.app_execution_mode() = 'platform')
                    WITH CHECK (public.app_execution_mode() = 'platform');
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "mfa_login_challenges");

            migrationBuilder.DropTable(
                name: "user_mfa_enrollments");

            migrationBuilder.DropTable(
                name: "user_mfa_recovery_codes");

            migrationBuilder.DropColumn(
                name: "has_multi_factor",
                table: "refresh_tokens");
        }
    }
}

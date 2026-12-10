using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Knorooms.Modules.Common.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddInstitutionSettingsPermissionAndRoleDescriptionLength : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AlterColumn<string>(
                name: "description",
                table: "institution_roles",
                type: "character varying(500)",
                maxLength: 500,
                nullable: false,
                oldClrType: typeof(string),
                oldType: "character varying(400)",
                oldMaxLength: 400);

            migrationBuilder.Sql("""
                INSERT INTO public.permissions (code, name, description, scope, module)
                VALUES (
                    'institution.settings.manage',
                    'Editar datos del colegio',
                    'Permite editar los datos institucionales del colegio desde el portal.',
                    'Institution',
                    'Tenants'
                )
                ON CONFLICT (code) DO NOTHING;

                DO $$
                DECLARE school_id uuid;
                BEGIN
                    FOR school_id IN SELECT id FROM public.institutions LOOP
                        PERFORM set_config('app.execution_mode', 'platform_onboarding', true);
                        PERFORM set_config('app.current_tenant_id', school_id::text, true);
                        INSERT INTO public.institution_role_permissions (id, tenant_id, role_id, permission_code, created_at_utc)
                        SELECT gen_random_uuid(), school_id, r.id, 'institution.settings.manage', now()
                        FROM public.institution_roles r
                        WHERE r.tenant_id = school_id AND r.is_system_role AND r.code = 'InstitutionAdmin'
                        ON CONFLICT (tenant_id, role_id, permission_code) DO NOTHING;
                    END LOOP;
                    PERFORM set_config('app.execution_mode', 'none', true);
                    PERFORM set_config('app.current_tenant_id', '', true);
                END
                $$;
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AlterColumn<string>(
                name: "description",
                table: "institution_roles",
                type: "character varying(400)",
                maxLength: 400,
                nullable: false,
                oldClrType: typeof(string),
                oldType: "character varying(500)",
                oldMaxLength: 500);
        }
    }
}

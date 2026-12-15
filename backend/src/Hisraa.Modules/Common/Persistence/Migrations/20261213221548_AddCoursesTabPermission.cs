using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Hisraa.Modules.Common.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddCoursesTabPermission : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // Pestaña Cursos: la reciben todos los roles que ya usan datos académicos, incluido el
            // Docente del sistema (solo verá sus cursos; el alcance se aplica en el servicio).
            migrationBuilder.Sql("""
                INSERT INTO public.permissions (code, name, description, scope, module) VALUES
                    ('institution.academic.courses.read', 'Ver pestaña Cursos', 'Muestra la pestaña Cursos. Los docentes solo ven los cursos donde imparten clase o son tutores.', 'Institution', 'Academic')
                ON CONFLICT (code) DO NOTHING;

                DO $$
                DECLARE school_id uuid;
                BEGIN
                    FOR school_id IN SELECT id FROM public.institutions LOOP
                        PERFORM set_config('app.execution_mode', 'platform_onboarding', true);
                        PERFORM set_config('app.current_tenant_id', school_id::text, true);
                        INSERT INTO public.institution_role_permissions (id, tenant_id, role_id, permission_code, created_at_utc)
                        SELECT gen_random_uuid(), school_id, rp.role_id, 'institution.academic.courses.read', now()
                        FROM public.institution_role_permissions rp
                        WHERE rp.tenant_id = school_id AND rp.permission_code = 'institution.academic.read'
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
            migrationBuilder.Sql("""
                DO $$
                DECLARE school_id uuid;
                BEGIN
                    FOR school_id IN SELECT id FROM public.institutions LOOP
                        PERFORM set_config('app.execution_mode', 'platform_onboarding', true);
                        PERFORM set_config('app.current_tenant_id', school_id::text, true);
                        DELETE FROM public.institution_role_permissions
                        WHERE tenant_id = school_id AND permission_code = 'institution.academic.courses.read';
                    END LOOP;
                    PERFORM set_config('app.execution_mode', 'none', true);
                    PERFORM set_config('app.current_tenant_id', '', true);
                END
                $$;
                DELETE FROM public.permissions WHERE code = 'institution.academic.courses.read';
                """);
        }
    }
}

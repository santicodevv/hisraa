using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Hisraa.Modules.Common.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddTabVisibilityPermissions : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // Permisos de visibilidad por pestaña. Los roles que ya veían esas pestañas reciben el
            // permiso equivalente (sin cambios para ellos); el rol Docente del sistema deja de ver
            // Estudiantes y la organización académica, y conserva los datos para sus selectores.
            migrationBuilder.Sql("""
                INSERT INTO public.permissions (code, name, description, scope, module) VALUES
                    ('institution.academic.years.read', 'Ver pestaña Años escolares', 'Muestra la pestaña Años escolares y sus períodos.', 'Institution', 'Academic'),
                    ('institution.academic.grades.read', 'Ver pestaña Grados y secciones', 'Muestra la pestaña Grados y secciones, con sus tutores.', 'Institution', 'Academic'),
                    ('institution.academic.subjects.read', 'Ver pestaña Materias', 'Muestra la pestaña Materias.', 'Institution', 'Academic'),
                    ('institution.academic.assignments.read', 'Ver pestaña Carga docente', 'Muestra la pestaña Carga docente con las asignaciones de cada docente.', 'Institution', 'Academic'),
                    ('institution.guardians.read', 'Ver pestaña Responsables', 'Muestra la pestaña Responsables y permite consultar los responsables familiares.', 'Institution', 'Students')
                ON CONFLICT (code) DO NOTHING;

                UPDATE public.permissions
                SET name = 'Ver pestaña Estudiantes',
                    description = 'Muestra la pestaña Estudiantes y permite consultar los expedientes estudiantiles.'
                WHERE code = 'institution.students.read';

                UPDATE public.permissions
                SET name = 'Usar datos académicos',
                    description = 'Permite usar años, secciones y asignaturas en asistencia, calificaciones y matrícula. No abre ninguna pestaña por sí solo.'
                WHERE code = 'institution.academic.read';

                DO $$
                DECLARE school_id uuid;
                BEGIN
                    FOR school_id IN SELECT id FROM public.institutions LOOP
                        PERFORM set_config('app.execution_mode', 'platform_onboarding', true);
                        PERFORM set_config('app.current_tenant_id', school_id::text, true);

                        -- Docente del sistema: sin pestaña Estudiantes.
                        DELETE FROM public.institution_role_permissions rp
                        USING public.institution_roles r
                        WHERE rp.tenant_id = school_id AND r.tenant_id = school_id AND rp.role_id = r.id
                          AND r.is_system_role AND r.code = 'Teacher'
                          AND rp.permission_code = 'institution.students.read';

                        -- Resto de roles: conservan las pestañas académicas que ya veían.
                        INSERT INTO public.institution_role_permissions (id, tenant_id, role_id, permission_code, created_at_utc)
                        SELECT gen_random_uuid(), school_id, rp.role_id, tab.code, now()
                        FROM public.institution_role_permissions rp
                        JOIN public.institution_roles r ON r.id = rp.role_id AND r.tenant_id = school_id
                        CROSS JOIN (VALUES
                            ('institution.academic.years.read'),
                            ('institution.academic.grades.read'),
                            ('institution.academic.subjects.read'),
                            ('institution.academic.assignments.read')) AS tab(code)
                        WHERE rp.tenant_id = school_id
                          AND rp.permission_code = 'institution.academic.read'
                          AND NOT (r.is_system_role AND r.code = 'Teacher')
                        ON CONFLICT (tenant_id, role_id, permission_code) DO NOTHING;

                        -- Resto de roles: conservan la pestaña Responsables.
                        INSERT INTO public.institution_role_permissions (id, tenant_id, role_id, permission_code, created_at_utc)
                        SELECT gen_random_uuid(), school_id, rp.role_id, 'institution.guardians.read', now()
                        FROM public.institution_role_permissions rp
                        JOIN public.institution_roles r ON r.id = rp.role_id AND r.tenant_id = school_id
                        WHERE rp.tenant_id = school_id
                          AND rp.permission_code = 'institution.students.read'
                          AND NOT (r.is_system_role AND r.code = 'Teacher')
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
                        WHERE tenant_id = school_id AND permission_code IN (
                            'institution.academic.years.read', 'institution.academic.grades.read',
                            'institution.academic.subjects.read', 'institution.academic.assignments.read',
                            'institution.guardians.read');

                        INSERT INTO public.institution_role_permissions (id, tenant_id, role_id, permission_code, created_at_utc)
                        SELECT gen_random_uuid(), school_id, r.id, 'institution.students.read', now()
                        FROM public.institution_roles r
                        WHERE r.tenant_id = school_id AND r.is_system_role AND r.code = 'Teacher'
                        ON CONFLICT (tenant_id, role_id, permission_code) DO NOTHING;
                    END LOOP;
                    PERFORM set_config('app.execution_mode', 'none', true);
                    PERFORM set_config('app.current_tenant_id', '', true);
                END
                $$;

                DELETE FROM public.permissions WHERE code IN (
                    'institution.academic.years.read', 'institution.academic.grades.read',
                    'institution.academic.subjects.read', 'institution.academic.assignments.read',
                    'institution.guardians.read');

                UPDATE public.permissions
                SET name = 'Consultar expedientes estudiantiles',
                    description = 'Permite consultar estudiantes y responsables autorizados.'
                WHERE code = 'institution.students.read';

                UPDATE public.permissions
                SET name = 'Consultar organización académica',
                    description = 'Permite consultar años escolares, grados, secciones y asignaturas.'
                WHERE code = 'institution.academic.read';
                """);
        }
    }
}

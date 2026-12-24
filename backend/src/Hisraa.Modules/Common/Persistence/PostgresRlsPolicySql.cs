using System.Globalization;

namespace Hisraa.Modules.Common.Persistence;

/// <summary>
/// DefiniciÃ³n declarativa y auditable de las funciones y polÃ­ticas Row-Level Security (RLS) de PostgreSQL.
/// Se incorpora en la migraciÃ³n inicial de EF Core y se ejecuta sobre PostgreSQL real.
/// </summary>
public static partial class PostgresRlsPolicySql
{
    private static readonly string[] StrictlyIsolatedTenantTables =
    [
        "students",
        "guardians",
        "student_guardian_links",
        "academic_years",
        "grade_levels",
        "school_sections",
        "subjects",
        "teacher_assignments",
        "student_enrollments",
        "attendance_records",
        "evaluation_policy_versions",
        "grade_entries",
        "report_card_snapshots"
    ];

    private static readonly string[] OnboardingAwareTenantTables =
    [
        "institution_roles",
        "institution_role_permissions",
        "tenant_membership_roles"
    ];

    // Estas tablas se crean en migraciones posteriores; no se incluyen en el generador inicial.
    private static readonly string[] TeacherOwnedTenantTables = ["course_attendance_records"];

    public static string BuildUpSql()
    {
        var sb = new System.Text.StringBuilder();

        sb.AppendLine("""
            -- Funciones auxiliares estables para leer el contexto de tenant/usuario establecido con set_config
            CREATE OR REPLACE FUNCTION public.app_current_tenant_id()
            RETURNS uuid
            LANGUAGE sql
            STABLE
            AS $$
                SELECT CASE
                    WHEN NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL THEN NULL::uuid
                    ELSE NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
                END;
            $$;

            CREATE OR REPLACE FUNCTION public.app_current_user_id()
            RETURNS uuid
            LANGUAGE sql
            STABLE
            AS $$
                SELECT CASE
                    WHEN NULLIF(current_setting('app.current_user_id', true), '') IS NULL THEN NULL::uuid
                    ELSE NULLIF(current_setting('app.current_user_id', true), '')::uuid
                END;
            $$;

            CREATE OR REPLACE FUNCTION public.app_execution_mode()
            RETURNS text
            LANGUAGE sql
            STABLE
            AS $$
                SELECT COALESCE(NULLIF(current_setting('app.execution_mode', true), ''), 'none');
            $$;
            """);

        // 1. Tablas acadÃ©micas e institucionales estrictas: NI SIQUIERA plataforma global puede leer/escribir sin tenant activo.
        foreach (var table in StrictlyIsolatedTenantTables)
        {
            sb.AppendLine(CultureInfo.InvariantCulture, $"""
                ALTER TABLE public.{table} ENABLE ROW LEVEL SECURITY;
                ALTER TABLE public.{table} FORCE ROW LEVEL SECURITY;
                DROP POLICY IF EXISTS rls_{table}_tenant_isolation ON public.{table};
                CREATE POLICY rls_{table}_tenant_isolation ON public.{table}
                    FOR ALL
                    USING (
                        public.app_execution_mode() = 'tenant'
                        AND public.app_current_tenant_id() IS NOT NULL
                        AND tenant_id = public.app_current_tenant_id()
                    )
                    WITH CHECK (
                        public.app_execution_mode() = 'tenant'
                        AND public.app_current_tenant_id() IS NOT NULL
                        AND tenant_id = public.app_current_tenant_id()
                    );
                """);
        }

        // 2. Tablas de roles institucionales: accesibles en el tenant activo o durante el alta inicial de instituciÃ³n (platform_onboarding).
        foreach (var table in OnboardingAwareTenantTables)
        {
            sb.AppendLine(CultureInfo.InvariantCulture, $"""
                ALTER TABLE public.{table} ENABLE ROW LEVEL SECURITY;
                ALTER TABLE public.{table} FORCE ROW LEVEL SECURITY;
                DROP POLICY IF EXISTS rls_{table}_tenant_isolation ON public.{table};
                CREATE POLICY rls_{table}_tenant_isolation ON public.{table}
                    FOR ALL
                    USING (
                        (public.app_execution_mode() = 'tenant' AND public.app_current_tenant_id() IS NOT NULL AND tenant_id = public.app_current_tenant_id())
                        OR (public.app_execution_mode() = 'platform_onboarding' AND public.app_current_tenant_id() IS NOT NULL AND tenant_id = public.app_current_tenant_id())
                    )
                    WITH CHECK (
                        (public.app_execution_mode() = 'tenant' AND public.app_current_tenant_id() IS NOT NULL AND tenant_id = public.app_current_tenant_id())
                        OR (public.app_execution_mode() = 'platform_onboarding' AND public.app_current_tenant_id() IS NOT NULL AND tenant_id = public.app_current_tenant_id())
                    );
                """);
        }

        // 3. MembresÃ­as por instituciÃ³n: lectura permitida al propio usuario (para /api/me) o al tenant activo; escritura solo al tenant activo o platform_onboarding.
        sb.AppendLine("""
            ALTER TABLE public.tenant_memberships ENABLE ROW LEVEL SECURITY;
            ALTER TABLE public.tenant_memberships FORCE ROW LEVEL SECURITY;
            DROP POLICY IF EXISTS rls_tenant_memberships_select ON public.tenant_memberships;
            DROP POLICY IF EXISTS rls_tenant_memberships_write ON public.tenant_memberships;

            CREATE POLICY rls_tenant_memberships_select ON public.tenant_memberships
                FOR SELECT
                USING (
                    (public.app_execution_mode() IN ('tenant', 'platform_onboarding') AND public.app_current_tenant_id() IS NOT NULL AND tenant_id = public.app_current_tenant_id())
                    OR (public.app_current_user_id() IS NOT NULL AND user_id = public.app_current_user_id())
                );

            CREATE POLICY rls_tenant_memberships_write ON public.tenant_memberships
                FOR ALL
                USING (
                    public.app_execution_mode() IN ('tenant', 'platform_onboarding')
                    AND public.app_current_tenant_id() IS NOT NULL
                    AND tenant_id = public.app_current_tenant_id()
                )
                WITH CHECK (
                    public.app_execution_mode() IN ('tenant', 'platform_onboarding')
                    AND public.app_current_tenant_id() IS NOT NULL
                    AND tenant_id = public.app_current_tenant_id()
                );
            """);

        // 4. Concesiones de acceso temporal de soporte: visibles/modificables por el colegio propietario o en modo acotado platform_support.
        sb.AppendLine("""
            ALTER TABLE public.support_access_grants ENABLE ROW LEVEL SECURITY;
            ALTER TABLE public.support_access_grants FORCE ROW LEVEL SECURITY;
            DROP POLICY IF EXISTS rls_support_access_grants_policy ON public.support_access_grants;

            CREATE POLICY rls_support_access_grants_policy ON public.support_access_grants
                FOR ALL
                USING (
                    (public.app_execution_mode() = 'tenant' AND public.app_current_tenant_id() IS NOT NULL AND tenant_id = public.app_current_tenant_id())
                    OR public.app_execution_mode() = 'platform_support'
                )
                WITH CHECK (
                    (public.app_execution_mode() = 'tenant' AND public.app_current_tenant_id() IS NOT NULL AND tenant_id = public.app_current_tenant_id())
                    OR public.app_execution_mode() = 'platform_support'
                );
            """);

        // 5. BitÃ¡cora de auditorÃ­a: cada tenant solo puede leer sus propios registros; plataforma global lee auditorÃ­a global; inserciÃ³n permitida en modos vÃ¡lidos.
        sb.AppendLine("""
            ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
            ALTER TABLE public.audit_logs FORCE ROW LEVEL SECURITY;
            DROP POLICY IF EXISTS rls_audit_logs_select ON public.audit_logs;
            DROP POLICY IF EXISTS rls_audit_logs_insert ON public.audit_logs;

            CREATE POLICY rls_audit_logs_select ON public.audit_logs
                FOR SELECT
                USING (
                    (public.app_execution_mode() = 'tenant' AND public.app_current_tenant_id() IS NOT NULL AND tenant_id = public.app_current_tenant_id())
                    OR public.app_execution_mode() IN ('platform', 'platform_onboarding', 'platform_support')
                );

            CREATE POLICY rls_audit_logs_insert ON public.audit_logs
                FOR INSERT
                WITH CHECK (
                    (public.app_execution_mode() = 'tenant' AND public.app_current_tenant_id() IS NOT NULL AND tenant_id = public.app_current_tenant_id())
                    OR public.app_execution_mode() IN ('platform', 'platform_onboarding', 'platform_support')
                );
            """);

        return sb.ToString();
    }

    public static string BuildCourseAttendanceUpSql()
    {
        var sb = new System.Text.StringBuilder();
        foreach (var table in TeacherOwnedTenantTables)
        {
            sb.AppendLine(CultureInfo.InvariantCulture, $"""
                ALTER TABLE public.{table} ENABLE ROW LEVEL SECURITY;
                ALTER TABLE public.{table} FORCE ROW LEVEL SECURITY;
                CREATE POLICY rls_{table}_teacher_isolation ON public.{table}
                FOR ALL USING (
                    public.app_execution_mode() = 'tenant'
                    AND public.app_current_tenant_id() IS NOT NULL
                    AND tenant_id = public.app_current_tenant_id()
                    AND EXISTS (
                        SELECT 1 FROM public.tenant_memberships membership
                        WHERE membership.tenant_id = {table}.tenant_id
                          AND membership.id = {table}.recorded_by_membership_id
                          AND membership.user_id = public.app_current_user_id()
                          AND membership.status = 'Active'
                    )
                ) WITH CHECK (
                    public.app_execution_mode() = 'tenant'
                    AND public.app_current_tenant_id() IS NOT NULL
                    AND tenant_id = public.app_current_tenant_id()
                    AND EXISTS (
                        SELECT 1 FROM public.tenant_memberships membership
                        JOIN public.teacher_assignments assignment
                          ON assignment.tenant_id = membership.tenant_id
                         AND assignment.teacher_membership_id = membership.id
                        WHERE membership.tenant_id = {table}.tenant_id
                          AND membership.id = {table}.recorded_by_membership_id
                          AND membership.user_id = public.app_current_user_id()
                          AND membership.status = 'Active'
                          AND assignment.id = {table}.teacher_assignment_id
                          AND assignment.section_id = {table}.section_id
                    )
                );
                """);
        }

        return sb.ToString();
    }

    public static string BuildGuardianIdentityUpSql() => """
        ALTER TABLE public.guardian_identity_documents ENABLE ROW LEVEL SECURITY;
        ALTER TABLE public.guardian_identity_documents FORCE ROW LEVEL SECURITY;
        CREATE POLICY rls_guardian_identity_documents_tenant_isolation
        ON public.guardian_identity_documents
        FOR ALL USING (
            public.app_execution_mode() = 'tenant'
            AND public.app_current_tenant_id() IS NOT NULL
            AND tenant_id = public.app_current_tenant_id()
        ) WITH CHECK (
            public.app_execution_mode() = 'tenant'
            AND public.app_current_tenant_id() IS NOT NULL
            AND tenant_id = public.app_current_tenant_id()
        );
        """;

    public static string BuildAdmissionApplicationsUpSql() => """
        ALTER TABLE public.admission_applications ENABLE ROW LEVEL SECURITY;
        ALTER TABLE public.admission_applications FORCE ROW LEVEL SECURITY;
        CREATE POLICY rls_admission_applications_tenant_isolation
        ON public.admission_applications
        FOR ALL USING (
            public.app_execution_mode() = 'tenant'
            AND public.app_current_tenant_id() IS NOT NULL
            AND tenant_id = public.app_current_tenant_id()
        ) WITH CHECK (
            public.app_execution_mode() = 'tenant'
            AND public.app_current_tenant_id() IS NOT NULL
            AND tenant_id = public.app_current_tenant_id()
        );
        """;

    public static string BuildReinscriptionsUpSql() => """
        ALTER TABLE public.promotion_rules ENABLE ROW LEVEL SECURITY;
        ALTER TABLE public.promotion_rules FORCE ROW LEVEL SECURITY;
        CREATE POLICY rls_promotion_rules_tenant_isolation
        ON public.promotion_rules
        FOR ALL USING (
            public.app_execution_mode() = 'tenant'
            AND public.app_current_tenant_id() IS NOT NULL
            AND tenant_id = public.app_current_tenant_id()
        ) WITH CHECK (
            public.app_execution_mode() = 'tenant'
            AND public.app_current_tenant_id() IS NOT NULL
            AND tenant_id = public.app_current_tenant_id()
        );
        ALTER TABLE public.student_reinscriptions ENABLE ROW LEVEL SECURITY;
        ALTER TABLE public.student_reinscriptions FORCE ROW LEVEL SECURITY;
        CREATE POLICY rls_student_reinscriptions_tenant_isolation
        ON public.student_reinscriptions
        FOR ALL USING (
            public.app_execution_mode() = 'tenant'
            AND public.app_current_tenant_id() IS NOT NULL
            AND tenant_id = public.app_current_tenant_id()
        ) WITH CHECK (
            public.app_execution_mode() = 'tenant'
            AND public.app_current_tenant_id() IS NOT NULL
            AND tenant_id = public.app_current_tenant_id()
        );
        """;

    public static string BuildSubjectRecoveriesUpSql() => """
        ALTER TABLE public.subject_recoveries ENABLE ROW LEVEL SECURITY;
        ALTER TABLE public.subject_recoveries FORCE ROW LEVEL SECURITY;
        CREATE POLICY rls_subject_recoveries_tenant_isolation
        ON public.subject_recoveries
        FOR ALL USING (
            public.app_execution_mode() = 'tenant'
            AND public.app_current_tenant_id() IS NOT NULL
            AND tenant_id = public.app_current_tenant_id()
        ) WITH CHECK (
            public.app_execution_mode() = 'tenant'
            AND public.app_current_tenant_id() IS NOT NULL
            AND tenant_id = public.app_current_tenant_id()
        );
        """;

    public static string BuildPromotionDecisionsUpSql() => """
        ALTER TABLE public.promotion_decisions ENABLE ROW LEVEL SECURITY;
        ALTER TABLE public.promotion_decisions FORCE ROW LEVEL SECURITY;
        CREATE POLICY rls_promotion_decisions_tenant_isolation
        ON public.promotion_decisions
        FOR ALL USING (
            public.app_execution_mode() = 'tenant'
            AND public.app_current_tenant_id() IS NOT NULL
            AND tenant_id = public.app_current_tenant_id()
        ) WITH CHECK (
            public.app_execution_mode() = 'tenant'
            AND public.app_current_tenant_id() IS NOT NULL
            AND tenant_id = public.app_current_tenant_id()
        );
        """;

    /// <summary>Catálogo de técnicas y su plan por grado: aislamiento estricto por colegio.</summary>
    public static string BuildTechnicalTracksUpSql() => BuildStrictTenantIsolationSql("technical_tracks", "technical_track_subjects");

    /// <summary>Grupos técnicos (clase de una técnica en un grado y año): aislamiento estricto por colegio.</summary>
    public static string BuildTechnicalGroupsUpSql() => BuildStrictTenantIsolationSql("technical_groups");

    private static string BuildStrictTenantIsolationSql(params string[] tables) => string.Join("\n", tables.Select(table => $$"""
        ALTER TABLE public.{{table}} ENABLE ROW LEVEL SECURITY;
        ALTER TABLE public.{{table}} FORCE ROW LEVEL SECURITY;
        CREATE POLICY rls_{{table}}_tenant_isolation
        ON public.{{table}}
        FOR ALL USING (
            public.app_execution_mode() = 'tenant'
            AND public.app_current_tenant_id() IS NOT NULL
            AND tenant_id = public.app_current_tenant_id()
        ) WITH CHECK (
            public.app_execution_mode() = 'tenant'
            AND public.app_current_tenant_id() IS NOT NULL
            AND tenant_id = public.app_current_tenant_id()
        );
        """));

    public static string BuildGradeLevelSubjectsUpSql() => """
        ALTER TABLE public.grade_level_subjects ENABLE ROW LEVEL SECURITY;
        ALTER TABLE public.grade_level_subjects FORCE ROW LEVEL SECURITY;
        CREATE POLICY rls_grade_level_subjects_tenant_isolation
        ON public.grade_level_subjects
        FOR ALL USING (
            public.app_execution_mode() = 'tenant'
            AND public.app_current_tenant_id() IS NOT NULL
            AND tenant_id = public.app_current_tenant_id()
        ) WITH CHECK (
            public.app_execution_mode() = 'tenant'
            AND public.app_current_tenant_id() IS NOT NULL
            AND tenant_id = public.app_current_tenant_id()
        );
        """;

    public static string BuildPendingExamAttemptsUpSql() => """
        ALTER TABLE public.pending_exam_attempts ENABLE ROW LEVEL SECURITY;
        ALTER TABLE public.pending_exam_attempts FORCE ROW LEVEL SECURITY;
        CREATE POLICY rls_pending_exam_attempts_tenant_isolation
        ON public.pending_exam_attempts
        FOR ALL USING (
            public.app_execution_mode() = 'tenant'
            AND public.app_current_tenant_id() IS NOT NULL
            AND tenant_id = public.app_current_tenant_id()
        ) WITH CHECK (
            public.app_execution_mode() = 'tenant'
            AND public.app_current_tenant_id() IS NOT NULL
            AND tenant_id = public.app_current_tenant_id()
        );
        """;

    public static string BuildInvitationUpSql() => """
        ALTER TABLE public.administrator_invitations ENABLE ROW LEVEL SECURITY;
        ALTER TABLE public.administrator_invitations FORCE ROW LEVEL SECURITY;
        CREATE POLICY rls_administrator_invitations ON public.administrator_invitations
        FOR ALL USING (
            public.app_execution_mode() IN ('tenant', 'platform_onboarding')
            AND tenant_id = public.app_current_tenant_id()
        ) WITH CHECK (
            public.app_execution_mode() IN ('tenant', 'platform_onboarding')
            AND tenant_id = public.app_current_tenant_id()
        );
        """;

    public static string BuildStaffInvitationUpSql() => """
        ALTER TABLE public.institution_staff_invitations ENABLE ROW LEVEL SECURITY;
        ALTER TABLE public.institution_staff_invitations FORCE ROW LEVEL SECURITY;
        DROP POLICY IF EXISTS rls_institution_staff_invitations ON public.institution_staff_invitations;
        CREATE POLICY rls_institution_staff_invitations ON public.institution_staff_invitations
        FOR ALL USING (
            public.app_execution_mode() IN ('tenant', 'platform_onboarding')
            AND public.app_current_tenant_id() IS NOT NULL
            AND tenant_id = public.app_current_tenant_id()
        ) WITH CHECK (
            public.app_execution_mode() IN ('tenant', 'platform_onboarding')
            AND public.app_current_tenant_id() IS NOT NULL
            AND tenant_id = public.app_current_tenant_id()
        );

        ALTER TABLE public.institution_staff_invitation_roles ENABLE ROW LEVEL SECURITY;
        ALTER TABLE public.institution_staff_invitation_roles FORCE ROW LEVEL SECURITY;
        DROP POLICY IF EXISTS rls_institution_staff_invitation_roles ON public.institution_staff_invitation_roles;
        CREATE POLICY rls_institution_staff_invitation_roles ON public.institution_staff_invitation_roles
        FOR ALL USING (
            public.app_execution_mode() IN ('tenant', 'platform_onboarding')
            AND public.app_current_tenant_id() IS NOT NULL
            AND tenant_id = public.app_current_tenant_id()
        ) WITH CHECK (
            public.app_execution_mode() IN ('tenant', 'platform_onboarding')
            AND public.app_current_tenant_id() IS NOT NULL
            AND tenant_id = public.app_current_tenant_id()
        );
        """;
    public static string BuildCommercialUpSql() => """
        ALTER TABLE public.plan_versions ENABLE ROW LEVEL SECURITY;
        ALTER TABLE public.plan_versions FORCE ROW LEVEL SECURITY;
        CREATE POLICY rls_plans_read ON public.plan_versions FOR SELECT USING (public.app_execution_mode() IN ('platform', 'platform_commercial', 'tenant'));
        CREATE POLICY rls_plans_insert ON public.plan_versions FOR INSERT WITH CHECK (public.app_execution_mode() = 'platform');
        ALTER TABLE public.institution_subscriptions ENABLE ROW LEVEL SECURITY;
        ALTER TABLE public.institution_subscriptions FORCE ROW LEVEL SECURITY;
        CREATE POLICY rls_subscriptions_read ON public.institution_subscriptions FOR SELECT USING
            (public.app_execution_mode() IN ('tenant', 'platform_commercial') AND tenant_id = public.app_current_tenant_id());
        CREATE POLICY rls_subscriptions_write ON public.institution_subscriptions FOR ALL USING
            (public.app_execution_mode() = 'platform_commercial' AND tenant_id = public.app_current_tenant_id()) WITH CHECK
            (public.app_execution_mode() = 'platform_commercial' AND tenant_id = public.app_current_tenant_id());
        ALTER TABLE public.subscription_module_overrides ENABLE ROW LEVEL SECURITY;
        ALTER TABLE public.subscription_module_overrides FORCE ROW LEVEL SECURITY;
        CREATE POLICY rls_overrides_read ON public.subscription_module_overrides FOR SELECT USING
            (public.app_execution_mode() IN ('tenant', 'platform_commercial') AND tenant_id = public.app_current_tenant_id());
        CREATE POLICY rls_overrides_write ON public.subscription_module_overrides FOR ALL USING
            (public.app_execution_mode() = 'platform_commercial' AND tenant_id = public.app_current_tenant_id()) WITH CHECK
            (public.app_execution_mode() = 'platform_commercial' AND tenant_id = public.app_current_tenant_id());
        CREATE POLICY rls_audit_commercial_insert ON public.audit_logs FOR INSERT WITH CHECK
            (public.app_execution_mode() = 'platform_commercial' AND tenant_id = public.app_current_tenant_id());
        """;

    public static string BuildInstitutionModulesUpSql() => """
        ALTER TABLE public.institution_module_settings ENABLE ROW LEVEL SECURITY;
        ALTER TABLE public.institution_module_settings FORCE ROW LEVEL SECURITY;
        CREATE POLICY rls_module_settings_read ON public.institution_module_settings FOR SELECT USING
            ((public.app_execution_mode() IN ('tenant','platform_commercial') AND tenant_id = public.app_current_tenant_id()) OR public.app_execution_mode() = 'platform_directory');
        CREATE POLICY rls_module_settings_write ON public.institution_module_settings FOR ALL USING
            (public.app_execution_mode() = 'platform_commercial' AND tenant_id = public.app_current_tenant_id()) WITH CHECK
            (public.app_execution_mode() = 'platform_commercial' AND tenant_id = public.app_current_tenant_id());
        CREATE POLICY rls_directory_memberships ON public.tenant_memberships FOR SELECT USING (public.app_execution_mode() = 'platform_directory');
        CREATE POLICY rls_directory_membership_roles ON public.tenant_membership_roles FOR SELECT USING (public.app_execution_mode() = 'platform_directory');
        CREATE POLICY rls_directory_roles ON public.institution_roles FOR SELECT USING (public.app_execution_mode() = 'platform_directory');
        CREATE POLICY rls_directory_invitations ON public.administrator_invitations FOR SELECT USING (public.app_execution_mode() = 'platform_directory');
        -- La copia se ejecuta por colegio con el contexto restringido del rol migrador.
        DO $$ DECLARE inst record; BEGIN
          FOR inst IN SELECT id FROM public.institutions LOOP
            PERFORM set_config('app.execution_mode','platform_commercial',true);
            PERFORM set_config('app.current_tenant_id',inst.id::text,true);
            INSERT INTO public.institution_module_settings (id, tenant_id, enabled_modules, max_active_students, max_sections, created_at_utc)
            SELECT i.id, i.id, CASE WHEN s.status = 'Active' AND s.starts_at_utc <= now() AND s.ends_at_utc > now() THEN
              ARRAY(SELECT DISTINCT codes.code FROM unnest(COALESCE(p.modules, ARRAY[]::text[]) || ARRAY(SELECT o.code FROM public.subscription_module_overrides o WHERE o.tenant_id=i.id AND o.enabled)) AS codes(code)
                WHERE codes.code <> 'moodle' AND NOT EXISTS (SELECT 1 FROM public.subscription_module_overrides o WHERE o.tenant_id=i.id AND o.code=codes.code AND NOT o.enabled))
              ELSE ARRAY[]::text[] END, p.max_active_students, p.max_sections, now()
            FROM public.institutions i LEFT JOIN public.institution_subscriptions s ON s.tenant_id=i.id LEFT JOIN public.plan_versions p ON p.id=s.plan_version_id WHERE i.id=inst.id;
          END LOOP;
          PERFORM set_config('app.execution_mode','none',true); PERFORM set_config('app.current_tenant_id','',true);
        END $$;
        """;

    public static string BuildDownSql()
    {
        var sb = new System.Text.StringBuilder();

        foreach (var table in StrictlyIsolatedTenantTables.Concat(OnboardingAwareTenantTables))
        {
            sb.AppendLine(CultureInfo.InvariantCulture, $"DROP POLICY IF EXISTS rls_{table}_tenant_isolation ON public.{table};");
            sb.AppendLine(CultureInfo.InvariantCulture, $"ALTER TABLE public.{table} NO FORCE ROW LEVEL SECURITY;");
            sb.AppendLine(CultureInfo.InvariantCulture, $"ALTER TABLE public.{table} DISABLE ROW LEVEL SECURITY;");
        }

        sb.AppendLine("""
            DROP POLICY IF EXISTS rls_tenant_memberships_select ON public.tenant_memberships;
            DROP POLICY IF EXISTS rls_tenant_memberships_write ON public.tenant_memberships;
            ALTER TABLE public.tenant_memberships NO FORCE ROW LEVEL SECURITY;
            ALTER TABLE public.tenant_memberships DISABLE ROW LEVEL SECURITY;

            DROP POLICY IF EXISTS rls_support_access_grants_policy ON public.support_access_grants;
            ALTER TABLE public.support_access_grants NO FORCE ROW LEVEL SECURITY;
            ALTER TABLE public.support_access_grants DISABLE ROW LEVEL SECURITY;

            DROP POLICY IF EXISTS rls_audit_logs_select ON public.audit_logs;
            DROP POLICY IF EXISTS rls_audit_logs_insert ON public.audit_logs;
            ALTER TABLE public.audit_logs NO FORCE ROW LEVEL SECURITY;
            ALTER TABLE public.audit_logs DISABLE ROW LEVEL SECURITY;

            DROP FUNCTION IF EXISTS public.app_execution_mode();
            DROP FUNCTION IF EXISTS public.app_current_user_id();
            DROP FUNCTION IF EXISTS public.app_current_tenant_id();
            """);

        return sb.ToString();
    }
}

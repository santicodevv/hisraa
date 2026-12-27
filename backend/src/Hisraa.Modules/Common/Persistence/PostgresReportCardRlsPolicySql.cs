namespace Hisraa.Modules.Common.Persistence;

/// <summary>
/// Boletín por período. La administración con permiso de boletines lee las notas ya publicadas; el tutor lee las de su
/// sección en cuanto todas las materias publican ese período. Un docente sigue sin ver las notas de otro, y los
/// borradores (grade_entries) siguen siendo solo de su autor.
/// </summary>
public static partial class PostgresRlsPolicySql
{
    public static string BuildPeriodReportCardsUpSql() => """
        -- Personal administrativo: un rol distinto de docente y familia que tenga el permiso de boletines.
        CREATE OR REPLACE FUNCTION public.app_report_cards_office()
        RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = pg_catalog, public AS $$
            SELECT public.app_execution_mode() = 'tenant' AND public.app_current_tenant_id() IS NOT NULL
                AND EXISTS (SELECT 1 FROM public.tenant_memberships m JOIN public.users u ON u.id = m.user_id
                    JOIN public.tenant_membership_roles mr ON mr.tenant_id = m.tenant_id AND mr.membership_id = m.id
                    JOIN public.institution_roles r ON r.tenant_id = mr.tenant_id AND r.id = mr.role_id
                    JOIN public.institution_role_permissions rp ON rp.tenant_id = r.tenant_id AND rp.role_id = r.id
                    WHERE m.tenant_id = public.app_current_tenant_id() AND m.user_id = public.app_current_user_id()
                    AND m.status = 'Active' AND u.is_active AND r.code NOT IN ('Teacher', 'Guardian')
                    AND rp.permission_code = 'institution.report-cards.read');
        $$;

        CREATE OR REPLACE FUNCTION public.app_report_card_tutor(p_tenant uuid, p_enrollment uuid)
        RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = pg_catalog, public AS $$
            SELECT EXISTS (SELECT 1 FROM public.student_enrollments e
                WHERE e.tenant_id = p_tenant AND e.id = p_enrollment
                AND public.app_grading_is_current_tutor(e.tenant_id, e.section_id));
        $$;

        -- El tutor ve un período cuando ninguna materia de la sección queda por publicarlo. Los módulos técnicos los exige
        -- el servicio, por estudiante: la base no sabe si el colegio tiene ese módulo activo.
        CREATE OR REPLACE FUNCTION public.app_report_card_period_released(p_tenant uuid, p_enrollment uuid, p_period text)
        RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = pg_catalog, public AS $$
            SELECT public.app_report_card_tutor(p_tenant, p_enrollment)
                AND EXISTS (SELECT 1 FROM public.student_enrollments e
                    WHERE e.tenant_id = p_tenant AND e.id = p_enrollment AND NOT EXISTS (
                        SELECT 1 FROM public.teacher_assignments a
                        WHERE a.tenant_id = e.tenant_id AND a.section_id = e.section_id AND NOT EXISTS (
                            SELECT 1 FROM public.grade_period_publications p
                            WHERE p.tenant_id = a.tenant_id AND p.teacher_assignment_id = a.id
                            AND p.period_code = p_period AND p.is_current)));
        $$;

        DROP POLICY rls_published_scores_read ON public.published_grade_scores;
        CREATE POLICY rls_published_scores_read ON public.published_grade_scores FOR SELECT USING (
            EXISTS (SELECT 1 FROM public.grade_period_publications p WHERE p.tenant_id = published_grade_scores.tenant_id AND p.id = publication_id
                AND ((p.is_current AND (SELECT public.app_report_cards_office()))
                    OR public.app_grading_owns_membership(p.tenant_id, p.published_by_membership_id)
                    OR (p.is_current AND public.app_report_card_period_released(p.tenant_id, enrollment_id, p.period_code)))));

        DROP POLICY rls_section_final_reviews_read ON public.section_final_reviews;
        CREATE POLICY rls_section_final_reviews_read ON public.section_final_reviews FOR SELECT USING (
            public.app_grading_is_current_tutor(tenant_id, section_id)
            OR (tenant_id = public.app_current_tenant_id() AND (SELECT public.app_report_cards_office())));

        DROP POLICY rls_report_card_snapshots_private_read ON public.report_card_snapshots;
        CREATE POLICY rls_report_card_snapshots_private_read ON public.report_card_snapshots FOR SELECT USING (
            (tenant_id = public.app_current_tenant_id() AND final_review_id IS NOT NULL AND (SELECT public.app_report_cards_office()))
            OR (final_review_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.section_final_reviews review
                JOIN public.student_enrollments e ON e.tenant_id = review.tenant_id
                WHERE review.tenant_id = report_card_snapshots.tenant_id AND review.id = final_review_id
                AND e.id = enrollment_id AND review.evaluation_policy_version_id = report_card_snapshots.evaluation_policy_version_id
                AND public.app_grading_is_current_tutor(review.tenant_id, review.section_id)))
            OR (final_review_id IS NULL AND period_code = 'FINAL' AND EXISTS (SELECT 1 FROM public.student_enrollments e
                WHERE e.tenant_id = report_card_snapshots.tenant_id AND e.id = enrollment_id
                AND public.app_grading_can_review_active(e.tenant_id, e.section_id))));

        -- La huella de la final incluye los módulos técnicos que cursan los estudiantes de la sección. Sin técnicas es
        -- idéntica a la anterior, así que las aprobaciones existentes siguen vigentes.
        CREATE OR REPLACE FUNCTION public.app_section_class_assignments(p_tenant uuid, p_section uuid)
        RETURNS TABLE(assignment_id uuid, teacher_membership_id uuid) LANGUAGE sql STABLE SECURITY INVOKER SET search_path = pg_catalog, public AS $$
            SELECT a.id, a.teacher_membership_id FROM public.teacher_assignments a
            WHERE a.tenant_id = p_tenant AND (a.section_id = p_section OR a.technical_group_id IN (
                SELECT g.id FROM public.technical_groups g
                JOIN public.student_enrollments e ON e.tenant_id = g.tenant_id AND e.academic_year_id = g.academic_year_id
                    AND e.technical_track_id = g.technical_track_id
                JOIN public.school_sections s ON s.tenant_id = e.tenant_id AND s.id = e.section_id AND s.grade_level_id = g.grade_level_id
                WHERE g.tenant_id = p_tenant AND e.section_id = p_section AND e.status = 'Active'));
        $$;

        CREATE OR REPLACE FUNCTION public.app_grading_section_fingerprint(p_tenant uuid, p_section uuid, p_policy uuid, p_tutor uuid)
        RETURNS text LANGUAGE sql STABLE SECURITY INVOKER SET search_path = pg_catalog, public AS $$
            SELECT encode(sha256(convert_to(p_section::text || '|' || p_policy::text || '|' || p_tutor::text || ':'
                || COALESCE((SELECT t.revision_number::text FROM public.section_tutor_assignments t WHERE t.tenant_id = p_tenant AND t.section_id = p_section AND t.tutor_membership_id = p_tutor), '0') || '|'
                || public.app_grading_roster_fingerprint(p_tenant, p_section) || '|'
                || COALESCE((SELECT string_agg(c.assignment_id::text || ':' || c.teacher_membership_id::text, ',' ORDER BY c.assignment_id::text COLLATE "C")
                    FROM public.app_section_class_assignments(p_tenant, p_section) c), '') || '|'
                || COALESCE((SELECT string_agg(p.id::text, ',' ORDER BY p.id::text COLLATE "C") FROM public.grade_period_publications p
                    WHERE p.tenant_id = p_tenant AND p.evaluation_policy_version_id = p_policy AND p.is_current
                    AND p.teacher_assignment_id IN (SELECT c.assignment_id FROM public.app_section_class_assignments(p_tenant, p_section) c)), ''), 'UTF8')), 'hex');
        $$;

        ALTER TABLE public.report_card_observations ENABLE ROW LEVEL SECURITY;
        ALTER TABLE public.report_card_observations FORCE ROW LEVEL SECURITY;
        CREATE POLICY rls_report_card_observations_read ON public.report_card_observations FOR SELECT USING (
            public.app_execution_mode() = 'tenant' AND tenant_id = public.app_current_tenant_id()
            AND ((SELECT public.app_report_cards_office()) OR public.app_report_card_tutor(tenant_id, enrollment_id)));
        CREATE POLICY rls_report_card_observations_insert ON public.report_card_observations FOR INSERT WITH CHECK (
            public.app_report_card_tutor(tenant_id, enrollment_id)
            AND public.app_grading_teacher_membership(tenant_id, author_membership_id));
        CREATE POLICY rls_report_card_observations_update ON public.report_card_observations FOR UPDATE USING (
            public.app_report_card_tutor(tenant_id, enrollment_id)) WITH CHECK (
            public.app_report_card_tutor(tenant_id, enrollment_id)
            AND public.app_grading_teacher_membership(tenant_id, author_membership_id));
        CREATE POLICY rls_report_card_observations_delete ON public.report_card_observations FOR DELETE USING (
            public.app_report_card_tutor(tenant_id, enrollment_id));
        """;

    /// <summary>Restaura la privacidad anual anterior. Debe ejecutarse antes de borrar report_card_observations.</summary>
    public static string BuildPeriodReportCardsDownSql() => """
        DROP POLICY rls_report_card_observations_read ON public.report_card_observations;
        DROP POLICY rls_report_card_observations_insert ON public.report_card_observations;
        DROP POLICY rls_report_card_observations_update ON public.report_card_observations;
        DROP POLICY rls_report_card_observations_delete ON public.report_card_observations;

        DROP POLICY rls_published_scores_read ON public.published_grade_scores;
        CREATE POLICY rls_published_scores_read ON public.published_grade_scores FOR SELECT USING (
            EXISTS (SELECT 1 FROM public.grade_period_publications p WHERE p.tenant_id = published_grade_scores.tenant_id AND p.id = publication_id
                AND (public.app_grading_owns_membership(p.tenant_id, p.published_by_membership_id)
                    OR public.app_grading_can_review(p.tenant_id, p.section_id, p.evaluation_policy_version_id))));

        DROP POLICY rls_section_final_reviews_read ON public.section_final_reviews;
        CREATE POLICY rls_section_final_reviews_read ON public.section_final_reviews FOR SELECT USING (
            public.app_grading_is_current_tutor(tenant_id, section_id));

        DROP POLICY rls_report_card_snapshots_private_read ON public.report_card_snapshots;
        CREATE POLICY rls_report_card_snapshots_private_read ON public.report_card_snapshots FOR SELECT USING (
            (final_review_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.section_final_reviews review
                JOIN public.student_enrollments e ON e.tenant_id = review.tenant_id
                WHERE review.tenant_id = report_card_snapshots.tenant_id AND review.id = final_review_id
                AND e.id = enrollment_id AND review.evaluation_policy_version_id = report_card_snapshots.evaluation_policy_version_id
                AND public.app_grading_is_current_tutor(review.tenant_id, review.section_id)))
            OR (final_review_id IS NULL AND period_code = 'FINAL' AND EXISTS (SELECT 1 FROM public.student_enrollments e
                WHERE e.tenant_id = report_card_snapshots.tenant_id AND e.id = enrollment_id
                AND public.app_grading_can_review_active(e.tenant_id, e.section_id))));

        CREATE OR REPLACE FUNCTION public.app_grading_section_fingerprint(p_tenant uuid, p_section uuid, p_policy uuid, p_tutor uuid)
        RETURNS text LANGUAGE sql STABLE SECURITY INVOKER SET search_path = pg_catalog, public AS $$
            SELECT encode(sha256(convert_to(p_section::text || '|' || p_policy::text || '|' || p_tutor::text || ':'
                || COALESCE((SELECT t.revision_number::text FROM public.section_tutor_assignments t WHERE t.tenant_id = p_tenant AND t.section_id = p_section AND t.tutor_membership_id = p_tutor), '0') || '|'
                || public.app_grading_roster_fingerprint(p_tenant, p_section) || '|'
                || COALESCE((SELECT string_agg(a.id::text || ':' || a.teacher_membership_id::text, ',' ORDER BY a.id::text COLLATE "C")
                    FROM public.teacher_assignments a WHERE a.tenant_id = p_tenant AND a.section_id = p_section), '') || '|'
                || COALESCE((SELECT string_agg(p.id::text, ',' ORDER BY p.id::text COLLATE "C") FROM public.grade_period_publications p
                    WHERE p.tenant_id = p_tenant AND p.section_id = p_section AND p.evaluation_policy_version_id = p_policy AND p.is_current), ''), 'UTF8')), 'hex');
        $$;

        DROP FUNCTION public.app_section_class_assignments(uuid, uuid);
        DROP FUNCTION public.app_report_card_period_released(uuid, uuid, text);
        DROP FUNCTION public.app_report_card_tutor(uuid, uuid);
        DROP FUNCTION public.app_report_cards_office();
        """;
}

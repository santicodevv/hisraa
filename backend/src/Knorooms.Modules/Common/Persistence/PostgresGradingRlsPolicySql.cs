namespace Knorooms.Modules.Common.Persistence;

public static partial class PostgresRlsPolicySql
{
    private static readonly string[] GradingWorkflowTenantTables =
        ["section_tutor_assignments", "grade_period_publications", "published_grade_scores", "section_final_reviews"];

    public static string BuildGradingWorkflowUpSql() => string.Join("\n", GradingWorkflowTenantTables.Select(table =>
        $"ALTER TABLE public.{table} ENABLE ROW LEVEL SECURITY; ALTER TABLE public.{table} FORCE ROW LEVEL SECURITY;")) + "\n" + """
        CREATE OR REPLACE FUNCTION public.app_grading_owns_membership(p_tenant uuid, p_membership uuid)
        RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = pg_catalog, public AS $$
            SELECT public.app_execution_mode() = 'tenant' AND p_tenant = public.app_current_tenant_id()
                AND EXISTS (SELECT 1 FROM public.tenant_memberships m JOIN public.users u ON u.id = m.user_id
                    WHERE m.tenant_id = p_tenant AND m.id = p_membership
                    AND m.user_id = public.app_current_user_id() AND m.status = 'Active' AND u.is_active);
        $$;

        CREATE OR REPLACE FUNCTION public.app_grading_active_teacher(p_tenant uuid, p_membership uuid)
        RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = pg_catalog, public AS $$
            SELECT public.app_execution_mode() = 'tenant' AND p_tenant = public.app_current_tenant_id()
                AND EXISTS (SELECT 1 FROM public.tenant_memberships m JOIN public.users u ON u.id = m.user_id
                    JOIN public.tenant_membership_roles mr ON mr.tenant_id = m.tenant_id AND mr.membership_id = m.id
                    JOIN public.institution_roles r ON r.tenant_id = mr.tenant_id AND r.id = mr.role_id
                    WHERE m.tenant_id = p_tenant AND m.id = p_membership AND m.status = 'Active' AND u.is_active AND r.code = 'Teacher');
        $$;

        CREATE OR REPLACE FUNCTION public.app_grading_teacher_membership(p_tenant uuid, p_membership uuid)
        RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = pg_catalog, public AS $$
            SELECT public.app_grading_owns_membership(p_tenant, p_membership)
                AND EXISTS (SELECT 1 FROM public.tenant_membership_roles mr JOIN public.institution_roles r
                    ON r.tenant_id = mr.tenant_id AND r.id = mr.role_id
                    WHERE mr.tenant_id = p_tenant AND mr.membership_id = p_membership AND r.code = 'Teacher');
        $$;

        CREATE OR REPLACE FUNCTION public.app_grading_can_manage(p_tenant uuid)
        RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = pg_catalog, public AS $$
            SELECT public.app_execution_mode() = 'tenant' AND p_tenant = public.app_current_tenant_id()
                AND EXISTS (SELECT 1 FROM public.tenant_memberships m JOIN public.users u ON u.id = m.user_id
                    JOIN public.tenant_membership_roles mr ON mr.tenant_id = m.tenant_id AND mr.membership_id = m.id
                    JOIN public.institution_role_permissions rp ON rp.tenant_id = mr.tenant_id AND rp.role_id = mr.role_id
                    WHERE m.tenant_id = p_tenant AND m.user_id = public.app_current_user_id()
                    AND m.status = 'Active' AND u.is_active AND rp.permission_code = 'institution.academic.manage');
        $$;

        CREATE OR REPLACE FUNCTION public.app_grading_roster_fingerprint(p_tenant uuid, p_section uuid)
        RETURNS text LANGUAGE sql STABLE SECURITY INVOKER SET search_path = pg_catalog, public AS $$
            SELECT encode(sha256(convert_to(COALESCE(string_agg(e.id::text, ',' ORDER BY e.id::text COLLATE "C"), ''), 'UTF8')), 'hex')
            FROM public.student_enrollments e WHERE e.tenant_id = p_tenant AND e.section_id = p_section AND e.status = 'Active';
        $$;

        CREATE OR REPLACE FUNCTION public.app_grading_section_ready(p_tenant uuid, p_section uuid, p_policy uuid)
        RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = pg_catalog, public AS $$
            SELECT public.app_execution_mode() = 'tenant' AND p_tenant = public.app_current_tenant_id()
                AND EXISTS (SELECT 1 FROM public.school_sections s JOIN public.evaluation_policy_versions policy
                    ON policy.tenant_id = s.tenant_id AND policy.academic_year_id = s.academic_year_id
                    WHERE s.tenant_id = p_tenant AND s.id = p_section AND policy.id = p_policy
                    AND policy.id = (SELECT latest.id FROM public.evaluation_policy_versions latest
                        WHERE latest.tenant_id = s.tenant_id AND latest.academic_year_id = s.academic_year_id
                        ORDER BY latest.version_number DESC, latest.created_at_utc DESC, latest.id DESC LIMIT 1)
                    AND COALESCE(policy.rules_specification_json ->> 'FinalCalculation', policy.rules_specification_json ->> 'finalCalculation') = 'FourPeriodArithmeticMean'
                    AND (SELECT array_agg(upper(period.value) ORDER BY upper(period.value))
                        FROM jsonb_array_elements_text(CASE
                            WHEN jsonb_typeof(COALESCE(policy.rules_specification_json -> 'EnabledPeriods', policy.rules_specification_json -> 'enabledPeriods')) = 'array'
                            THEN COALESCE(policy.rules_specification_json -> 'EnabledPeriods', policy.rules_specification_json -> 'enabledPeriods') ELSE '[]'::jsonb END) period(value)) = ARRAY['P1', 'P2', 'P3', 'P4'])
                AND EXISTS (SELECT 1 FROM public.student_enrollments e WHERE e.tenant_id = p_tenant AND e.section_id = p_section AND e.status = 'Active')
                AND EXISTS (SELECT 1 FROM public.teacher_assignments a WHERE a.tenant_id = p_tenant AND a.section_id = p_section)
                AND NOT EXISTS (
                    SELECT 1 FROM public.teacher_assignments a CROSS JOIN (VALUES ('P1'), ('P2'), ('P3'), ('P4')) periods(code)
                    WHERE a.tenant_id = p_tenant AND a.section_id = p_section AND NOT EXISTS (
                        SELECT 1 FROM public.grade_period_publications p
                        WHERE p.tenant_id = a.tenant_id AND p.teacher_assignment_id = a.id
                        AND p.section_id = a.section_id AND p.academic_year_id = a.academic_year_id
                        AND p.evaluation_policy_version_id = p_policy AND p.period_code = periods.code AND p.is_current
                        AND p.published_by_membership_id = a.teacher_membership_id
                        AND p.roster_fingerprint = public.app_grading_roster_fingerprint(p_tenant, p_section)
                        AND p.enrollment_count = (SELECT count(*) FROM public.student_enrollments e
                            WHERE e.tenant_id = p_tenant AND e.section_id = p_section AND e.status = 'Active')));
        $$;

        CREATE OR REPLACE FUNCTION public.app_grading_is_current_tutor(p_tenant uuid, p_section uuid)
        RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = pg_catalog, public AS $$
            SELECT public.app_execution_mode() = 'tenant' AND p_tenant = public.app_current_tenant_id()
                AND EXISTS (SELECT 1 FROM public.section_tutor_assignments t
                    WHERE t.tenant_id = p_tenant AND t.section_id = p_section
                    AND public.app_grading_teacher_membership(t.tenant_id, t.tutor_membership_id));
        $$;

        CREATE OR REPLACE FUNCTION public.app_grading_can_review(p_tenant uuid, p_section uuid, p_policy uuid)
        RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = pg_catalog, public AS $$
            SELECT public.app_grading_is_current_tutor(p_tenant, p_section)
                AND public.app_grading_section_ready(p_tenant, p_section, p_policy);
        $$;

        CREATE OR REPLACE FUNCTION public.app_grading_can_review_active(p_tenant uuid, p_section uuid)
        RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = pg_catalog, public AS $$
            SELECT COALESCE(public.app_grading_can_review(p_tenant, p_section,
                (SELECT policy.id FROM public.school_sections section JOIN public.evaluation_policy_versions policy
                    ON policy.tenant_id = section.tenant_id AND policy.academic_year_id = section.academic_year_id
                    WHERE section.tenant_id = p_tenant AND section.id = p_section
                    ORDER BY policy.version_number DESC, policy.created_at_utc DESC, policy.id DESC LIMIT 1)), false);
        $$;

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

        ALTER TABLE public.section_tutor_assignments ENABLE ROW LEVEL SECURITY;
        ALTER TABLE public.section_tutor_assignments FORCE ROW LEVEL SECURITY;
        CREATE POLICY rls_section_tutors_read ON public.section_tutor_assignments FOR SELECT USING
            (public.app_execution_mode() = 'tenant' AND tenant_id = public.app_current_tenant_id());
        CREATE POLICY rls_section_tutors_insert ON public.section_tutor_assignments FOR INSERT WITH CHECK
            (public.app_grading_can_manage(tenant_id) AND public.app_grading_active_teacher(tenant_id, tutor_membership_id));
        CREATE POLICY rls_section_tutors_update ON public.section_tutor_assignments FOR UPDATE USING
            (public.app_grading_can_manage(tenant_id)) WITH CHECK
            (public.app_grading_can_manage(tenant_id) AND public.app_grading_active_teacher(tenant_id, tutor_membership_id));

        CREATE OR REPLACE FUNCTION public.app_protect_section_tutor()
        RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, public AS $$
        BEGIN
            IF NEW.id <> OLD.id OR NEW.tenant_id <> OLD.tenant_id OR NEW.section_id <> OLD.section_id
                OR NEW.revision_number <> OLD.revision_number + 1 THEN
                RAISE EXCEPTION 'Reasignar tutor exige incrementar la revisión conservando el vínculo de la sección.' USING ERRCODE = '23514';
            END IF;
            RETURN NEW;
        END;
        $$;
        CREATE TRIGGER section_tutor_revision BEFORE UPDATE ON public.section_tutor_assignments
            FOR EACH ROW EXECUTE FUNCTION public.app_protect_section_tutor();

        ALTER TABLE public.grade_period_publications ENABLE ROW LEVEL SECURITY;
        ALTER TABLE public.grade_period_publications FORCE ROW LEVEL SECURITY;
        CREATE POLICY rls_grade_publications_read ON public.grade_period_publications FOR SELECT USING
            (public.app_execution_mode() = 'tenant' AND tenant_id = public.app_current_tenant_id());
        CREATE POLICY rls_grade_publications_insert ON public.grade_period_publications FOR INSERT WITH CHECK (
            reopen_reason IS NULL AND public.app_grading_teacher_membership(tenant_id, published_by_membership_id)
            AND EXISTS (SELECT 1 FROM public.teacher_assignments a JOIN public.evaluation_policy_versions policy
                ON policy.tenant_id = a.tenant_id AND policy.academic_year_id = a.academic_year_id
                WHERE a.tenant_id = grade_period_publications.tenant_id AND a.id = teacher_assignment_id
                AND a.teacher_membership_id = published_by_membership_id AND a.section_id = grade_period_publications.section_id
                AND a.academic_year_id = grade_period_publications.academic_year_id AND policy.id = evaluation_policy_version_id));
        CREATE POLICY rls_grade_publications_update ON public.grade_period_publications FOR UPDATE USING
            (public.app_grading_teacher_membership(tenant_id, published_by_membership_id)) WITH CHECK
            (public.app_grading_teacher_membership(tenant_id, published_by_membership_id));

        ALTER TABLE public.published_grade_scores ENABLE ROW LEVEL SECURITY;
        ALTER TABLE public.published_grade_scores FORCE ROW LEVEL SECURITY;
        CREATE POLICY rls_published_scores_read ON public.published_grade_scores FOR SELECT USING (
            EXISTS (SELECT 1 FROM public.grade_period_publications p WHERE p.tenant_id = published_grade_scores.tenant_id AND p.id = publication_id
                AND (public.app_grading_owns_membership(p.tenant_id, p.published_by_membership_id)
                    OR public.app_grading_can_review(p.tenant_id, p.section_id, p.evaluation_policy_version_id))));
        CREATE POLICY rls_published_scores_insert ON public.published_grade_scores FOR INSERT WITH CHECK (
            EXISTS (SELECT 1 FROM public.grade_period_publications p JOIN public.teacher_assignments a ON a.tenant_id = p.tenant_id AND a.id = p.teacher_assignment_id
                JOIN public.student_enrollments e ON e.tenant_id = p.tenant_id AND e.section_id = p.section_id
                WHERE p.tenant_id = published_grade_scores.tenant_id AND p.id = publication_id AND e.id = enrollment_id
                AND p.is_current AND EXISTS (SELECT 1 FROM pg_catalog.pg_locks own_transaction
                    WHERE own_transaction.pid = pg_backend_pid() AND own_transaction.locktype = 'transactionid'
                    AND own_transaction.mode = 'ExclusiveLock' AND own_transaction.granted AND own_transaction.transactionid = p.xmin)
                AND p.published_by_membership_id = a.teacher_membership_id
                AND public.app_grading_teacher_membership(p.tenant_id, p.published_by_membership_id)));

        DROP POLICY IF EXISTS rls_grade_entries_tenant_isolation ON public.grade_entries;
        CREATE POLICY rls_grade_entries_private_read ON public.grade_entries FOR SELECT USING (
            public.app_grading_owns_membership(tenant_id, recorded_by_membership_id));
        CREATE POLICY rls_grade_entries_private_insert ON public.grade_entries FOR INSERT WITH CHECK (
            teacher_assignment_id IS NOT NULL AND public.app_grading_teacher_membership(tenant_id, recorded_by_membership_id)
            AND EXISTS (SELECT 1 FROM public.teacher_assignments a JOIN public.student_enrollments e
                ON e.tenant_id = a.tenant_id AND e.section_id = a.section_id AND e.academic_year_id = a.academic_year_id
                JOIN public.evaluation_policy_versions policy ON policy.tenant_id = a.tenant_id AND policy.academic_year_id = a.academic_year_id
                WHERE a.tenant_id = grade_entries.tenant_id AND a.id = teacher_assignment_id
                AND a.subject_id = grade_entries.subject_id AND a.teacher_membership_id = recorded_by_membership_id
                AND e.id = enrollment_id AND policy.id = evaluation_policy_version_id));
        CREATE POLICY rls_grade_entries_private_update ON public.grade_entries FOR UPDATE USING
            (public.app_grading_teacher_membership(tenant_id, recorded_by_membership_id)) WITH CHECK (
            teacher_assignment_id IS NOT NULL AND public.app_grading_teacher_membership(tenant_id, recorded_by_membership_id)
            AND EXISTS (SELECT 1 FROM public.teacher_assignments a JOIN public.student_enrollments e
                ON e.tenant_id = a.tenant_id AND e.section_id = a.section_id AND e.academic_year_id = a.academic_year_id
                JOIN public.evaluation_policy_versions policy ON policy.tenant_id = a.tenant_id AND policy.academic_year_id = a.academic_year_id
                WHERE a.tenant_id = grade_entries.tenant_id AND a.id = teacher_assignment_id
                AND a.subject_id = grade_entries.subject_id AND a.teacher_membership_id = recorded_by_membership_id
                AND e.id = enrollment_id AND policy.id = evaluation_policy_version_id));

        ALTER TABLE public.section_final_reviews ENABLE ROW LEVEL SECURITY;
        ALTER TABLE public.section_final_reviews FORCE ROW LEVEL SECURITY;
        CREATE POLICY rls_section_final_reviews_read ON public.section_final_reviews FOR SELECT USING (
            public.app_grading_is_current_tutor(tenant_id, section_id));
        CREATE POLICY rls_section_final_reviews_insert ON public.section_final_reviews FOR INSERT WITH CHECK (
            public.app_grading_can_review(tenant_id, section_id, evaluation_policy_version_id)
            AND public.app_grading_owns_membership(tenant_id, tutor_membership_id)
            AND approved_by_membership_id = tutor_membership_id
            AND source_fingerprint = public.app_grading_section_fingerprint(tenant_id, section_id, evaluation_policy_version_id, tutor_membership_id));

        DROP POLICY IF EXISTS rls_report_card_snapshots_tenant_isolation ON public.report_card_snapshots;
        CREATE POLICY rls_report_card_snapshots_private_read ON public.report_card_snapshots FOR SELECT USING (
            (final_review_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.section_final_reviews review
                JOIN public.student_enrollments e ON e.tenant_id = review.tenant_id
                WHERE review.tenant_id = report_card_snapshots.tenant_id AND review.id = final_review_id
                AND e.id = enrollment_id AND review.evaluation_policy_version_id = report_card_snapshots.evaluation_policy_version_id
                AND public.app_grading_is_current_tutor(review.tenant_id, review.section_id)))
            OR (final_review_id IS NULL AND period_code = 'FINAL' AND EXISTS (SELECT 1 FROM public.student_enrollments e
                WHERE e.tenant_id = report_card_snapshots.tenant_id AND e.id = enrollment_id
                AND public.app_grading_can_review_active(e.tenant_id, e.section_id))));
        CREATE POLICY rls_report_card_snapshots_private_insert ON public.report_card_snapshots FOR INSERT WITH CHECK (
            final_review_id IS NOT NULL AND period_code = 'FINAL'
            AND public.app_grading_owns_membership(tenant_id, published_by_membership_id)
            AND EXISTS (SELECT 1 FROM public.section_final_reviews review JOIN public.student_enrollments e
                ON e.tenant_id = review.tenant_id AND e.section_id = review.section_id
                WHERE review.tenant_id = report_card_snapshots.tenant_id AND review.id = final_review_id
                AND e.id = enrollment_id AND review.evaluation_policy_version_id = report_card_snapshots.evaluation_policy_version_id
                AND review.tutor_membership_id = published_by_membership_id
                AND review.source_fingerprint = public.app_grading_section_fingerprint(review.tenant_id, review.section_id, review.evaluation_policy_version_id, review.tutor_membership_id)
                AND public.app_grading_can_review(review.tenant_id, review.section_id, review.evaluation_policy_version_id)));

        CREATE POLICY rls_audit_grade_privacy ON public.audit_logs AS RESTRICTIVE FOR SELECT USING (
            CASE WHEN resource_type = 'GradeEntry' OR action = 'grading.entry_approved' THEN
                EXISTS (SELECT 1 FROM public.grade_entries g WHERE g.id::text = audit_logs.resource_id AND g.tenant_id = audit_logs.tenant_id)
            WHEN resource_type = 'ReportCardSnapshot' OR action IN ('report_card.published', 'report_card.rectified') THEN
                EXISTS (SELECT 1 FROM public.report_card_snapshots s WHERE s.id::text = audit_logs.resource_id AND s.tenant_id = audit_logs.tenant_id)
            ELSE true END);

        CREATE OR REPLACE FUNCTION public.app_validate_grade_publication()
        RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, public AS $$
        DECLARE publication public.grade_period_publications%ROWTYPE; score_count integer; score_fingerprint text;
        BEGIN
            SELECT * INTO publication FROM public.grade_period_publications WHERE tenant_id = NEW.tenant_id AND id = NEW.id;
            IF NOT FOUND OR NOT publication.is_current THEN RETURN NULL; END IF;
            SELECT count(*), encode(sha256(convert_to(COALESCE(string_agg(score.enrollment_id::text, ',' ORDER BY score.enrollment_id::text COLLATE "C"), ''), 'UTF8')), 'hex')
                INTO score_count, score_fingerprint FROM public.published_grade_scores score
                WHERE score.tenant_id = publication.tenant_id AND score.publication_id = publication.id;
            IF score_count <> publication.enrollment_count OR score_fingerprint <> publication.roster_fingerprint
                OR publication.roster_fingerprint <> public.app_grading_roster_fingerprint(publication.tenant_id, publication.section_id)
                OR score_count <> (SELECT count(*) FROM public.student_enrollments e WHERE e.tenant_id = publication.tenant_id AND e.section_id = publication.section_id AND e.status = 'Active') THEN
                RAISE EXCEPTION 'La publicación debe contener todas las matrículas activas y su huella vigente.' USING ERRCODE = '23514';
            END IF;
            RETURN NULL;
        END;
        $$;
        CREATE CONSTRAINT TRIGGER grade_publication_complete AFTER INSERT ON public.grade_period_publications
            DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.app_validate_grade_publication();

        CREATE OR REPLACE FUNCTION public.app_protect_grade_publication()
        RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, public AS $$
        BEGIN
            IF NEW.id <> OLD.id OR NEW.tenant_id <> OLD.tenant_id OR NEW.teacher_assignment_id <> OLD.teacher_assignment_id
                OR NEW.section_id <> OLD.section_id OR NEW.academic_year_id <> OLD.academic_year_id
                OR NEW.evaluation_policy_version_id <> OLD.evaluation_policy_version_id OR NEW.period_code <> OLD.period_code
                OR NEW.version_number <> OLD.version_number OR NEW.published_by_membership_id <> OLD.published_by_membership_id
                OR NEW.published_at_utc <> OLD.published_at_utc OR NEW.roster_fingerprint <> OLD.roster_fingerprint
                OR NEW.enrollment_count <> OLD.enrollment_count OR NEW.supersedes_publication_id IS DISTINCT FROM OLD.supersedes_publication_id
                OR NOT OLD.is_current OR NEW.is_current
                OR NEW.reopen_reason IS NOT NULL THEN
                RAISE EXCEPTION 'Los datos publicados son históricos e inmutables.' USING ERRCODE = '23514';
            END IF;
            IF OLD.is_current AND NOT NEW.is_current AND NEW.reopened_at_utc IS NULL THEN
                RAISE EXCEPTION 'Reabrir una publicación requiere fecha; el motivo se conserva en la nota privada.' USING ERRCODE = '23514';
            END IF;
            RETURN NEW;
        END;
        $$;
        CREATE TRIGGER grade_publication_immutable BEFORE UPDATE ON public.grade_period_publications
            FOR EACH ROW EXECUTE FUNCTION public.app_protect_grade_publication();

        CREATE OR REPLACE FUNCTION public.app_protect_grade_owner()
        RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, public AS $$
        BEGIN
            IF NEW.tenant_id <> OLD.tenant_id OR NEW.id <> OLD.id OR NEW.enrollment_id <> OLD.enrollment_id
                OR NEW.subject_id <> OLD.subject_id OR NEW.recorded_by_membership_id <> OLD.recorded_by_membership_id
                OR NEW.teacher_assignment_id IS DISTINCT FROM OLD.teacher_assignment_id OR NEW.period_code <> OLD.period_code THEN
                RAISE EXCEPTION 'La autoría y la asignación de una nota son inmutables.' USING ERRCODE = '23514';
            END IF;
            IF (NEW.numeric_score <> OLD.numeric_score OR NEW.correction_reason IS DISTINCT FROM OLD.correction_reason
                OR NEW.evaluation_policy_version_id <> OLD.evaluation_policy_version_id)
                AND EXISTS (SELECT 1 FROM public.grade_period_publications p WHERE p.tenant_id = OLD.tenant_id
                    AND p.teacher_assignment_id = OLD.teacher_assignment_id AND p.period_code = OLD.period_code AND p.is_current) THEN
                RAISE EXCEPTION 'Debe reabrir el período antes de modificar una nota publicada.' USING ERRCODE = '23514';
            END IF;
            RETURN NEW;
        END;
        $$;
        CREATE TRIGGER grade_entry_owner_immutable BEFORE UPDATE ON public.grade_entries
            FOR EACH ROW EXECUTE FUNCTION public.app_protect_grade_owner();

        INSERT INTO public.permissions(code, name, description, scope, module)
            VALUES ('institution.grading.publish', 'Publicar calificaciones propias', 'Permite publicar períodos completos de las materias propias.', 'Institution', 'Grading')
            ON CONFLICT (code) DO NOTHING;
        INSERT INTO public.permissions(code, name, description, scope, module)
            VALUES ('institution.report-cards.review', 'Revisar cierre final de sección', 'Permite al tutor designado revisar el cierre final disponible de su sección.', 'Institution', 'ReportCards')
            ON CONFLICT (code) DO NOTHING;
        DO $$ DECLARE institution record; BEGIN
            FOR institution IN SELECT id FROM public.institutions LOOP
                PERFORM set_config('app.execution_mode', 'platform_onboarding', true);
                PERFORM set_config('app.current_tenant_id', institution.id::text, true);
                INSERT INTO public.institution_role_permissions(id, tenant_id, role_id, permission_code, created_at_utc)
                    SELECT gen_random_uuid(), r.tenant_id, r.id, 'institution.grading.publish', now()
                    FROM public.institution_roles r WHERE r.tenant_id = institution.id AND r.code = 'Teacher'
                    ON CONFLICT (tenant_id, role_id, permission_code) DO NOTHING;
            END LOOP;
            PERFORM set_config('app.execution_mode', 'none', true);
            PERFORM set_config('app.current_tenant_id', '', true);
        END $$;
        """;

    public static string BuildGradingWorkflowDownSql() => """
        DROP POLICY IF EXISTS rls_audit_grade_privacy ON public.audit_logs;
        DROP TRIGGER IF EXISTS grade_entry_owner_immutable ON public.grade_entries;
        DROP TRIGGER IF EXISTS section_tutor_revision ON public.section_tutor_assignments;
        DROP TRIGGER IF EXISTS grade_publication_immutable ON public.grade_period_publications;
        DROP TRIGGER IF EXISTS grade_publication_complete ON public.grade_period_publications;
        DROP FUNCTION IF EXISTS public.app_protect_grade_owner();
        DROP FUNCTION IF EXISTS public.app_protect_section_tutor();
        DROP FUNCTION IF EXISTS public.app_protect_grade_publication();
        DROP FUNCTION IF EXISTS public.app_validate_grade_publication();
        DO $$ DECLARE policy record; BEGIN
            FOR policy IN SELECT tablename, policyname FROM pg_policies WHERE schemaname = 'public'
                AND tablename IN ('section_tutor_assignments', 'grade_period_publications', 'published_grade_scores', 'section_final_reviews')
            LOOP EXECUTE format('DROP POLICY %I ON public.%I', policy.policyname, policy.tablename); END LOOP;
        END $$;
        DROP POLICY IF EXISTS rls_grade_entries_private_read ON public.grade_entries;
        DROP POLICY IF EXISTS rls_grade_entries_private_insert ON public.grade_entries;
        DROP POLICY IF EXISTS rls_grade_entries_private_update ON public.grade_entries;
        DROP POLICY IF EXISTS rls_report_card_snapshots_private_read ON public.report_card_snapshots;
        DROP POLICY IF EXISTS rls_report_card_snapshots_private_insert ON public.report_card_snapshots;
        CREATE POLICY rls_grade_entries_tenant_isolation ON public.grade_entries FOR ALL USING
            (public.app_execution_mode() = 'tenant' AND tenant_id = public.app_current_tenant_id()) WITH CHECK
            (public.app_execution_mode() = 'tenant' AND tenant_id = public.app_current_tenant_id());
        CREATE POLICY rls_report_card_snapshots_tenant_isolation ON public.report_card_snapshots FOR ALL USING
            (public.app_execution_mode() = 'tenant' AND tenant_id = public.app_current_tenant_id()) WITH CHECK
            (public.app_execution_mode() = 'tenant' AND tenant_id = public.app_current_tenant_id());
        DROP FUNCTION IF EXISTS public.app_grading_section_fingerprint(uuid, uuid, uuid, uuid);
        DROP FUNCTION IF EXISTS public.app_grading_can_review_active(uuid, uuid);
        DROP FUNCTION IF EXISTS public.app_grading_can_review(uuid, uuid, uuid);
        DROP FUNCTION IF EXISTS public.app_grading_is_current_tutor(uuid, uuid);
        DROP FUNCTION IF EXISTS public.app_grading_section_ready(uuid, uuid, uuid);
        DROP FUNCTION IF EXISTS public.app_grading_roster_fingerprint(uuid, uuid);
        DROP FUNCTION IF EXISTS public.app_grading_can_manage(uuid);
        DROP FUNCTION IF EXISTS public.app_grading_teacher_membership(uuid, uuid);
        DROP FUNCTION IF EXISTS public.app_grading_active_teacher(uuid, uuid);
        DROP FUNCTION IF EXISTS public.app_grading_owns_membership(uuid, uuid);
        """;
}

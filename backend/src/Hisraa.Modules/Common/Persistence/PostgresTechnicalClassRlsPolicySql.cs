namespace Hisraa.Modules.Common.Persistence;

/// <summary>
/// Calificaciones y asistencia de clases técnicas: las mismas reglas de las clases de sección, pero la clase puede ser
/// un grupo técnico. Las reglas de sección (tutor, revisión final y boleta) no cambian.
/// </summary>
public static partial class PostgresRlsPolicySql
{
    public static string BuildTechnicalClassesUpSql() => """
        -- Pertenencia a la clase, sin mirar el estado de la matrícula (igual que la regla por sección).
        CREATE OR REPLACE FUNCTION public.app_class_includes_enrollment(p_tenant uuid, p_section uuid, p_group uuid, p_enrollment uuid)
        RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = pg_catalog, public AS $$
            SELECT EXISTS (SELECT 1 FROM public.student_enrollments e
                    WHERE e.tenant_id = p_tenant AND e.id = p_enrollment AND e.section_id = p_section)
                OR EXISTS (SELECT 1 FROM public.technical_groups g
                    JOIN public.student_enrollments e ON e.tenant_id = g.tenant_id AND e.academic_year_id = g.academic_year_id
                        AND e.technical_track_id = g.technical_track_id
                    JOIN public.school_sections s ON s.tenant_id = e.tenant_id AND s.id = e.section_id AND s.grade_level_id = g.grade_level_id
                    WHERE g.tenant_id = p_tenant AND g.id = p_group AND e.id = p_enrollment);
        $$;

        CREATE OR REPLACE FUNCTION public.app_class_roster(p_tenant uuid, p_section uuid, p_group uuid)
        RETURNS TABLE(enrollment_id uuid) LANGUAGE sql STABLE SECURITY INVOKER SET search_path = pg_catalog, public AS $$
            SELECT e.id FROM public.student_enrollments e
                WHERE e.tenant_id = p_tenant AND e.section_id = p_section AND e.status = 'Active'
            UNION ALL
            SELECT e.id FROM public.technical_groups g
                JOIN public.student_enrollments e ON e.tenant_id = g.tenant_id AND e.academic_year_id = g.academic_year_id
                    AND e.technical_track_id = g.technical_track_id
                JOIN public.school_sections s ON s.tenant_id = e.tenant_id AND s.id = e.section_id AND s.grade_level_id = g.grade_level_id
                WHERE g.tenant_id = p_tenant AND g.id = p_group AND e.status = 'Active';
        $$;

        DROP POLICY rls_grade_publications_insert ON public.grade_period_publications;
        CREATE POLICY rls_grade_publications_insert ON public.grade_period_publications FOR INSERT WITH CHECK (
            reopen_reason IS NULL AND public.app_grading_teacher_membership(tenant_id, published_by_membership_id)
            AND EXISTS (SELECT 1 FROM public.teacher_assignments a JOIN public.evaluation_policy_versions policy
                ON policy.tenant_id = a.tenant_id AND policy.academic_year_id = a.academic_year_id
                WHERE a.tenant_id = grade_period_publications.tenant_id AND a.id = teacher_assignment_id
                AND a.teacher_membership_id = published_by_membership_id
                AND a.section_id IS NOT DISTINCT FROM grade_period_publications.section_id
                AND a.technical_group_id IS NOT DISTINCT FROM grade_period_publications.technical_group_id
                AND a.academic_year_id = grade_period_publications.academic_year_id AND policy.id = evaluation_policy_version_id));

        DROP POLICY rls_published_scores_insert ON public.published_grade_scores;
        CREATE POLICY rls_published_scores_insert ON public.published_grade_scores FOR INSERT WITH CHECK (
            EXISTS (SELECT 1 FROM public.grade_period_publications p JOIN public.teacher_assignments a ON a.tenant_id = p.tenant_id AND a.id = p.teacher_assignment_id
                WHERE p.tenant_id = published_grade_scores.tenant_id AND p.id = publication_id
                AND public.app_class_includes_enrollment(p.tenant_id, p.section_id, p.technical_group_id, enrollment_id)
                AND p.is_current AND EXISTS (SELECT 1 FROM pg_catalog.pg_locks own_transaction
                    WHERE own_transaction.pid = pg_backend_pid() AND own_transaction.locktype = 'transactionid'
                    AND own_transaction.mode = 'ExclusiveLock' AND own_transaction.granted AND own_transaction.transactionid = p.xmin)
                AND p.published_by_membership_id = a.teacher_membership_id
                AND public.app_grading_teacher_membership(p.tenant_id, p.published_by_membership_id)));

        DROP POLICY rls_grade_entries_private_insert ON public.grade_entries;
        CREATE POLICY rls_grade_entries_private_insert ON public.grade_entries FOR INSERT WITH CHECK (
            teacher_assignment_id IS NOT NULL AND public.app_grading_teacher_membership(tenant_id, recorded_by_membership_id)
            AND EXISTS (SELECT 1 FROM public.teacher_assignments a JOIN public.student_enrollments e
                ON e.tenant_id = a.tenant_id AND e.academic_year_id = a.academic_year_id
                JOIN public.evaluation_policy_versions policy ON policy.tenant_id = a.tenant_id AND policy.academic_year_id = a.academic_year_id
                WHERE a.tenant_id = grade_entries.tenant_id AND a.id = teacher_assignment_id
                AND a.subject_id = grade_entries.subject_id AND a.teacher_membership_id = recorded_by_membership_id
                AND public.app_class_includes_enrollment(a.tenant_id, a.section_id, a.technical_group_id, e.id)
                AND e.id = enrollment_id AND policy.id = evaluation_policy_version_id));

        -- Al editar una nota técnica no se exige que el estudiante siga en la técnica: reabrir un período incluye las
        -- notas de quien se cambió. La pertenencia se validó al crearla y su matrícula y asignación son inmutables.
        DROP POLICY rls_grade_entries_private_update ON public.grade_entries;
        CREATE POLICY rls_grade_entries_private_update ON public.grade_entries FOR UPDATE USING
            (public.app_grading_teacher_membership(tenant_id, recorded_by_membership_id)) WITH CHECK (
            teacher_assignment_id IS NOT NULL AND public.app_grading_teacher_membership(tenant_id, recorded_by_membership_id)
            AND EXISTS (SELECT 1 FROM public.teacher_assignments a JOIN public.student_enrollments e
                ON e.tenant_id = a.tenant_id AND e.academic_year_id = a.academic_year_id
                JOIN public.evaluation_policy_versions policy ON policy.tenant_id = a.tenant_id AND policy.academic_year_id = a.academic_year_id
                WHERE a.tenant_id = grade_entries.tenant_id AND a.id = teacher_assignment_id
                AND a.subject_id = grade_entries.subject_id AND a.teacher_membership_id = recorded_by_membership_id
                AND (a.technical_group_id IS NOT NULL OR e.section_id = a.section_id)
                AND e.id = enrollment_id AND policy.id = evaluation_policy_version_id));

        CREATE OR REPLACE FUNCTION public.app_validate_grade_publication()
        RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, public AS $$
        DECLARE publication public.grade_period_publications%ROWTYPE; score_count integer; score_fingerprint text;
            roster_count integer; class_fingerprint text;
        BEGIN
            SELECT * INTO publication FROM public.grade_period_publications WHERE tenant_id = NEW.tenant_id AND id = NEW.id;
            IF NOT FOUND OR NOT publication.is_current THEN RETURN NULL; END IF;
            SELECT count(*), encode(sha256(convert_to(COALESCE(string_agg(score.enrollment_id::text, ',' ORDER BY score.enrollment_id::text COLLATE "C"), ''), 'UTF8')), 'hex')
                INTO score_count, score_fingerprint FROM public.published_grade_scores score
                WHERE score.tenant_id = publication.tenant_id AND score.publication_id = publication.id;
            SELECT count(*), encode(sha256(convert_to(COALESCE(string_agg(r.enrollment_id::text, ',' ORDER BY r.enrollment_id::text COLLATE "C"), ''), 'UTF8')), 'hex')
                INTO roster_count, class_fingerprint
                FROM public.app_class_roster(publication.tenant_id, publication.section_id, publication.technical_group_id) r;
            IF score_count <> publication.enrollment_count OR score_fingerprint <> publication.roster_fingerprint
                OR publication.roster_fingerprint <> class_fingerprint OR score_count <> roster_count THEN
                RAISE EXCEPTION 'La publicación debe contener todas las matrículas activas y su huella vigente.' USING ERRCODE = '23514';
            END IF;
            RETURN NULL;
        END;
        $$;

        CREATE OR REPLACE FUNCTION public.app_protect_grade_publication()
        RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, public AS $$
        BEGIN
            IF NEW.id <> OLD.id OR NEW.tenant_id <> OLD.tenant_id OR NEW.teacher_assignment_id <> OLD.teacher_assignment_id
                OR NEW.section_id IS DISTINCT FROM OLD.section_id OR NEW.technical_group_id IS DISTINCT FROM OLD.technical_group_id
                OR NEW.academic_year_id <> OLD.academic_year_id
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

        ALTER POLICY rls_course_attendance_records_teacher_isolation ON public.course_attendance_records
        WITH CHECK (
            public.app_execution_mode() = 'tenant'
            AND public.app_current_tenant_id() IS NOT NULL
            AND tenant_id = public.app_current_tenant_id()
            AND EXISTS (
                SELECT 1 FROM public.tenant_memberships membership
                JOIN public.teacher_assignments assignment
                  ON assignment.tenant_id = membership.tenant_id
                 AND assignment.teacher_membership_id = membership.id
                WHERE membership.tenant_id = course_attendance_records.tenant_id
                  AND membership.id = course_attendance_records.recorded_by_membership_id
                  AND membership.user_id = public.app_current_user_id()
                  AND membership.status = 'Active'
                  AND assignment.id = course_attendance_records.teacher_assignment_id
                  AND assignment.section_id IS NOT DISTINCT FROM course_attendance_records.section_id
                  AND assignment.technical_group_id IS NOT DISTINCT FROM course_attendance_records.technical_group_id
            )
            AND (technical_group_id IS NULL
                OR public.app_class_includes_enrollment(tenant_id, NULL, technical_group_id, enrollment_id))
        );
        """;

    /// <summary>Restaura las reglas anteriores, solo por sección. Debe ejecutarse antes de quitar las columnas nuevas.</summary>
    public static string BuildTechnicalClassesDownSql() => """
        DROP POLICY rls_grade_publications_insert ON public.grade_period_publications;
        CREATE POLICY rls_grade_publications_insert ON public.grade_period_publications FOR INSERT WITH CHECK (
            reopen_reason IS NULL AND public.app_grading_teacher_membership(tenant_id, published_by_membership_id)
            AND EXISTS (SELECT 1 FROM public.teacher_assignments a JOIN public.evaluation_policy_versions policy
                ON policy.tenant_id = a.tenant_id AND policy.academic_year_id = a.academic_year_id
                WHERE a.tenant_id = grade_period_publications.tenant_id AND a.id = teacher_assignment_id
                AND a.teacher_membership_id = published_by_membership_id AND a.section_id = grade_period_publications.section_id
                AND a.academic_year_id = grade_period_publications.academic_year_id AND policy.id = evaluation_policy_version_id));

        DROP POLICY rls_published_scores_insert ON public.published_grade_scores;
        CREATE POLICY rls_published_scores_insert ON public.published_grade_scores FOR INSERT WITH CHECK (
            EXISTS (SELECT 1 FROM public.grade_period_publications p JOIN public.teacher_assignments a ON a.tenant_id = p.tenant_id AND a.id = p.teacher_assignment_id
                JOIN public.student_enrollments e ON e.tenant_id = p.tenant_id AND e.section_id = p.section_id
                WHERE p.tenant_id = published_grade_scores.tenant_id AND p.id = publication_id AND e.id = enrollment_id
                AND p.is_current AND EXISTS (SELECT 1 FROM pg_catalog.pg_locks own_transaction
                    WHERE own_transaction.pid = pg_backend_pid() AND own_transaction.locktype = 'transactionid'
                    AND own_transaction.mode = 'ExclusiveLock' AND own_transaction.granted AND own_transaction.transactionid = p.xmin)
                AND p.published_by_membership_id = a.teacher_membership_id
                AND public.app_grading_teacher_membership(p.tenant_id, p.published_by_membership_id)));

        DROP POLICY rls_grade_entries_private_insert ON public.grade_entries;
        CREATE POLICY rls_grade_entries_private_insert ON public.grade_entries FOR INSERT WITH CHECK (
            teacher_assignment_id IS NOT NULL AND public.app_grading_teacher_membership(tenant_id, recorded_by_membership_id)
            AND EXISTS (SELECT 1 FROM public.teacher_assignments a JOIN public.student_enrollments e
                ON e.tenant_id = a.tenant_id AND e.section_id = a.section_id AND e.academic_year_id = a.academic_year_id
                JOIN public.evaluation_policy_versions policy ON policy.tenant_id = a.tenant_id AND policy.academic_year_id = a.academic_year_id
                WHERE a.tenant_id = grade_entries.tenant_id AND a.id = teacher_assignment_id
                AND a.subject_id = grade_entries.subject_id AND a.teacher_membership_id = recorded_by_membership_id
                AND e.id = enrollment_id AND policy.id = evaluation_policy_version_id));

        DROP POLICY rls_grade_entries_private_update ON public.grade_entries;
        CREATE POLICY rls_grade_entries_private_update ON public.grade_entries FOR UPDATE USING
            (public.app_grading_teacher_membership(tenant_id, recorded_by_membership_id)) WITH CHECK (
            teacher_assignment_id IS NOT NULL AND public.app_grading_teacher_membership(tenant_id, recorded_by_membership_id)
            AND EXISTS (SELECT 1 FROM public.teacher_assignments a JOIN public.student_enrollments e
                ON e.tenant_id = a.tenant_id AND e.section_id = a.section_id AND e.academic_year_id = a.academic_year_id
                JOIN public.evaluation_policy_versions policy ON policy.tenant_id = a.tenant_id AND policy.academic_year_id = a.academic_year_id
                WHERE a.tenant_id = grade_entries.tenant_id AND a.id = teacher_assignment_id
                AND a.subject_id = grade_entries.subject_id AND a.teacher_membership_id = recorded_by_membership_id
                AND e.id = enrollment_id AND policy.id = evaluation_policy_version_id));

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

        ALTER POLICY rls_course_attendance_records_teacher_isolation ON public.course_attendance_records
        WITH CHECK (
            public.app_execution_mode() = 'tenant'
            AND public.app_current_tenant_id() IS NOT NULL
            AND tenant_id = public.app_current_tenant_id()
            AND EXISTS (
                SELECT 1 FROM public.tenant_memberships membership
                JOIN public.teacher_assignments assignment
                  ON assignment.tenant_id = membership.tenant_id
                 AND assignment.teacher_membership_id = membership.id
                WHERE membership.tenant_id = course_attendance_records.tenant_id
                  AND membership.id = course_attendance_records.recorded_by_membership_id
                  AND membership.user_id = public.app_current_user_id()
                  AND membership.status = 'Active'
                  AND assignment.id = course_attendance_records.teacher_assignment_id
                  AND assignment.section_id = course_attendance_records.section_id
            )
        );

        DROP FUNCTION public.app_class_roster(uuid, uuid, uuid);
        DROP FUNCTION public.app_class_includes_enrollment(uuid, uuid, uuid, uuid);
        """;
}

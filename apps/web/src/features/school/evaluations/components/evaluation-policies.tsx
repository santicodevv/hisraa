"use client";

import { useState } from "react";
import { CalendarRange, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { SchoolPagination } from "../../components/school-pagination";
import { schoolYearLabel } from "../../report-cards/schemas/report-card-schemas";
import { paginateRecords } from "../../students/schemas/student-directory";
import { useEvaluationPolicyPanel } from "../hooks/use-evaluation-policy-form";
import type { EvaluationsState } from "../hooks/use-evaluations-workspace";
import { supportsFourPeriodAverage } from "../schemas/policy-view";
import { EvaluationPolicyForm } from "./evaluation-policy-form";
import styles from "./policies.module.css";

interface EvaluationPoliciesProps {
  state: EvaluationsState;
  creating: boolean;
  canManage?: boolean;
}

export function EvaluationPolicies({
  state: s,
  creating,
  canManage = true,
}: EvaluationPoliciesProps) {
  const { isOpen, openPanel, closePanel } = useEvaluationPolicyPanel(creating);
  const active =
    s.gradingOverview.activePolicy?.academicYearId === s.selectedAcademicYearId
      ? s.gradingOverview.activePolicy
      : null;
  const history = s.gradingOverview.policies.filter(
    (policy) => policy.academicYearId === s.selectedAcademicYearId && policy.id !== active?.id,
  );
  const [page, setPage] = useState(1);
  const list = paginateRecords(history, page, 8);
  const year = s.academicYears?.find((item) => item.id === s.selectedAcademicYearId);

  return (
    <div className={styles.workspace} aria-busy={s.isLoadingFilters}>
      <div className={styles.toolbar}>
        <div className={styles.toolbarText}>
          <h2>Reglas de calificación</h2>
          <p>La nota mínima para aprobar una materia y cómo se calcula su final.</p>
        </div>
        <div className={styles.toolbarActions}>
          {year && (
            <span className={styles.yearPill}>
              <CalendarRange size={15} aria-hidden="true" />
              {schoolYearLabel(year.code)}
            </span>
          )}
          {canManage && (
            <Button onClick={openPanel}>
              <Plus aria-hidden="true" />
              Nuevas reglas
            </Button>
          )}
        </div>
      </div>

      {!canManage ? (
        <section className={styles.emptyCard}>
          <EmptyState
            variant="school"
            title="Sin permiso para administrar reglas de calificación"
            description="La configuración académica corresponde a la administración de la institución."
          />
        </section>
      ) : active ? (
        <section className={styles.card} aria-labelledby="active-policy-title">
          <div className={styles.cardHeader}>
            <div>
              <p className={styles.eyebrow}>Reglas vigentes</p>
              <h3 id="active-policy-title" className={styles.cardTitle}>
                {active.name}
              </h3>
              <p className={styles.cardCode}>{active.policyCode}</p>
            </div>
            <span className={styles.activePill}>Vigente · versión {active.versionNumber}</span>
          </div>

          <dl className={styles.stats}>
            <div className={styles.stat}>
              <dt className={styles.statLabel}>Nota mínima para aprobar una materia</dt>
              <dd className={styles.statValue}>{active.minPassingScore} de 100</dd>
            </div>
            <div className={styles.stat}>
              <dt className={styles.statLabel}>Cálculo de la nota final</dt>
              <dd className={styles.statValueText}>
                {supportsFourPeriodAverage(active)
                  ? "Promedio de P1, P2, P3 y P4"
                  : "Esta versión requiere revisar su configuración de cálculo"}
              </dd>
            </div>
            <div className={styles.stat}>
              <dt className={styles.statLabel}>Revisión con el colegio piloto</dt>
              <dd className={styles.statValueText}>
                {active.isValidatedWithPilotSchool
                  ? "Revisión registrada"
                  : "Sin registro de revisión"}
              </dd>
            </div>
          </dl>

          <div className={styles.notes}>
            <p className={styles.note}>
              Una final igual o mayor que {active.minPassingScore} se muestra como aprobada. Esto
              describe el resultado de una materia; no decide automáticamente la promoción del
              estudiante.
            </p>
            {supportsFourPeriodAverage(active) && (
              <p className={styles.note}>
                Los cuatro períodos tienen el mismo peso. El boletín final sale cuando el tutor
                aprueba el cierre de la sección.
              </p>
            )}
          </div>
        </section>
      ) : (
        <section className={styles.emptyCard}>
          <EmptyState
            variant="school"
            title="Sin reglas vigentes"
            description="Este año todavía no tiene reglas vigentes. Crea las reglas de calificación antes de publicar los períodos de las materias."
            action={<Button onClick={openPanel}>Crear reglas de calificación</Button>}
          />
        </section>
      )}

      {canManage && history.length > 0 && (
        <section className={styles.card} aria-labelledby="policy-history-title">
          <div>
            <h3 id="policy-history-title" className={styles.cardTitle}>
              Historial de reglas
            </h3>
            <p className={styles.cardCode}>Versiones anteriores, solo para consulta.</p>
          </div>
          <ul className={styles.history} key={list.page}>
            {list.rows.map((policy, index) => (
              <li key={policy.id} style={{ animationDelay: `${index * 30}ms` }}>
                <div className={styles.historyName}>
                  <strong>{policy.name}</strong>
                  <span>{policy.policyCode}</span>
                </div>
                <span className={styles.historyMeta}>Versión {policy.versionNumber}</span>
                <span className={styles.historyMeta}>Mínima {policy.minPassingScore}</span>
              </li>
            ))}
          </ul>
          {list.pages > 1 && (
            <SchoolPagination
              variant="school"
              page={list.page}
              pages={list.pages}
              total={list.total}
              onPage={setPage}
            />
          )}
        </section>
      )}

      {isOpen && canManage && <EvaluationPolicyForm state={s} onClose={closePanel} />}
    </div>
  );
}

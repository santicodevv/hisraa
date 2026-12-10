"use client";

import { CalendarDays, Hash, Plus, RefreshCw, Target } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { EmptyState } from "@/components/shared/empty-state";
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
  const yearOptions = (s.academicYears ?? []).map((y) => ({ value: y.id, label: y.code }));
  const yearCode = (id: string) => s.academicYears?.find((y) => y.id === id)?.code ?? "—";

  return (
    <div className={styles.workspace} aria-busy={s.isLoadingFilters}>
      <header className={styles.header}>
        <div className={styles.headerText}>
          <h1 className="text-school-page">Reglas de calificación</h1>
          <p className="text-school-body text-school-secondary mt-1.5">
            Define la nota mínima para aprobar una materia y cómo se calcula su final en cada año
            escolar.
          </p>
        </div>
        <div className={styles.headerActions}>
          {yearOptions.length > 0 && (
            <Select
              id="policies-academic-year"
              aria-label="Año escolar"
              value={s.selectedAcademicYearId}
              onValueChange={(value) => void s.handleAcademicYearChange(value)}
              options={yearOptions}
              placeholder="Seleccionar año"
              disabled={s.isLoadingFilters}
              className={styles.yearSelect}
            />
          )}
          <Button
            variant="outline"
            disabled={s.isLoadingFilters}
            onClick={() => void s.handleRefresh()}
          >
            <RefreshCw className={s.isLoadingFilters ? "animate-spin" : ""} aria-hidden="true" />
            {s.isLoadingFilters ? "Actualizando…" : "Actualizar"}
          </Button>
          {canManage && (
            <Button onClick={openPanel}>
              <Plus aria-hidden="true" />
              Nuevas reglas
            </Button>
          )}
        </div>
      </header>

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
              <p className={styles.eyebrow}>Reglas de calificación vigentes</p>
              <h2 id="active-policy-title" className={styles.cardTitle}>
                {active.name}
              </h2>
              <p className={styles.cardCode}>{active.policyCode}</p>
            </div>
            <Badge variant="success">Vigente · versión {active.versionNumber}</Badge>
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
                Los cuatro períodos tienen el mismo peso. Publicar las notas de una materia no emite
                la boleta: el tutor revisa y publica el cierre de la sección.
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
        <section className="flex flex-col gap-3" aria-labelledby="policy-history-title">
          <div className={styles.sectionHeading}>
            <h2 id="policy-history-title">Historial de reglas</h2>
            <span>Versiones anteriores conservadas para consulta</span>
          </div>
          <div className={styles.grid}>
            {history.map((p) => (
              <article key={p.id} className={styles.historyCard}>
                <div className={styles.cardHeader}>
                  <div>
                    <h3 className={styles.cardTitle}>{p.name}</h3>
                    <p className={styles.cardCode}>{p.policyCode}</p>
                  </div>
                  <Badge variant={p.isValidatedWithPilotSchool ? "success" : "secondary"}>
                    {p.isValidatedWithPilotSchool
                      ? "Revisión registrada"
                      : "Sin registro de revisión"}
                  </Badge>
                </div>
                <div className={styles.historyMeta}>
                  <span className={styles.historyMetaItem}>
                    <Hash className="size-4" aria-hidden="true" />
                    Versión {p.versionNumber}
                  </span>
                  <span className={styles.historyMetaItem}>
                    <Target className="size-4" aria-hidden="true" />
                    Mínima {p.minPassingScore}
                  </span>
                  <span className={styles.historyMetaItem}>
                    <CalendarDays className="size-4" aria-hidden="true" />
                    {yearCode(p.academicYearId)}
                  </span>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {isOpen && canManage && <EvaluationPolicyForm state={s} onClose={closePanel} />}
    </div>
  );
}

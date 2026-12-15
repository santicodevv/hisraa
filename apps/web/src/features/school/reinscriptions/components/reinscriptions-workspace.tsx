"use client";
import { ProblemAlert } from "@/components/api/problem-alert";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select } from "@/components/ui/select";
import { EmptyState } from "@/components/shared/empty-state";
import { StudentIcon } from "../../students/components/student-icon";
import { StudentFormField } from "../../students/components/student-form-field";
import {
  useReinscriptionsWorkspace,
  type WorkspaceView,
} from "../hooks/use-reinscriptions-workspace";
import type { DocumentRequirementDto } from "../../admissions/schemas/admission-schemas";
import type { ReinscriptionOverviewDto } from "../schemas/reinscription-schemas";
import type { AcademicYearDto, GradeLevelDto, ProblemDetails } from "@/lib/api/types";
import { ReinscriptionPendingExams } from "./reinscription-pending-exams";
import { ReinscriptionRecoveryPanel } from "./reinscription-recovery-panel";
import { ReinscriptionRowPanel } from "./reinscription-row-panel";
import { ReinscriptionRuleCard } from "./reinscription-rule-card";
import { ReinscriptionSummary } from "./reinscription-summary";
import { ReinscriptionTable } from "./reinscription-table";
import styles from "./reinscriptions.module.css";

interface Props {
  initialOverview: ReinscriptionOverviewDto | null;
  requirements: DocumentRequirementDto[];
  academicYears: AcademicYearDto[];
  gradeLevels: GradeLevelDto[];
  initialProblem: ProblemDetails | null;
  csrfToken: string;
  canRead: boolean;
  canManage: boolean;
  reinscriptionsAvailable: boolean;
}

export function ReinscriptionsWorkspace({ canRead, ...data }: Props) {
  const s = useReinscriptionsWorkspace(data);
  const hasYears = s.academicYears.length > 0;
  const showContent = canRead && hasYears;
  return (
    <div className={styles.workspace} aria-busy={s.isPending}>
      <header className="flex flex-wrap items-center gap-4">
        <div className="min-w-0 basis-full lg:flex-1 lg:basis-0">
          <h1 className="text-school-page">Reinscripciones</h1>
          <p className="text-school-body text-school-secondary mt-1.5">
            Confirma quién regresa el próximo año y a qué grado pasa según sus notas.
          </p>
        </div>
        {showContent && (
          <Button variant="outline" disabled={s.isPending} onClick={s.handleRefresh}>
            <StudentIcon name="refresh" />
            {s.isPending ? "Actualizando…" : "Actualizar"}
          </Button>
        )}
      </header>
      {s.problem && (
        <div className="animate-fade-in-up">
          <ProblemAlert problem={s.problem} />
        </div>
      )}
      {showContent && (
        <section className={styles.yearPickers} aria-label="Años escolares">
          <StudentFormField id="reinscription-source-year" label="Año que termina">
            <Select
              id="reinscription-source-year"
              aria-label="Año que termina"
              options={s.yearOptions}
              value={s.sourceYearId}
              placeholder="Selecciona el año"
              onValueChange={s.changeSourceYear}
              disabled={s.isPending}
              className="w-full"
            />
          </StudentFormField>
          <StudentFormField id="reinscription-target-year" label="Año que empieza">
            <Select
              id="reinscription-target-year"
              aria-label="Año que empieza"
              options={s.yearOptions}
              value={s.targetYearId}
              placeholder="Selecciona el año"
              onValueChange={s.changeTargetYear}
              disabled={s.isPending}
              className="w-full"
            />
          </StudentFormField>
        </section>
      )}
      {!showContent ? (
        <section className={styles.directory}>
          <EmptyState
            variant="school"
            className="animate-fade-in-up"
            title={
              !canRead
                ? "Sin permiso para consultar reinscripciones"
                : s.problem
                  ? "No se pudo cargar la información"
                  : "No hay años escolares disponibles"
            }
            description={
              !canRead
                ? "Tu equipo de administración puede revisar los accesos de tu cuenta."
                : s.problem
                  ? "Vuelve a intentarlo para obtener las reinscripciones del colegio."
                  : "Crea el año que termina y el año que empieza para preparar las reinscripciones."
            }
            action={
              s.problem && canRead ? (
                <Button variant="outline" disabled={s.isPending} onClick={s.handleRefresh}>
                  Reintentar
                </Button>
              ) : undefined
            }
          />
        </section>
      ) : !s.overview ? (
        <section className={styles.directory}>
          <EmptyState
            variant="school"
            className="animate-fade-in-up"
            icon={<StudentIcon name="empty-students" />}
            title={
              s.isPending
                ? "Cargando estudiantes…"
                : s.problem
                  ? "No se pudo cargar la información"
                  : "Elige los años para ver las reinscripciones"
            }
            description={
              s.isPending
                ? "Estamos calculando los resultados del año."
                : s.problem
                  ? "Revisa los años seleccionados o vuelve a intentarlo."
                  : "Selecciona el año que termina y el año que empieza."
            }
            action={
              s.problem && !s.isPending ? (
                <Button variant="outline" onClick={s.handleRefresh}>
                  Reintentar
                </Button>
              ) : undefined
            }
          />
        </section>
      ) : (
        <>
          <SegmentedControl
            name="reinscription-view"
            label="Vista de reinscripciones"
            className={`${styles.tabs} w-full sm:w-auto`}
            options={[
              { value: "endOfYear", label: "Fin de año" },
              {
                value: "pending",
                label: (
                  <>
                    Asignaturas pendientes
                    <span className={styles.tabCount}>{s.pendingRows.length}</span>
                  </>
                ),
              },
            ]}
            value={s.view}
            onValueChange={(value) => s.setView(value as WorkspaceView)}
          />
          {s.view === "endOfYear" ? (
            <div key="endOfYear" className={styles.view}>
              <ReinscriptionRuleCard state={s} />
              <ReinscriptionSummary state={s} />
              <ReinscriptionTable state={s} />
            </div>
          ) : (
            <div key="pending" className={styles.view}>
              <ReinscriptionPendingExams state={s} />
            </div>
          )}
        </>
      )}
      {s.canManage && s.panelRow && <ReinscriptionRowPanel state={s} />}
      {s.canManage && s.recoveryRow && <ReinscriptionRecoveryPanel state={s} />}
    </div>
  );
}

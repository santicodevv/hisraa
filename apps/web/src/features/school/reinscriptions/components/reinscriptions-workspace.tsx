"use client";
import { ArrowRight, RefreshCw } from "lucide-react";
import { ProblemAlert } from "@/components/api/problem-alert";
import { Select } from "@/components/ui/select";
import { EmptyState } from "@/components/shared/empty-state";
import { StudentIcon } from "../../students/components/student-icon";
import { useReinscriptionsWorkspace } from "../hooks/use-reinscriptions-workspace";
import type { DocumentRequirementDto } from "../../admissions/schemas/admission-schemas";
import type { ReinscriptionOverviewDto } from "../schemas/reinscription-schemas";
import type { AcademicYearDto, GradeLevelDto, ProblemDetails } from "@/lib/api/types";
import { ReinscriptionList } from "./reinscription-list";
import { ReinscriptionPendingExams } from "./reinscription-pending-exams";
import { ReinscriptionRowPanel } from "./reinscription-row-panel";
import { ReinscriptionTabs } from "./reinscription-tabs";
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
  const retry = (
    <button
      type="button"
      className={styles.secondaryAction}
      disabled={s.isPending}
      onClick={s.handleRefresh}
    >
      Reintentar
    </button>
  );
  return (
    <div className={styles.workspace} aria-busy={s.isPending}>
      <header className={styles.pageHeader}>
        <div className={styles.pageHeaderText}>
          <h1 className={styles.pageTitle}>Reinscripciones</h1>
          <p className={styles.pageSubtitle}>
            Confirma quién regresa el próximo año y a qué grado pasa según sus notas.
          </p>
        </div>
        {showContent && (
          <div className={styles.headerActions}>
            <div className={styles.cycleControls} role="group" aria-label="Años escolares">
              <Select
                id="reinscription-source-year"
                aria-label="Año que termina"
                options={s.yearOptions}
                value={s.sourceYearId}
                placeholder="Año saliente"
                onValueChange={s.changeSourceYear}
                disabled={s.isPending}
                className={styles.yearSelect}
              />
              <ArrowRight size={14} className={styles.cycleArrow} aria-hidden="true" />
              <Select
                id="reinscription-target-year"
                aria-label="Año que empieza"
                options={s.yearOptions}
                value={s.targetYearId}
                placeholder="Año entrante"
                onValueChange={s.changeTargetYear}
                disabled={s.isPending}
                className={styles.yearSelect}
              />
            </div>
            <button
              type="button"
              className={styles.secondaryAction}
              disabled={s.isPending}
              onClick={s.handleRefresh}
            >
              <RefreshCw
                size={15}
                className={s.isPending ? styles.spin : undefined}
                aria-hidden="true"
              />
              {s.isPending ? "Actualizando…" : "Actualizar"}
            </button>
          </div>
        )}
      </header>

      {s.problem && (
        <div className="animate-fade-in-up">
          <ProblemAlert problem={s.problem} />
        </div>
      )}

      {!showContent ? (
        <section className={styles.emptySurface}>
          <EmptyState
            variant="school"
            className="animate-fade-in-up flex-1"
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
            action={s.problem && canRead ? retry : undefined}
          />
        </section>
      ) : !s.overview ? (
        <section className={styles.emptySurface}>
          <EmptyState
            variant="school"
            className="animate-fade-in-up flex-1"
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
                  : "Indica de qué año vienen los estudiantes y a qué año pasan."
            }
            action={s.problem && !s.isPending ? retry : undefined}
          />
        </section>
      ) : (
        <>
          <ReinscriptionTabs state={s} />
          {s.view === "endOfYear" ? (
            <div
              key="endOfYear"
              className={styles.view}
              role="tabpanel"
              id="reinscription-panel-endOfYear"
            >
              <ReinscriptionList state={s} />
            </div>
          ) : (
            <div
              key="pending"
              className={styles.view}
              role="tabpanel"
              id="reinscription-panel-pending"
            >
              <ReinscriptionPendingExams state={s} />
            </div>
          )}
        </>
      )}
      {s.canManage && s.panelRow && <ReinscriptionRowPanel state={s} />}
    </div>
  );
}

"use client";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { EmptyState } from "@/components/shared/empty-state";
import { SchoolIcon } from "@/components/shared/school-icon";
import { ProblemAlert } from "@/components/api/problem-alert";
import { useEnrollmentsWorkspace, type EnrollmentsView } from "../hooks/use-enrollments-workspace";
import type { EnrollmentsWorkspaceData } from "../schemas/enrollment-types";
import { EnrollmentSections } from "./enrollment-sections";
import { EnrollmentRoster } from "./enrollment-roster";
import { EnrollmentStatusPanel } from "./enrollment-status-panel";
import { PlacementView } from "./placement-view";
import styles from "./enrollments.module.css";

export function EnrollmentsWorkspace({ data }: { data: EnrollmentsWorkspaceData }) {
  const s = useEnrollmentsWorkspace(data);
  const pendingCount = s.placement.overview?.candidates.length;
  return (
    <div className={styles.workspace} aria-busy={s.busy}>
      <header className="flex flex-wrap items-center gap-4">
        <div className="min-w-0 basis-full lg:flex-1 lg:basis-0">
          <h1 className="text-school-page">Ubicación en cursos</h1>
          <p className="text-school-body text-school-secondary mt-1.5">
            Asigna a cada estudiante inscrito o reinscrito la sección de su grado.
          </p>
        </div>
        <label className={styles.year}>
          <span>Año escolar</span>
          <select
            aria-label="Año escolar de ubicación"
            value={s.yearId}
            onChange={(event) => s.changeYear(event.target.value)}
            disabled={!s.years.length || s.busy}
          >
            {!s.years.length && <option value="">No disponible</option>}
            {s.years.map((year) => (
              <option key={year.id} value={year.id}>
                {year.code}
              </option>
            ))}
          </select>
          <SchoolIcon name="down" />
        </label>
      </header>
      {data.problems.length > 0 && (
        <div className="space-y-3">
          {data.problems.map(({ source, problem }) => (
            <ProblemAlert key={source} problem={problem} />
          ))}
          <Button variant="outline" onClick={s.refresh} disabled={s.refreshing}>
            Reintentar
          </Button>
        </div>
      )}
      {!data.canReadEnrollments || data.overview === null ? (
        <section className={styles.panel}>
          <EmptyState
            variant="school"
            title={
              data.problems.length
                ? "No se pudo cargar la información"
                : "Sin permiso para consultar la ubicación en cursos"
            }
            description={
              data.problems.length
                ? "Vuelve a intentarlo para consultar los registros del colegio."
                : "Tu equipo de administración puede revisar los accesos de tu cuenta."
            }
          />
        </section>
      ) : (
        <>
          <SegmentedControl
            name="enrollments-view"
            label="Vista de ubicación"
            value={s.view}
            onValueChange={(value) => s.changeView(value as EnrollmentsView)}
            options={[
              {
                value: "pending",
                label: pendingCount ? `Por ubicar (${pendingCount})` : "Por ubicar",
              },
              { value: "sections", label: "Secciones" },
            ]}
          />
          {s.view === "pending" ? (
            <div key="pending" className="animate-fade-in-up flex flex-1 flex-col">
              <PlacementView state={s} />
            </div>
          ) : (
            <div key="sections" className="animate-fade-in-up flex flex-1 flex-col gap-4">
              {s.selectedYear?.isClosed && (
                <p className="text-school-small text-school-secondary">
                  El año seleccionado está cerrado. Sus ubicaciones permanecen disponibles para
                  consulta.
                </p>
              )}
              <div className={styles.content}>
                <EnrollmentSections state={s} />
                <EnrollmentRoster state={s} />
              </div>
            </div>
          )}
        </>
      )}
      {s.statusTarget && <EnrollmentStatusPanel state={s} />}
    </div>
  );
}

import Link from "next/link";
import { ProblemAlert } from "@/components/api/problem-alert";
import { EmptyState } from "@/components/shared/empty-state";
import { SchoolIcon } from "@/components/shared/school-icon";
import { Button } from "@/components/ui/button";
import { placementSummaryLabel } from "../schemas/placement-schemas";
import type { EnrollmentsWorkspaceState } from "../hooks/use-enrollments-workspace";
import { PlacementCapacity } from "./placement-capacity";
import { PlacementFooter } from "./placement-footer";
import { PlacementGroup } from "./placement-group";
import styles from "./placements.module.css";

export function PlacementView({ state: s }: { state: EnrollmentsWorkspaceState }) {
  const p = s.placement;
  const overview = p.overview;
  if (!overview) {
    return (
      <section className={styles.view}>
        {p.problem && <ProblemAlert problem={p.problem} />}
        <EmptyState
          variant="school"
          className="animate-fade-in-up"
          icon={<SchoolIcon name="empty-students" />}
          title={
            p.isPending
              ? "Cargando estudiantes por ubicar…"
              : s.yearId
                ? "No se pudo cargar la ubicación"
                : "No hay años escolares disponibles"
          }
          description={
            p.isPending
              ? "Estamos consultando los cupos y los candidatos del año."
              : s.yearId
                ? "Vuelve a intentarlo para consultar los estudiantes por ubicar."
                : "Crea un año escolar para ubicar estudiantes en sus cursos."
          }
          action={
            s.yearId && !p.isPending ? (
              <Button variant="outline" onClick={p.refresh}>
                Reintentar
              </Button>
            ) : undefined
          }
        />
      </section>
    );
  }
  return (
    <section className={styles.view} aria-label="Estudiantes por ubicar" aria-busy={p.isPending}>
      {overview.isClosed && (
        <p className={styles.notice} role="status">
          El año {overview.academicYearCode} está cerrado. La ubicación es solo de consulta.
        </p>
      )}
      {p.problem && (
        <div className="animate-fade-in-up">
          <ProblemAlert problem={p.problem} />
        </div>
      )}
      {p.blockMessage && (
        <p className={styles.notice} role="alert">
          {p.blockMessage}
        </p>
      )}
      <p className={styles.summary} role="status">
        {placementSummaryLabel(overview)}
        <span className={styles.summaryHint}>Año escolar {overview.academicYearCode}</span>
      </p>
      <PlacementCapacity state={p} />
      {p.groups.length ? (
        p.groups.map((group, index) => (
          <PlacementGroup key={group.gradeLevelId} group={group} index={index} state={p} />
        ))
      ) : (
        <div className="bg-school-surface rounded-school-card flex flex-1">
          <EmptyState
            variant="school"
            className="animate-fade-in-up"
            icon={<SchoolIcon name="empty-students" />}
            title="Todos los estudiantes reinscritos e inscritos ya tienen sección."
            description="Cuando se reinscriba o se admita a un estudiante, aparecerá aquí para ubicarlo."
            action={
              <div className={styles.hints}>
                <Link href="/students/admissions" className={styles.hintLink}>
                  Ir a Inscripciones
                </Link>
                <Link href="/students/reinscriptions" className={styles.hintLink}>
                  Ir a Reinscripciones
                </Link>
              </div>
            }
          />
        </div>
      )}
      {p.canPlace && <PlacementFooter state={p} />}
    </section>
  );
}

import {
  Calendar,
  CalendarPlus,
  CalendarRange,
  CircleCheck,
  Layers,
  Lock,
  Plus,
} from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import type { AcademicYearDto } from "@/lib/api/types";
import { calculateAcademicYearProgress } from "../schemas/academic-schemas";
import { formatAcademicDate } from "../schemas/academic-view";
import type { AcademicState } from "../hooks/use-academic-workspace";
import styles from "./academic.module.css";

export function AcademicYearDirectory({
  state: s,
  canManage,
  onManagePeriods,
  onPrepareNext,
}: {
  state: AcademicState;
  canManage: boolean;
  onManagePeriods?: (year: AcademicYearDto) => void;
  /** Solo en años vigentes: copia los cursos vacíos al año siguiente. */
  onPrepareNext?: (year: AcademicYearDto) => void;
}) {
  if (!s.overview.academicYears.length) {
    return (
      <section className={styles.emptySurface}>
        <EmptyState
          variant="school"
          className="animate-fade-in-up flex-1"
          title="Aún no hay años escolares"
          description="Define el período escolar para crear secciones y registrar matrículas."
          action={
            canManage ? (
              <button
                type="button"
                className={styles.primaryAction}
                onClick={() => s.toggleDrawer("year")}
              >
                <Plus size={16} aria-hidden="true" />
                Crear año escolar
              </button>
            ) : undefined
          }
        />
      </section>
    );
  }

  return (
    <ul className={styles.yearList} aria-label="Años escolares">
      {s.overview.academicYears.map((year, index) => {
        const progress = calculateAcademicYearProgress(year.startDate, year.endDate);
        const sectionsLabel =
          year.sectionsCount === 1 ? "1 sección" : `${year.sectionsCount} secciones`;
        return (
          <li
            key={year.id}
            className={styles.yearCard}
            data-closed={year.isClosed || undefined}
            style={{ animationDelay: `${Math.min(index, 8) * 25}ms` }}
          >
            <div className={styles.yearMain}>
              <div className={styles.yearTitleLine}>
                <h2 className={styles.yearCode}>{year.code}</h2>
                <span
                  className={styles.statusChip}
                  data-tone={year.isClosed ? "neutral" : "success"}
                >
                  {year.isClosed ? (
                    <Lock size={12} strokeWidth={2.2} aria-hidden="true" />
                  ) : (
                    <CircleCheck size={12} strokeWidth={2.2} aria-hidden="true" />
                  )}
                  {year.isClosed ? "Cerrado" : "Vigente"}
                </span>
                <span className={styles.yearName}>· {year.name}</span>
              </div>

              <ul className={styles.chipRow} aria-label="Información del año escolar">
                <li className={styles.infoChip} data-tone="muted">
                  <Calendar size={12} aria-hidden="true" />
                  {formatAcademicDate(year.startDate)} – {formatAcademicDate(year.endDate)}
                </li>
                <li
                  className={styles.infoChip}
                  data-tone={year.sectionsCount > 0 ? "info" : "muted"}
                >
                  <Layers size={12} aria-hidden="true" />
                  {sectionsLabel}
                </li>
              </ul>

              <div className={styles.yearProgress} data-closed={year.isClosed || undefined}>
                <div className={styles.yearProgressMeta}>
                  <span>Progreso del año</span>
                  <strong>{progress}% transcurrido</strong>
                </div>
                <progress
                  value={progress}
                  max={100}
                  aria-label={`Progreso temporal del año ${year.code}`}
                />
              </div>
            </div>

            {(onManagePeriods || canManage) && (
              <div className={styles.yearSide}>
                <div
                  className={styles.cardActionGroup}
                  role="group"
                  aria-label={`Acciones para el año ${year.code}`}
                >
                  {onManagePeriods && (
                    <button
                      type="button"
                      className={styles.cardActionBtn}
                      disabled={s.isPending}
                      onClick={() => onManagePeriods(year)}
                    >
                      <CalendarRange size={14} aria-hidden="true" />
                      Períodos (P1–P4)
                    </button>
                  )}
                  {canManage && onPrepareNext && !year.isClosed && (
                    <button
                      type="button"
                      className={styles.cardActionBtn}
                      disabled={s.isPending}
                      onClick={() => onPrepareNext(year)}
                    >
                      <CalendarPlus size={14} aria-hidden="true" />
                      Preparar año siguiente
                    </button>
                  )}
                  {canManage && (
                    <button
                      type="button"
                      className={styles.cardActionBtn}
                      disabled={s.isPending}
                      onClick={() => s.handleToggleYearStatus(year.id, year.code, year.isClosed)}
                    >
                      {year.isClosed ? "Abrir año" : "Cerrar año"}
                    </button>
                  )}
                  {canManage && (
                    <button
                      type="button"
                      className={styles.cardActionBtn}
                      data-danger="true"
                      disabled={s.isPending || s.deletion.isDeleting}
                      aria-label={`Eliminar año escolar ${year.code}`}
                      onClick={() =>
                        s.deletion.request({ kind: "year", id: year.id, label: year.code })
                      }
                    >
                      Eliminar
                    </button>
                  )}
                </div>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

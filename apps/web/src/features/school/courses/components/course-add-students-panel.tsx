import { Search } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { SchoolSidePanel } from "../../components/school-side-panel";
import { PLACEMENT_SOURCE_META } from "../../enrollments/schemas/placement-schemas";
import { cn } from "@/lib/utils";
import { useTechnicalHidden } from "../../modules/technical-module-context";
import { placementTechnicalWarning } from "../../technical-tracks/schemas/technical-enrollment-schemas";
import { seatsLabel, type CourseSummaryDto } from "../schemas/course-schemas";
import type { CoursePlacementState } from "../hooks/use-course-placement";
import styles from "./courses.module.css";

const SOURCE_BADGE_CLASS = {
  default: styles.courseBadgePrimary,
  outline: styles.courseBadgeOutline,
  secondary: styles.courseBadgeMuted,
  warning: styles.courseBadgeWarning,
} as const;

export function CourseAddStudentsPanel({
  course,
  state: p,
}: {
  course: CourseSummaryDto;
  state: CoursePlacementState;
}) {
  const technicalHidden = useTechnicalHidden();
  const allSelected = p.visible.length > 0 && p.visible.every((i) => p.selected.has(i.studentId));
  return (
    <SchoolSidePanel
      title="Agregar estudiantes"
      subtitle={course.label}
      busy={p.pending}
      onClose={p.close}
      onExitAnimationReady={p.registerExit}
      onSubmit={(event) => {
        event.preventDefault();
        p.submit();
      }}
      submitLabel={p.selectedCount ? `Agregar ${p.selectedCount}` : "Agregar"}
      submitDisabled={p.selectedCount === 0}
    >
      <div className={styles.seatsBar}>
        <strong className="tabular-nums">{seatsLabel(p.remaining)}</strong>
        <span
          className={cn(
            styles.seatsSelected,
            p.selectedCount > 0 && styles.seatsSelectedActive,
            "tabular-nums",
          )}
        >
          {p.selectedCount} {p.selectedCount === 1 ? "seleccionado" : "seleccionados"}
        </span>
      </div>

      <div className={styles.pickSearch}>
        <Search size={15} aria-hidden="true" />
        <input
          type="search"
          className={styles.pSearchInput}
          aria-label="Buscar estudiante por ubicar"
          placeholder="Buscar por nombre o código…"
          value={p.query}
          onChange={(event) => p.setQuery(event.target.value)}
        />
      </div>

      {p.notice && <p className={styles.hint}>{p.notice}</p>}

      {p.visible.length === 0 ? (
        <p className={styles.pickEmpty}>
          {p.query ? "Ningún estudiante coincide." : "No hay estudiantes por ubicar en este grado."}
        </p>
      ) : (
        <div className={styles.pickCard}>
          <label className={styles.pickSelectAll}>
            <Checkbox
              checked={allSelected}
              disabled={p.remaining === 0}
              onChange={p.toggleVisible}
              aria-label="Seleccionar visibles"
            />
            <span>Seleccionar visibles</span>
            <span className={cn(styles.pickVisibleCount, "tabular-nums")}>
              {p.visible.length} {p.visible.length === 1 ? "estudiante" : "estudiantes"}
            </span>
          </label>
          <ul className={styles.pickList}>
            {p.visible.map((item) => {
              const checked = p.selected.has(item.studentId);
              const disabled = !checked && p.remaining - p.selectedCount <= 0;
              const source = PLACEMENT_SOURCE_META[item.source];
              const trackName = technicalHidden ? null : (item.technicalTrackName ?? null);
              const trackWarning = technicalHidden ? null : placementTechnicalWarning(item);
              return (
                <li key={item.studentId} className={styles.pickListItem}>
                  <label
                    className={styles.pickItem}
                    data-selected={checked}
                    data-disabled={disabled}
                  >
                    <Checkbox
                      checked={checked}
                      disabled={disabled}
                      onChange={() => p.toggle(item.studentId)}
                    />
                    <span className={styles.pickInfo}>
                      <span className={styles.rowName}>{item.studentFullName}</span>
                      <span className={cn(styles.rowCode, "tabular-nums")}>{item.studentCode}</span>
                      {trackName && <span className={styles.rowCode}>Técnica: {trackName}</span>}
                      {trackWarning && (
                        <span
                          role="status"
                          className={`${styles.rowCode} ${styles.pickWarning} animate-fade-in-up`}
                        >
                          {trackWarning}
                        </span>
                      )}
                    </span>
                    <span className={styles.pickBadges}>
                      <span
                        className={cn(
                          styles.courseBadge,
                          SOURCE_BADGE_CLASS[source.variant as keyof typeof SOURCE_BADGE_CLASS] ??
                            styles.courseBadgeOutline,
                        )}
                      >
                        {source.label}
                      </span>
                      {item.isRepeatingGrade && (
                        <span className={cn(styles.courseBadge, styles.courseBadgeWarning)}>
                          Repite
                        </span>
                      )}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </SchoolSidePanel>
  );
}

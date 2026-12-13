import { cn } from "@/lib/utils";
import {
  occupancyPercent,
  placementSectionLabel,
  placementShiftLabel,
  remainingSeats,
} from "../schemas/placement-schemas";
import type { PlacementsState } from "../hooks/use-placements";
import styles from "./placements.module.css";

export function PlacementCapacity({ state: p }: { state: PlacementsState }) {
  if (!p.gradeCapacity.length) return null;
  return (
    <section className={styles.capacityGrid} aria-label="Cupos por grado">
      {p.gradeCapacity.map((grade, index) => (
        <article
          key={grade.gradeLevelId}
          className={styles.capacityCard}
          style={{ animationDelay: `${Math.min(index, 8) * 30}ms` }}
        >
          <h3 className={styles.capacityTitle}>{grade.gradeLevelName}</h3>
          {grade.sections.map((section) => {
            const used = section.activeCount + (p.counts[section.sectionId] ?? 0);
            const full = remainingSeats(section, p.counts) === 0;
            const label = placementSectionLabel(section);
            return (
              <div key={section.sectionId} className={styles.capacityRow}>
                <div className={styles.capacityLine}>
                  <strong className="tabular-nums">
                    {label} · {used}/{section.capacity} cupos
                  </strong>
                  <span>{placementShiftLabel(section.shift)}</span>
                </div>
                <div
                  className={styles.track}
                  role="progressbar"
                  aria-label={`Ocupación de ${label}`}
                  aria-valuemin={0}
                  aria-valuemax={section.capacity}
                  aria-valuenow={Math.min(used, section.capacity)}
                >
                  <div
                    className={cn(styles.bar, full && styles.barFull)}
                    style={{ width: `${occupancyPercent(section, p.counts)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </article>
      ))}
    </section>
  );
}

import { Check } from "lucide-react";
import {
  coverageLabel,
  coveragePercent,
  coverageTone,
  groupSectionsByGrade,
} from "../schemas/teacher-load";
import styles from "./teacher-load.module.css";

type LoadListItem = {
  gradeLevelId: string;
  gradeLevelName: string;
  plannedCount: number;
  coveredCount: number;
};

/** Cursos (o clases técnicas) del año agrupados por grado, con su avance. */
export function TeacherLoadCourseList<T extends LoadListItem>({
  label,
  items,
  getId,
  getTitle,
  selectedId,
  busy,
  onSelect,
}: {
  label: string;
  items: readonly T[];
  getId: (item: T) => string;
  getTitle: (item: T) => string;
  selectedId: string | null;
  busy: boolean;
  onSelect: (id: string) => void;
}) {
  let index = 0;
  return (
    <nav className={styles.courses} aria-label={label} aria-busy={busy}>
      {groupSectionsByGrade(items).map((group) => (
        <div key={group.gradeLevelId} role="group" aria-label={group.gradeLevelName}>
          <p className={styles.gradeLabel}>{group.gradeLevelName}</p>
          {group.sections.map((item) => {
            const id = getId(item);
            const tone = coverageTone(item);
            const delay = Math.min(index++, 10) * 18;
            return (
              <button
                key={id}
                type="button"
                className={styles.course}
                aria-current={id === selectedId ? "true" : undefined}
                style={{ animationDelay: `${delay}ms` }}
                onClick={() => onSelect(id)}
              >
                <span className={styles.courseLine}>
                  <span>{getTitle(item)}</span>
                  <span className={styles.courseCount} data-tone={tone}>
                    {tone === "complete" && <Check size={13} aria-hidden="true" />}
                    {coverageLabel(item)}
                  </span>
                </span>
                <span className={styles.track} aria-hidden="true">
                  <span
                    className={styles.fill}
                    data-tone={tone}
                    style={{ width: `${coveragePercent(item)}%` }}
                  />
                </span>
              </button>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

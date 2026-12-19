import { Check } from "lucide-react";
import {
  coverageLabel,
  coveragePercent,
  coverageTone,
  groupSectionsByGrade,
  type TeacherLoadSectionDto,
} from "../schemas/teacher-load";
import styles from "./teacher-load.module.css";

export function TeacherLoadCourseList({
  items,
  selectedId,
  busy,
  onSelect,
}: {
  items: readonly TeacherLoadSectionDto[];
  selectedId: string | null;
  busy: boolean;
  onSelect: (sectionId: string) => void;
}) {
  let index = 0;
  return (
    <nav className={styles.courses} aria-label="Cursos del año" aria-busy={busy}>
      {groupSectionsByGrade(items).map((group) => (
        <div key={group.gradeLevelId} role="group" aria-label={group.gradeLevelName}>
          <p className={styles.gradeLabel}>{group.gradeLevelName}</p>
          {group.sections.map((section) => {
            const tone = coverageTone(section);
            const delay = Math.min(index++, 10) * 18;
            return (
              <button
                key={section.sectionId}
                type="button"
                className={styles.course}
                aria-current={section.sectionId === selectedId ? "true" : undefined}
                style={{ animationDelay: `${delay}ms` }}
                onClick={() => onSelect(section.sectionId)}
              >
                <span className={styles.courseLine}>
                  <span>
                    {section.gradeLevelName} {section.sectionCode}
                  </span>
                  <span className={styles.courseCount} data-tone={tone}>
                    {tone === "complete" && <Check size={13} aria-hidden="true" />}
                    {coverageLabel(section)}
                  </span>
                </span>
                <span className={styles.track} aria-hidden="true">
                  <span
                    className={styles.fill}
                    data-tone={tone}
                    style={{ width: `${coveragePercent(section)}%` }}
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

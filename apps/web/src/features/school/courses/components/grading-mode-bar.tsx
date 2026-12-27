import type { CourseGradingMode } from "../hooks/use-course-grading";
import styles from "./courses.module.css";

const MODES: readonly { value: CourseGradingMode; label: string }[] = [
  { value: "periods", label: "Períodos (P1–P4)" },
  { value: "recovery", label: "Recuperación" },
];

export function GradingModeBar({
  mode,
  onChange,
}: {
  mode: CourseGradingMode;
  onChange: (mode: CourseGradingMode) => void;
}) {
  return (
    <div className={styles.gradingModeBar} role="tablist" aria-label="Modo de calificación">
      {MODES.map((option) => (
        <button
          key={option.value}
          type="button"
          role="tab"
          aria-selected={mode === option.value}
          className={styles.gradingModeBtn}
          data-active={mode === option.value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

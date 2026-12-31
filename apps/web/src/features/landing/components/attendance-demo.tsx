"use client";

import type { CSSProperties } from "react";
import { ATTENDANCE_OPTIONS, useAttendanceDemo } from "../hooks/use-attendance-demo";
import styles from "./year-stages.module.css";

export function AttendanceDemo() {
  const { rows, mark } = useAttendanceDemo();
  return (
    <ul className={styles.attendance}>
      {rows.map((row, student) => (
        <li key={row.name}>
          <span>{row.name}</span>
          <div
            role="group"
            aria-label={`Asistencia de ${row.name}`}
            data-option={row.option}
            style={{ "--option": row.option } as CSSProperties}
          >
            {ATTENDANCE_OPTIONS.map((label, option) => (
              <button
                key={label}
                type="button"
                aria-pressed={row.option === option}
                onClick={() => mark(student, option)}
              >
                {label}
              </button>
            ))}
          </div>
        </li>
      ))}
    </ul>
  );
}

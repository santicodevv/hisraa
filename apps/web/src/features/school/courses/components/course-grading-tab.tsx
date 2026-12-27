"use client";
import { EmptyState } from "@/components/shared/empty-state";
import { GradingPanel } from "../../grading/components/grading-panel";
import type { CourseGradingState } from "../hooks/use-course-grading";
import type { CourseDetailDto } from "../schemas/course-schemas";
import { CourseRecoveryPanel } from "./course-recovery-panel";
import { GradingModeBar } from "./grading-mode-bar";
import styles from "./courses.module.css";

export interface CourseGradingTabProps {
  detail: CourseDetailDto;
  /** Materia, período y modo elegidos desde el encabezado del curso. */
  state: CourseGradingState;
  csrfToken: string;
  onDirtyChange: (dirty: boolean) => void;
}

export function CourseGradingTab({
  detail,
  state: s,
  csrfToken,
  onDirtyChange,
}: CourseGradingTabProps) {
  if (!s.selectedSubject)
    return (
      <div className={styles.emptySurface}>
        <EmptyState
          variant="school"
          className="animate-fade-in-up"
          title="Sin materias para calificar"
          description="Solo los docentes de este curso registran calificaciones de sus materias."
        />
      </div>
    );
  const modeBar = !s.recoveryOnly && <GradingModeBar mode={s.mode} onChange={s.changeMode} />;
  return (
    <div className="space-y-4">
      {s.mode === "recovery" ? (
        <>
          {modeBar}
          <CourseRecoveryPanel
            key={s.selectedSubject.subjectId}
            sectionId={detail.course.sectionId}
            subjectId={s.selectedSubject.subjectId}
            subjectName={s.selectedSubject.subjectName}
            csrfToken={csrfToken}
          />
        </>
      ) : (
        s.data && (
          <GradingPanel
            key={s.subjectId}
            data={s.data}
            leading={modeBar}
            onDirtyChange={onDirtyChange}
          />
        )
      )}
    </div>
  );
}

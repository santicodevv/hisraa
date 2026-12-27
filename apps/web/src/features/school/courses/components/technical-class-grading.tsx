"use client";
import { EmptyState } from "@/components/shared/empty-state";
import { GradingPanel } from "../../grading/components/grading-panel";
import { useTechnicalGrading } from "../hooks/use-technical-grading";
import type { CourseGradingAccess } from "../schemas/course-schemas";
import type { TechnicalClassDetailDto } from "../schemas/technical-class";
import { CourseRecoveryPanel } from "./course-recovery-panel";
import { GradingModeBar } from "./grading-mode-bar";
import styles from "./courses.module.css";

export function TechnicalClassGrading({
  detail,
  grading,
  csrfToken,
  confirmDiscard,
  onDirtyChange,
}: {
  detail: TechnicalClassDetailDto;
  grading: CourseGradingAccess;
  csrfToken: string;
  confirmDiscard: () => boolean;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const s = useTechnicalGrading(detail, confirmDiscard);
  const item = detail.class;
  const modeBar = <GradingModeBar mode={s.mode} onChange={s.changeMode} />;
  if (s.mode === "periods")
    return (
      <GradingPanel
        data={{
          assignmentId: item.teacherAssignmentId,
          workspace: grading.initial?.workspace ?? null,
          initialProblem: grading.initial?.problem ?? null,
          canRead: grading.canRead,
          csrfToken,
        }}
        leading={modeBar}
        onDirtyChange={onDirtyChange}
      />
    );
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        {modeBar}
        {detail.sections.length > 1 && (
          <div className={styles.gradingModeBar} role="group" aria-label="Sección">
            {detail.sections.map((section) => (
              <button
                key={section.sectionId}
                type="button"
                className={styles.gradingModeBtn}
                aria-pressed={section.sectionId === s.sectionId}
                data-active={section.sectionId === s.sectionId}
                onClick={() => s.changeSection(section.sectionId)}
              >
                Sección {section.sectionCode}
              </button>
            ))}
          </div>
        )}
      </div>
      {s.sectionId ? (
        <CourseRecoveryPanel
          key={s.sectionId}
          sectionId={s.sectionId}
          subjectId={item.subjectId}
          subjectName={item.subjectName}
          csrfToken={csrfToken}
        />
      ) : (
        <div className={styles.emptySurface}>
          <EmptyState
            variant="school"
            className="animate-fade-in-up"
            title="Sin recuperaciones"
            description="Aparecerán aquí cuando esta clase tenga estudiantes y cierre el año escolar."
          />
        </div>
      )}
    </div>
  );
}

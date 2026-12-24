import { ListChecks } from "lucide-react";
import {
  coverageSentence,
  sectionTitle,
  shiftLabel,
  type TeacherLoadSectionDto,
} from "../schemas/teacher-load";
import type { TeacherLoadBoardState } from "../hooks/use-teacher-load-board";
import type { AcademicState } from "../hooks/use-academic-workspace";
import { TeacherLoadSlot } from "./teacher-load-slot";
import styles from "./teacher-load.module.css";

export function TeacherLoadCoursePanel({
  section,
  board,
  state,
  teachers,
  canManage,
}: {
  section: TeacherLoadSectionDto;
  board: TeacherLoadBoardState;
  state: AcademicState;
  teachers: ReadonlyArray<{ value: string; label: string }>;
  canManage: boolean;
}) {
  const offPlan = section.slots.some((slot) => !slot.inPlan);
  const students = `${section.studentsCount} ${section.studentsCount === 1 ? "estudiante" : "estudiantes"}`;
  return (
    <section
      className={styles.panel}
      aria-label={`Materias de ${sectionTitle(section)}`}
      aria-busy={board.loadStatus === "loading"}
    >
      <header className={styles.panelHead}>
        <div>
          <h2 className={styles.panelTitle}>
            {sectionTitle(section)} · {shiftLabel(section.shift)}
          </h2>
          <p className={styles.panelMeta}>
            {section.tutorDisplayName ? `Tutor: ${section.tutorDisplayName}` : "Sin tutor"} ·{" "}
            {students}
          </p>
        </div>
        <div className={styles.panelSide}>
          <span className={styles.coverage}>{coverageSentence(section)}</span>
          {canManage && board.editable && (
            <button
              type="button"
              className={styles.iconAction}
              onClick={() => board.openPlan(section)}
            >
              <ListChecks size={15} aria-hidden="true" />
              Plan de {section.gradeLevelName}
            </button>
          )}
        </div>
      </header>

      <div className={styles.panelBody} key={section.sectionId}>
        {section.slots.length === 0 ? (
          <div className={styles.panelEmpty}>
            <strong>Este grado todavía no tiene plan de materias</strong>
            <span>
              Elige qué materias lleva {section.gradeLevelName}; servirá para todos sus cursos y
              para los próximos años.
            </span>
            {canManage && board.editable && (
              <button
                type="button"
                className={styles.assign}
                onClick={() => board.openPlan(section)}
              >
                <ListChecks size={14} aria-hidden="true" />
                Definir plan del grado
              </button>
            )}
          </div>
        ) : (
          <ul className={styles.slots}>
            {section.slots.map((slot, index) => (
              <TeacherLoadSlot
                key={slot.subjectId}
                target={{ id: section.sectionId, title: sectionTitle(section) }}
                slot={slot}
                index={index}
                board={board}
                state={state}
                teachers={teachers}
                canManage={canManage}
                onAssign={(teacherId) => void board.assignTeacher(section, slot, teacherId)}
              />
            ))}
          </ul>
        )}
        {offPlan && (
          <p className={styles.offPlanNote}>
            Las materias «Fuera del plan» tienen docente en este curso pero no están en el plan del
            grado. Agrégalas al plan o retíralas.
          </p>
        )}
      </div>
    </section>
  );
}

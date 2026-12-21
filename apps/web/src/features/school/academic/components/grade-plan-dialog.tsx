import { Search } from "lucide-react";
import { useState } from "react";
import { ActionDialog } from "@/components/shared/action-dialog";
import { useTechnicalHidden } from "../../modules/technical-module-context";
import {
  GRADE_PLAN_MAX_SUBJECTS,
  normalizePlanSearch,
  planSelectableSubjects,
  removedWithTeacher,
} from "../schemas/teacher-load";
import type { TeacherLoadBoardState } from "../hooks/use-teacher-load-board";
import type { SubjectDto } from "@/lib/api/types";
import academic from "./academic.module.css";
import styles from "./teacher-load.module.css";

export function GradePlanDialog({
  board,
  subjects,
}: {
  board: TeacherLoadBoardState;
  subjects: readonly SubjectDto[];
}) {
  const [query, setQuery] = useState("");
  const technicalHidden = useTechnicalHidden();
  const plan = board.plan;
  if (!plan) return null;
  const term = normalizePlanSearch(query);
  const visible = planSelectableSubjects(subjects, technicalHidden, plan.draft).filter(
    (subject) =>
      !term ||
      normalizePlanSearch(subject.name).includes(term) ||
      normalizePlanSearch(subject.code).includes(term),
  );
  const losing = removedWithTeacher(plan.section, plan.draft);
  const tooMany = plan.draft.length > GRADE_PLAN_MAX_SUBJECTS;
  return (
    <ActionDialog
      open
      title={`Plan de materias de ${plan.section.gradeLevelName}`}
      busy={board.planBusy}
      onClose={board.closePlan}
    >
      <p className={styles.planIntro}>
        Marca las materias que lleva este grado. Se aplica a todos sus cursos y se mantiene de un
        año al siguiente.
      </p>
      {!technicalHidden && (
        <p className={styles.planIntro}>
          Las materias técnicas se planifican en Académico → Técnicas.
        </p>
      )}
      <label className={styles.search}>
        <Search size={15} aria-hidden="true" />
        <input
          type="search"
          className={styles.searchInput}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Buscar materia…"
          aria-label="Buscar materia"
        />
      </label>
      <ul className={styles.planList} aria-label="Materias del colegio">
        {visible.map((subject) => (
          <li key={subject.id}>
            <label className={styles.planItem}>
              <input
                type="checkbox"
                checked={plan.draft.includes(subject.id)}
                disabled={board.planBusy}
                onChange={() => board.togglePlanSubject(subject.id)}
              />
              <span>{subject.name}</span>
              <span className={styles.planCode}>{subject.code}</span>
            </label>
          </li>
        ))}
        {visible.length === 0 && <li className={styles.missing}>Ninguna materia coincide.</li>}
      </ul>
      {losing.length > 0 && (
        <p className={styles.planWarning} role="status">
          {losing.map((slot) => slot.subjectName).join(", ")}{" "}
          {losing.length === 1 ? "tiene" : "tienen"} docente en {plan.section.gradeLevelName}{" "}
          {plan.section.sectionCode}. Al quitarla{losing.length === 1 ? "" : "s"} del plan el
          docente sigue asignado y aparecerá como «Fuera del plan».
        </p>
      )}
      <div className={styles.planFooter}>
        <span className={styles.planCount} aria-live="polite">
          {plan.draft.length} {plan.draft.length === 1 ? "materia" : "materias"}
        </span>
        <div className={styles.planButtons}>
          <button
            type="button"
            className={academic.secondaryAction}
            disabled={board.planBusy}
            onClick={board.closePlan}
          >
            Cancelar
          </button>
          <button
            type="button"
            className={academic.primaryAction}
            disabled={board.planBusy || !board.planDirty || tooMany}
            onClick={() => void board.savePlan()}
          >
            {board.planBusy ? "Guardando…" : "Guardar plan"}
          </button>
        </div>
      </div>
    </ActionDialog>
  );
}

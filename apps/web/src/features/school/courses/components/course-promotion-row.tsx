import { Check, CircleCheck, CircleX, Lock, Plus, Star, Zap } from "lucide-react";
import type { ReactNode } from "react";
import { ProblemAlert } from "@/components/api/problem-alert";
import { RECOVERY_STATUS_META } from "../../reinscriptions/schemas/reinscription-schemas";
import {
  PROMOTION_NOTE_MAX_LENGTH,
  PROMOTION_RESULT_VARIANT,
  awaitingGradesMessage,
  blockedTitle,
  effectiveResult,
  formatDecidedDate,
  isAwaitingGrades,
  isPromotionOption,
  promotionReasonText,
  promotionSuggestionLabel,
  type PromotionOption,
  type PromotionRowDto,
} from "../schemas/course-promotion-schemas";
import type { CoursePromotionState } from "../hooks/use-course-promotion";
import { CoursePromotionSelector } from "./course-promotion-selector";
import styles from "./courses.module.css";

const RESULT_ICONS: Record<PromotionOption, ReactNode> = {
  Promoted: <CircleCheck size={13} aria-hidden="true" />,
  PromotedWithPending: <Lock size={13} aria-hidden="true" />,
  SpecialEvaluation: <Star size={13} aria-hidden="true" />,
  Repeats: <CircleX size={13} aria-hidden="true" />,
};

export function CoursePromotionRow({
  row,
  index,
  state: s,
}: {
  row: PromotionRowDto;
  index: number;
  state: CoursePromotionState;
}) {
  const id = row.enrollmentId;
  const blocked = isAwaitingGrades(row);
  const resolved = s.resolve(row);
  const editable = s.canDecide && !blocked;
  const busy = s.busyId === id;
  const current = effectiveResult(row);
  const reason = blocked ? awaitingGradesMessage(row) : promotionReasonText(row);
  const problem = s.rowProblems[id];
  const noteOpen = !!s.openNotes[id] && editable;
  const noteId = `promotion-note-${id}`;
  const decided = row.decision;
  const hasSuggestion = !decided && isPromotionOption(row.suggestedResult) && editable;
  const statusTone = blocked ? "neutral" : PROMOTION_RESULT_VARIANT[current];
  return (
    <li
      className={styles.pRow}
      data-blocked={blocked}
      data-busy={busy}
      style={{ animationDelay: `${Math.min(index, 10) * 20}ms` }}
      aria-busy={busy}
    >
      <div className={styles.pMain}>
        <div className={styles.pName}>
          <strong>{row.fullName}</strong>
          <span>· {row.studentCode}</span>
        </div>
        <div className={styles.pStatus}>
          {blocked ? (
            <span className={styles.pBlockedLine}>
              <Lock size={13} aria-hidden="true" />
              <strong>{blockedTitle(row)}</strong>
              {reason && <> · {reason}</>}
            </span>
          ) : (
            <>
              <span className={styles.pStatusPill} data-tone={statusTone}>
                {isPromotionOption(current) && RESULT_ICONS[current]}
                {promotionSuggestionLabel(current)}
              </span>
              {reason && <span className={styles.pReason}>· {reason}</span>}
            </>
          )}
        </div>
        {row.failedSubjects.length > 0 && (
          <ul className={styles.pSubjects} aria-label={`Materias reprobadas de ${row.fullName}`}>
            {row.failedSubjects.map((subject) => (
              <li
                key={subject.subjectId}
                className={styles.pSubject}
                data-tone={current === "PromotedWithPending" ? "warning" : "neutral"}
              >
                <span>{subject.name}</span>
                {subject.isTechnical && <span className={styles.pTechTag}>Técnica</span>}
                {subject.recoveryStatus && (
                  <span className="sr-only">
                    {RECOVERY_STATUS_META[subject.recoveryStatus].label}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
        {decided?.note && (
          <p className={styles.pSavedNote}>
            <Check size={13} aria-hidden="true" />
            <span>Guardado: {decided.note}</span>
          </p>
        )}
      </div>

      <div className={styles.pSide}>
        <CoursePromotionSelector
          name={`promotion-result-${id}`}
          label={`Resultado de ${row.fullName}`}
          options={s.options}
          value={blocked ? null : resolved.result}
          disabled={!editable || s.locked}
          onChange={(value) => s.choose(row, value)}
        />
        {!blocked && (
          <div className={styles.pActions}>
            {hasSuggestion && (
              <>
                <button
                  type="button"
                  className={styles.pAcceptOne}
                  disabled={s.locked}
                  onClick={() => s.acceptSuggestion(row)}
                >
                  <Zap size={13} aria-hidden="true" />
                  Aceptar sugerencia <span className={styles.pLongLabel}>(1 clic)</span>
                </button>
                <span className={styles.pMeta}>Sugerencia del sistema</span>
              </>
            )}
            {decided && (
              <span className={styles.pMeta} data-saved={s.savedId === id}>
                <Check size={13} aria-hidden="true" className={styles.pCheck} />
                Decidido por {decided.decidedByName} · {formatDecidedDate(decided.decidedAt)}
              </span>
            )}
            {editable && (
              <button
                type="button"
                className={styles.pNoteToggle}
                aria-expanded={noteOpen}
                aria-controls={noteId}
                disabled={s.locked}
                onClick={() => s.toggleNote(id)}
              >
                {decided?.note ? (
                  "Editar nota"
                ) : (
                  <>
                    <Plus size={12} aria-hidden="true" /> Agregar nota
                  </>
                )}
              </button>
            )}
            {editable && decided && (
              <button
                type="button"
                className={styles.pLink}
                disabled={s.locked}
                onClick={() => void s.revert(row)}
              >
                Volver a la sugerencia
              </button>
            )}
          </div>
        )}
        <div id={noteId} className={styles.pNote} data-open={noteOpen}>
          <div inert={!noteOpen}>
            <div className={styles.pNoteBox}>
              <label htmlFor={`${noteId}-input`} className={styles.pNoteLabel}>
                Nota:
              </label>
              <input
                id={`${noteId}-input`}
                type="text"
                className={styles.pNoteInput}
                placeholder="Nota opcional para la reinscripción"
                maxLength={PROMOTION_NOTE_MAX_LENGTH}
                value={resolved.note}
                disabled={s.locked}
                onChange={(event) => s.changeNote(id, event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") s.saveNote(row);
                }}
              />
              <button
                type="button"
                className={styles.pNoteSave}
                disabled={s.locked || !resolved.result}
                onClick={() => s.saveNote(row)}
              >
                <Check size={14} aria-hidden="true" />
                {busy ? "Guardando…" : "Guardar"}
              </button>
            </div>
          </div>
        </div>
      </div>

      {problem && (
        <div className={styles.pProblem}>
          <ProblemAlert problem={problem} />
        </div>
      )}
    </li>
  );
}

import { Check, CircleCheck, CircleX, Lock, Plus, Star, Zap } from "lucide-react";
import type { ReactNode } from "react";
import { ProblemAlert } from "@/components/api/problem-alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  Promoted: <CircleCheck size={14} aria-hidden="true" />,
  PromotedWithPending: <Lock size={14} aria-hidden="true" />,
  SpecialEvaluation: <Star size={14} aria-hidden="true" />,
  Repeats: <CircleX size={14} aria-hidden="true" />,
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
            <Badge variant="secondary">
              <Lock size={12} aria-hidden="true" /> {blockedTitle(row)}
            </Badge>
          ) : (
            <Badge variant={PROMOTION_RESULT_VARIANT[current]}>
              {isPromotionOption(current) && RESULT_ICONS[current]}
              {promotionSuggestionLabel(current)}
            </Badge>
          )}
          {reason && <span className={styles.pReason}>{reason}</span>}
        </div>
        {row.failedSubjects.length > 0 && (
          <ul className={styles.pSubjects} aria-label={`Materias reprobadas de ${row.fullName}`}>
            {row.failedSubjects.map((subject) => (
              <li key={subject.subjectId} className={styles.pSubject}>
                <span>{subject.name}</span>
                {subject.isTechnical && <Badge variant="secondary">Técnica</Badge>}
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
            <Check size={14} aria-hidden="true" /> Guardado: {decided.note}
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
        <div className={styles.pActions}>
          {hasSuggestion && (
            <>
              <Button
                size="sm"
                variant="outline"
                disabled={s.locked}
                onClick={() => s.acceptSuggestion(row)}
              >
                <Zap size={14} aria-hidden="true" />
                Aceptar sugerencia <span className={styles.pLongLabel}>(1 clic)</span>
              </Button>
              <span className={styles.pMeta}>Sugerencia del sistema</span>
            </>
          )}
          {decided && (
            <span className={styles.pMeta} data-saved={s.savedId === id}>
              <Check size={14} aria-hidden="true" className={styles.pCheck} />
              Decidido por {decided.decidedByName} · {formatDecidedDate(decided.decidedAt)}
            </span>
          )}
          {editable && (
            <button
              type="button"
              className={styles.pLink}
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
      </div>
      <div id={noteId} className={styles.pNote} data-open={noteOpen}>
        <div inert={!noteOpen}>
          <div className={styles.pNoteForm}>
            <label htmlFor={`${noteId}-input`}>Nota:</label>
            <Input
              id={`${noteId}-input`}
              placeholder="Nota opcional para la reinscripción"
              maxLength={PROMOTION_NOTE_MAX_LENGTH}
              value={resolved.note}
              disabled={s.locked}
              onChange={(event) => s.changeNote(id, event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") s.saveNote(row);
              }}
            />
            <Button
              size="sm"
              disabled={s.locked || !resolved.result}
              onClick={() => s.saveNote(row)}
            >
              {busy ? "Guardando…" : "Guardar"}
            </Button>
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

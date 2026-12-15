import { ProblemAlert } from "@/components/api/problem-alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { RECOVERY_STATUS_META } from "../../reinscriptions/schemas/reinscription-schemas";
import {
  PROMOTION_NOTE_MAX_LENGTH,
  PROMOTION_RESULT_VARIANT,
  awaitingGradesMessage,
  buildPromotionRequest,
  describeSuggestionReason,
  isAwaitingGrades,
  promotionSuggestionLabel,
  type PromotionRowDto,
} from "../schemas/course-promotion-schemas";
import type { CoursePromotionState } from "../hooks/use-course-promotion";
import styles from "./courses.module.css";

export function CoursePromotionRow({
  row,
  index,
  state: s,
}: {
  row: PromotionRowDto;
  index: number;
  state: CoursePromotionState;
}) {
  const resolved = s.resolve(row);
  const awaiting = isAwaitingGrades(row);
  const editable = s.canDecide && !awaiting;
  const busy = s.busyId === row.enrollmentId;
  const locked = !!s.busyId;
  const reason = describeSuggestionReason(row);
  const problem = s.rowProblems[row.enrollmentId];
  const noteId = `promotion-note-${row.enrollmentId}`;
  const canSave = editable && resolved.dirty && buildPromotionRequest(resolved).ok;
  return (
    <li
      className={styles.promoCard}
      style={{ animationDelay: `${Math.min(index, 10) * 20}ms` }}
      aria-busy={busy}
    >
      <div className={styles.promoHead}>
        <div className={styles.rowMain}>
          <span className={styles.rowName}>{row.fullName}</span>
          <span className={styles.meta}>{row.studentCode}</span>
        </div>
        <Badge variant={PROMOTION_RESULT_VARIANT[row.suggestedResult]}>
          Sugerencia: {promotionSuggestionLabel(row.suggestedResult)}
        </Badge>
        {row.decision && <Badge variant="default">Decidido por el encargado</Badge>}
      </div>
      {reason && <p className={styles.promoReason}>{reason}</p>}
      {row.failedSubjects.length > 0 && (
        <ul className={styles.promoSubjects} aria-label={`Materias reprobadas de ${row.fullName}`}>
          {row.failedSubjects.map((subject) => (
            <li key={subject.subjectId} className={styles.promoSubject}>
              <span>{subject.name}</span>
              {subject.finalScore !== null && <span>{subject.finalScore.toFixed(1)}</span>}
              {subject.isTechnical && <Badge variant="secondary">Técnica</Badge>}
              {subject.recoveryStatus && (
                <Badge variant={RECOVERY_STATUS_META[subject.recoveryStatus].variant}>
                  {RECOVERY_STATUS_META[subject.recoveryStatus].label}
                </Badge>
              )}
            </li>
          ))}
        </ul>
      )}
      {awaiting && <p className={styles.promoAwait}>{awaitingGradesMessage(row)}</p>}
      {problem && <ProblemAlert problem={problem} />}
      {!awaiting && (
        <>
          <SegmentedControl
            name={`promotion-result-${row.enrollmentId}`}
            label={`Resultado de ${row.fullName}`}
            className={styles.promoChoices}
            value={resolved.result ?? ""}
            disabled={!editable || locked}
            onValueChange={(value) =>
              s.selectResult(row.enrollmentId, value as NonNullable<typeof resolved.result>)
            }
            options={s.options}
          />
          <div>
            <label className="sr-only" htmlFor={noteId}>
              Nota para {row.fullName}
            </label>
            <textarea
              id={noteId}
              className={styles.promoNote}
              placeholder="Nota opcional para la reinscripción"
              maxLength={PROMOTION_NOTE_MAX_LENGTH}
              value={resolved.note}
              disabled={!editable || locked}
              onChange={(event) => s.changeNote(row.enrollmentId, event.target.value)}
            />
          </div>
        </>
      )}
      {editable && (
        <div className={styles.promoActions}>
          <Button size="sm" disabled={!canSave || locked} onClick={() => s.save(row)}>
            {busy ? "Guardando…" : "Guardar"}
          </Button>
          {row.decision && (
            <Button size="sm" variant="outline" disabled={locked} onClick={() => s.revert(row)}>
              Volver a la sugerencia
            </Button>
          )}
          {row.decision && (
            <span className={styles.promoMeta}>
              {row.decision.decidedByName} ·{" "}
              {new Date(row.decision.decidedAt).toLocaleDateString("es-DO")}
            </span>
          )}
        </div>
      )}
    </li>
  );
}

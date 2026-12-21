import { Check, CircleCheck, CircleX, Lock, Star } from "lucide-react";
import type { ReactNode } from "react";
import { ProblemAlert } from "@/components/api/problem-alert";
import { useTechnicalHidden } from "../../modules/technical-module-context";
import { RECOVERY_STATUS_META } from "../../reinscriptions/schemas/reinscription-schemas";
import {
  PROMOTION_RESULT_VARIANT,
  awaitingGradesMessage,
  blockedTitle,
  decidedResult,
  formatDecidedDate,
  isAwaitingGrades,
  promotionReasonText,
  promotionResultLabel,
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
  const technicalHidden = useTechnicalHidden();
  const id = row.enrollmentId;
  const blocked = isAwaitingGrades(row);
  const resolved = s.resolve(row);
  const automatic = row.autoRepeats === true;
  const editable = s.canDecide && !blocked && !automatic;
  const busy = s.busyId === id;
  const current = decidedResult(row);
  const reason = blocked ? awaitingGradesMessage(row) : promotionReasonText(row);
  const problem = s.rowProblems[id];
  const decided = row.decision;
  const statusTone = blocked || !current ? "neutral" : PROMOTION_RESULT_VARIANT[current];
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
                {current && RESULT_ICONS[current]}
                {current ? promotionResultLabel(current) : "Por decidir"}
                {automatic && " · automático"}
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
                {subject.isTechnical && !technicalHidden && (
                  <span className={styles.pTechTag}>Técnica</span>
                )}
                {subject.recoveryStatus && (
                  <span className="sr-only">
                    {RECOVERY_STATUS_META[subject.recoveryStatus].label}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className={styles.pSide}>
        <CoursePromotionSelector
          name={`promotion-result-${id}`}
          label={`Resultado de ${row.fullName}`}
          options={s.options}
          value={blocked ? null : automatic ? "Repeats" : resolved.result}
          disabled={!editable || s.locked}
          onChange={(value) => s.choose(row, value)}
        />
        {automatic && (
          <span className={styles.pMeta}>
            Repite porque reprobó el examen y no tiene otra oportunidad.
          </span>
        )}
        {!blocked && !automatic && decided && (
          <div className={styles.pActions}>
            <span className={styles.pMeta} data-saved={s.savedId === id}>
              <Check size={13} aria-hidden="true" className={styles.pCheck} />
              Decidido por {decided.decidedByName} · {formatDecidedDate(decided.decidedAt)}
            </span>
            {editable && (
              <button
                type="button"
                className={styles.pLink}
                disabled={s.locked}
                onClick={() => void s.revert(row)}
              >
                Quitar decisión
              </button>
            )}
          </div>
        )}
      </div>

      {problem && (
        <div className={styles.pProblem}>
          <ProblemAlert problem={problem} />
        </div>
      )}
    </li>
  );
}

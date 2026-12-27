"use client";
import { Search } from "lucide-react";
import { ProblemAlert } from "@/components/api/problem-alert";
import { ActionDialog } from "@/components/shared/action-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { CoursePromotionPagination } from "../../courses/components/course-promotion-pagination";
import type { FinalApprovalState } from "../hooks/use-final-approval";
import { formatScore, studentsLabel } from "../schemas/report-card-schemas";
import styles from "./report-cards.module.css";

/** El tutor ve quién reprobó y aprueba la sección completa en un solo paso. */
export function FinalApprovalDialog({ state: s }: { state: FinalApprovalState }) {
  const w = s.workspace;
  return (
    <ActionDialog
      open={s.open}
      title={s.rectification ? "Aprobar la final corregida" : "Aprobar boletín final"}
      busy={s.busy === "saving"}
      onClose={s.close}
    >
      <div className={styles.approval} aria-busy={!!s.busy}>
        {s.problem && <ProblemAlert problem={s.problem} />}
        {s.busy === "loading" && !w ? (
          <div className="space-y-2" role="status" aria-label="Cargando las finales">
            <Skeleton className="h-9" />
            <Skeleton className="h-9" />
            <Skeleton className="h-9" />
          </div>
        ) : w && !w.canReview ? (
          <p className={styles.approvalText}>
            {w.blockedReason ?? "Todavía falta que publiquen los cuatro períodos."}
          </p>
        ) : w ? (
          <>
            <p className={styles.approvalText}>
              Vas a aprobar la final de {studentsLabel(w.students.length)}.{" "}
              {s.failedCount === 0
                ? "Todos aprobaron todas sus materias."
                : s.failedCount === 1
                  ? "1 reprobó alguna materia."
                  : `${s.failedCount} reprobaron alguna materia.`}
            </p>
            <div className={styles.search}>
              <Search size={15} aria-hidden="true" />
              <input
                type="search"
                aria-label="Buscar estudiante para aprobar"
                placeholder="Buscar estudiante…"
                value={s.query}
                onChange={(event) => s.setQuery(event.target.value)}
              />
            </div>
            <ul className={styles.approvalList} key={s.list.page}>
              {s.list.items.map((row) => (
                <li key={row.enrollmentId}>
                  <strong>{row.studentFullName}</strong>
                  {row.failed.length === 0 ? (
                    <span className={styles.badgeReady}>Aprobó todo</span>
                  ) : (
                    <span className={styles.approvalFailed}>
                      {row.failed
                        .map((item) => `${item.subjectName} ${formatScore(item.finalScore)}`)
                        .join(" · ")}
                    </span>
                  )}
                </li>
              ))}
              {s.list.total === 0 && <li>Ningún estudiante coincide.</li>}
            </ul>
            <CoursePromotionPagination page={s.list} onPage={s.setPage} />
            {s.rectification && (
              <label className={styles.approvalReason}>
                <span>¿Qué cambió desde la versión anterior?</span>
                <input
                  value={s.reason}
                  maxLength={400}
                  disabled={!!s.busy}
                  aria-invalid={!!s.reasonError}
                  onChange={(event) => s.setReason(event.target.value)}
                />
                {s.reasonError && <span className={styles.fieldError}>{s.reasonError}</span>}
              </label>
            )}
            {w.blockedReason && !s.canComplete && (
              <p className={styles.approvalText}>{w.blockedReason}</p>
            )}
          </>
        ) : null}
        <div className={styles.approvalActions}>
          <button
            type="button"
            className={styles.secondaryAction}
            disabled={s.busy === "saving"}
            onClick={s.close}
          >
            Cancelar
          </button>
          <button
            type="button"
            className={styles.primaryAction}
            disabled={!!s.busy || !s.canComplete}
            onClick={() => void s.complete()}
          >
            {s.busy === "saving" ? "Aprobando…" : "Aprobar final"}
          </button>
        </div>
      </div>
    </ActionDialog>
  );
}

"use client";
import Link from "next/link";
import { ArrowLeft, BadgeCheck, FileClock, Printer, Search } from "lucide-react";
import { ProblemAlert } from "@/components/api/problem-alert";
import { EmptyState } from "@/components/shared/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { CoursePromotionPagination } from "../../courses/components/course-promotion-pagination";
import { reportCardPdfUrl, sectionPdfUrl } from "../api/report-cards-api";
import { useFinalApproval } from "../hooks/use-final-approval";
import { useFinalVersions } from "../hooks/use-final-versions";
import { useReportCardSection } from "../hooks/use-report-card-section";
import {
  REPORT_CARDS_HREF,
  isStudentAtRisk,
  riskLabel,
  isStudentReady,
  notReadyMessage,
  periodLabel,
  periodStatusLabel,
  periodTone,
  boletinesLabel,
  studentsLabel,
  type ReportCardSectionWorkspaceDto,
} from "../schemas/report-card-schemas";
import { FinalApprovalDialog } from "./final-approval-dialog";
import { PublishedFinalHistory } from "./published-final-history";
import { ReportCardDocument } from "./report-card-document";
import { ReportCardObservation } from "./report-card-observation";
import styles from "./report-cards.module.css";

export function ReportCardSectionWorkspace({
  workspace: w,
  requestedPeriod,
  csrfToken,
}: {
  workspace: ReportCardSectionWorkspaceDto;
  requestedPeriod?: string | null;
  csrfToken: string;
}) {
  const s = useReportCardSection(w, requestedPeriod);
  const approval = useFinalApproval(w.sectionId, csrfToken);
  const versions = useFinalVersions(w.sectionId);
  const isFinal = s.period === "FINAL";
  const canApprove =
    isFinal &&
    w.isTutor &&
    !w.yearClosed &&
    ["AwaitingTutor", "Outdated"].includes(s.status.status);
  return (
    <div className={styles.workspace}>
      <header className={styles.head}>
        <div>
          <Link href={REPORT_CARDS_HREF} className={styles.back}>
            <ArrowLeft size={14} aria-hidden="true" />
            Volver a Boletines
          </Link>
          <h1 className={styles.title}>{w.sectionLabel}</h1>
          <p className={styles.subtitle}>
            Boletines · {w.academicYearName} · {studentsLabel(w.students.length)}
            {w.tutorName && ` · Tutor: ${w.tutorName}`}
          </p>
        </div>
        <div className={styles.headActions}>
          {canApprove && (
            <button type="button" className={styles.primaryAction} onClick={approval.start}>
              <BadgeCheck size={16} aria-hidden="true" />
              Aprobar final
            </button>
          )}
          {s.status.readyStudents > 0 && (
            <a
              href={sectionPdfUrl(w.sectionId, s.period)}
              target="_blank"
              rel="noopener noreferrer"
              className={canApprove ? styles.secondaryAction : styles.primaryAction}
            >
              <Printer size={16} aria-hidden="true" />
              {s.status.readyStudents < w.students.length
                ? `Imprimir ${boletinesLabel(s.status.readyStudents)}`
                : "Imprimir toda la sección"}
            </a>
          )}
        </div>
      </header>

      {w.blockedReason && (
        <p className={styles.notice} role="status">
          {w.blockedReason}
        </p>
      )}

      <nav className={styles.periods} role="tablist" aria-label="Período del boletín">
        {w.periods.map((item) => (
          <button
            key={item.periodCode}
            type="button"
            role="tab"
            aria-selected={item.periodCode === s.period}
            data-active={item.periodCode === s.period}
            className={styles.period}
            onClick={() => s.changePeriod(item.periodCode)}
          >
            <strong>{periodLabel(item.periodCode)}</strong>
            <span data-tone={periodTone(item.status)}>
              {periodStatusLabel(item, w.students.length)}
            </span>
          </button>
        ))}
      </nav>

      {isFinal && s.status.status === "Outdated" && (
        <p className={styles.notice} role="status">
          Hubo cambios después de aprobar la final. Se muestra la versión anterior hasta que el
          tutor la apruebe de nuevo.
        </p>
      )}

      {w.students.length === 0 ? (
        <div className={styles.empty}>
          <EmptyState
            variant="school"
            title="Esta sección no tiene estudiantes"
            description="Los boletines aparecerán cuando haya estudiantes matriculados."
          />
        </div>
      ) : (
        <div className={styles.columns}>
          <section className={styles.students} aria-label="Estudiantes de la sección">
            <div className={styles.search}>
              <Search size={15} aria-hidden="true" />
              <input
                type="search"
                aria-label="Buscar estudiante"
                placeholder="Buscar estudiante…"
                value={s.query}
                onChange={(event) => s.setQuery(event.target.value)}
              />
            </div>
            {s.list.total === 0 ? (
              <p className={styles.noMatch}>Ningún estudiante coincide.</p>
            ) : (
              <ul key={s.list.page}>
                {s.list.items.map((item, index) => {
                  const ready = isStudentReady(item, s.period);
                  return (
                    <li
                      key={item.enrollmentId}
                      style={{ animationDelay: `${Math.min(index, 10) * 18}ms` }}
                    >
                      <button
                        type="button"
                        aria-current={item.enrollmentId === s.student?.enrollmentId || undefined}
                        onClick={() => s.selectStudent(item.enrollmentId)}
                      >
                        <span className={styles.studentText}>
                          <strong>{item.studentFullName}</strong>
                          <span>
                            {[item.studentCode, item.technicalTrackName]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        </span>
                        {isStudentAtRisk(item, s.period) ? (
                          <span className={styles.badgeRisk}>{riskLabel(s.period)}</span>
                        ) : ready ? (
                          <span className={styles.badgeReady}>Listo</span>
                        ) : (
                          <span className={styles.badgePending}>Falta</span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            <div className={styles.studentsPager}>
              <CoursePromotionPagination page={s.list} onPage={s.setPage} />
            </div>
          </section>

          <section className={styles.preview} aria-label="Vista previa" aria-busy={s.loading}>
            {!s.ready ? (
              <div key={`${s.period}-pending`} className={cn(styles.empty, "animate-fade-in-up")}>
                <EmptyState
                  variant="school"
                  title={
                    isFinal
                      ? "El boletín final todavía no está listo"
                      : `El boletín de ${s.period} todavía no está listo`
                  }
                  description={notReadyMessage(s.status, w.isTutor)}
                />
              </div>
            ) : s.problem ? (
              <div className="animate-fade-in-up space-y-3">
                <ProblemAlert problem={s.problem} />
                <button type="button" className={styles.secondaryAction} onClick={s.retry}>
                  Reintentar
                </button>
              </div>
            ) : !s.document ? (
              <div className={styles.docLoading} role="status" aria-label="Cargando boletín">
                <Skeleton className="h-14" />
                <Skeleton className="h-10" />
                <Skeleton className="h-64" />
              </div>
            ) : (
              <div
                key={`${s.document.enrollmentId}:${s.document.periodCode}`}
                className="animate-fade-in-up"
              >
                <div className={styles.previewBar}>
                  <span>Así se imprime</span>
                  <a
                    href={reportCardPdfUrl(s.document.enrollmentId, s.document.periodCode)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.secondaryAction}
                  >
                    <Printer size={15} aria-hidden="true" />
                    Imprimir boletín
                  </a>
                </div>
                <ReportCardDocument document={s.document} />
                {s.document.canWriteObservation && (
                  <ReportCardObservation
                    document={s.document}
                    csrfToken={csrfToken}
                    onDirtyChange={s.setUnsaved}
                    onSaved={s.observationSaved}
                  />
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {isFinal && w.isTutor && s.status.readyStudents > 0 && (
        <div className={styles.versions}>
          <button
            type="button"
            className={styles.secondaryAction}
            aria-expanded={versions.open}
            onClick={() => void versions.toggle()}
          >
            <FileClock size={15} aria-hidden="true" />
            {versions.open ? "Ocultar versiones" : "Ver versiones emitidas"}
          </button>
          {versions.open && (
            <div className="animate-fade-in-up">
              {versions.problem && <ProblemAlert problem={versions.problem} />}
              {!versions.snapshots && !versions.problem && <Skeleton className="h-32" />}
              {versions.snapshots && (
                <PublishedFinalHistory snapshots={versions.snapshots} canReviewCurrent />
              )}
            </div>
          )}
        </div>
      )}
      {w.isTutor && <FinalApprovalDialog state={approval} />}
    </div>
  );
}

import { Info, Search } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { StudentIcon } from "../../students/components/student-icon";
import {
  PENDING_EXAM_FILTER_OPTIONS,
  PENDING_EXAM_STATUS_META,
  buildPendingExamRequest,
  describePendingExamHelp,
  pendingExamDraftKey,
  resolvePendingExamInput,
  summarizePendingExams,
  type CarriedSubjectDto,
  type PendingExamFilter,
  type ReinscriptionRowDto,
} from "../schemas/reinscription-schemas";
import type { ReinscriptionsWorkspaceState } from "../hooks/use-reinscriptions-workspace";
import { ReinscriptionPager } from "./reinscription-pager";
import styles from "./reinscriptions.module.css";

const STATUS_TONE = { success: "success", warning: "warning", destructive: "error" } as const;

function CarriedSubjectItem({
  state: s,
  subject,
}: {
  state: ReinscriptionsWorkspaceState;
  subject: CarriedSubjectDto;
}) {
  const key = pendingExamDraftKey(subject.sourceEnrollmentId, subject.subjectId);
  const draft = s.pendingDrafts[key];
  const build = buildPendingExamRequest(subject, draft);
  const invalid = !build.ok;
  const dirty = build.ok && build.changed;
  const status = PENDING_EXAM_STATUS_META[subject.status];
  const inputId = `pending-exam-${key.replace(":", "-")}`;
  return (
    <li className={styles.pendingSubject}>
      <div className={styles.pendingSubjectInfo}>
        <p className={styles.pendingSubjectName}>
          {subject.subjectName}
          <span className={styles.statusChip} data-tone={STATUS_TONE[status.variant]}>
            {status.label}
          </span>
        </p>
        <p className={styles.pendingOrigin}>
          de {subject.originGradeName} ({subject.originYearCode})
        </p>
      </div>
      {s.canManage ? (
        <div className={styles.pendingForm}>
          <div className={styles.scoreField}>
            <label htmlFor={inputId} className="sr-only">
              Examen de {subject.subjectName} (0–100)
            </label>
            <input
              id={inputId}
              type="text"
              inputMode="decimal"
              placeholder="Nota del examen"
              className={styles.scoreInput}
              value={resolvePendingExamInput(subject, draft)}
              disabled={s.isPending}
              aria-invalid={invalid}
              aria-describedby={invalid ? `${inputId}-error` : undefined}
              onChange={(event) =>
                s.updatePendingDraft(
                  subject.sourceEnrollmentId,
                  subject.subjectId,
                  event.target.value,
                )
              }
            />
            {invalid && (
              <span id={`${inputId}-error`} className={styles.scoreError}>
                La nota debe estar entre 0 y 100.
              </span>
            )}
          </div>
          <button
            type="button"
            className={styles.primaryAction}
            disabled={s.isPending || invalid || !dirty}
            aria-label={`Guardar examen de ${subject.subjectName}`}
            onClick={() => s.savePendingScore(subject.sourceEnrollmentId, subject.subjectId)}
          >
            {s.isPending ? "Guardando…" : "Guardar"}
          </button>
        </div>
      ) : (
        <p className={styles.examReadOnly}>
          Examen: {subject.examScore === null ? "sin nota" : subject.examScore.toFixed(1)}
        </p>
      )}
    </li>
  );
}

function PendingStudentCard({
  state: s,
  row,
  index,
}: {
  state: ReinscriptionsWorkspaceState;
  row: ReinscriptionRowDto;
  index: number;
}) {
  return (
    <li
      className={styles.pendingCard}
      style={{ animationDelay: `${Math.min(index, 8) * 25}ms` }}
      aria-label={`Asignaturas pendientes de ${row.studentFullName}`}
    >
      <div className={styles.cardTitleLine}>
        <span className={styles.cardName}>{row.studentFullName}</span>
        <span className={styles.cardCode}>
          · {row.studentCode} ·{" "}
          {row.sourceSectionLabel.includes(row.sourceGradeLevelName)
            ? row.sourceSectionLabel
            : `${row.sourceGradeLevelName} ${row.sourceSectionLabel}`}
        </span>
      </div>
      <ul className={styles.pendingSubjects}>
        {row.carriedSubjects.map((subject) => (
          <CarriedSubjectItem
            key={`${subject.sourceEnrollmentId}:${subject.subjectId}`}
            state={s}
            subject={subject}
          />
        ))}
      </ul>
    </li>
  );
}

export function ReinscriptionPendingExams({ state: s }: { state: ReinscriptionsWorkspaceState }) {
  const minPassing = s.overview?.minPassingScore ?? 0;
  const hasAny = s.pendingRows.length > 0;
  const counts = summarizePendingExams(s.pendingRows);
  return (
    <section
      className={styles.directoryView}
      aria-label="Asignaturas pendientes del año anterior"
      aria-busy={s.isPending}
    >
      {hasAny && (
        <>
          <div className={styles.toolbar}>
            <div className={styles.searchField}>
              <Search size={16} aria-hidden="true" />
              <input
                type="search"
                aria-label="Buscar estudiantes con asignaturas pendientes"
                placeholder="Buscar por nombre o código"
                value={s.pendingQuery}
                onChange={(event) => s.setPendingQuery(event.target.value)}
                className={styles.searchInput}
              />
            </div>
            <fieldset className={styles.filterGroup}>
              <legend className="sr-only">Filtrar asignaturas pendientes</legend>
              {PENDING_EXAM_FILTER_OPTIONS.map((option) => {
                const active = s.pendingFilter === option.value;
                return (
                  <label key={option.value} className={styles.filterOption} data-active={active}>
                    <input
                      type="radio"
                      name="pending-exam-filter"
                      value={option.value}
                      checked={active}
                      onChange={() => s.setPendingFilter(option.value as PendingExamFilter)}
                      className="sr-only"
                    />
                    <span>
                      {option.label} ({counts[option.value]})
                    </span>
                  </label>
                );
              })}
            </fieldset>
          </div>
          <p className={styles.helpNote}>
            <Info size={14} aria-hidden="true" />
            {describePendingExamHelp(minPassing)}
          </p>
        </>
      )}
      {!hasAny ? (
        <div className={styles.emptySurface}>
          <EmptyState
            variant="school"
            className="animate-fade-in-up flex-1"
            icon={<StudentIcon name="empty-students" />}
            title="Ningún estudiante debe asignaturas"
            description="Aquí aparecen los estudiantes que pasaron de grado debiendo asignaturas del año anterior, para registrar su examen."
          />
        </div>
      ) : !s.pendingFiltered.length ? (
        <div className={styles.emptySurface}>
          <EmptyState
            variant="school"
            className="animate-fade-in-up flex-1"
            icon={<StudentIcon name="empty-students" />}
            title="Sin estudiantes coincidentes"
            description="Prueba otro filtro o cambia la búsqueda."
          />
        </div>
      ) : (
        <ul className={styles.cardList} key={s.pendingPaged.page}>
          {s.pendingPaged.items.map((row, index) => (
            <PendingStudentCard key={row.sourceEnrollmentId} state={s} row={row} index={index} />
          ))}
        </ul>
      )}
      <ReinscriptionPager
        page={s.pendingPaged.page}
        pages={s.pendingPaged.pages}
        total={s.pendingPaged.total}
        shown={s.pendingPaged.items.length}
        label="Páginas de asignaturas pendientes"
        onPage={s.setPendingPage}
      />
    </section>
  );
}

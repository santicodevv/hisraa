import { SchoolPagination } from "../../components/school-pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { EmptyState } from "@/components/shared/empty-state";
import { StudentIcon } from "../../students/components/student-icon";
import { StudentFormField } from "../../students/components/student-form-field";
import {
  PENDING_EXAM_FILTER_OPTIONS,
  PENDING_EXAM_STATUS_META,
  buildPendingExamRequest,
  describePendingExamHelp,
  pendingExamDraftKey,
  resolvePendingExamInput,
  type CarriedSubjectDto,
  type PendingExamFilter,
  type ReinscriptionRowDto,
} from "../schemas/reinscription-schemas";
import type { ReinscriptionsWorkspaceState } from "../hooks/use-reinscriptions-workspace";
import styles from "./reinscriptions.module.css";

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
    <li className={styles.pendingItem}>
      <div className={styles.recoveryHead}>
        <div className="min-w-0">
          <p className="text-school-button font-semibold">{subject.subjectName}</p>
          <p className="text-school-label text-school-secondary">
            de {subject.originGradeName} ({subject.originYearCode})
          </p>
        </div>
        <Badge variant={status.variant} className={styles.pendingChip}>
          {status.label}
        </Badge>
      </div>
      {s.canManage ? (
        <div className={styles.pendingForm}>
          <StudentFormField
            id={inputId}
            label="Examen (0–100)"
            error={invalid ? "La nota debe estar entre 0 y 100." : undefined}
          >
            <Input
              id={inputId}
              type="text"
              inputMode="decimal"
              placeholder="Nota del examen"
              value={resolvePendingExamInput(subject, draft)}
              disabled={s.isPending}
              aria-invalid={invalid}
              onChange={(event) =>
                s.updatePendingDraft(
                  subject.sourceEnrollmentId,
                  subject.subjectId,
                  event.target.value,
                )
              }
            />
          </StudentFormField>
          <Button
            type="button"
            className={styles.pendingSave}
            disabled={s.isPending || invalid || !dirty}
            aria-label={`Guardar examen de ${subject.subjectName}`}
            onClick={() => s.savePendingScore(subject.sourceEnrollmentId, subject.subjectId)}
          >
            {s.isPending ? "Guardando…" : "Guardar"}
          </Button>
        </div>
      ) : (
        <p className="text-school-label text-school-secondary">
          Examen: {subject.examScore === null ? "sin nota" : subject.examScore.toFixed(1)}
        </p>
      )}
      <p className="text-school-label text-school-muted">
        Se aprueba con {subject.minPassingScore}.
      </p>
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
      style={{ animationDelay: `${Math.min(index, 8) * 30}ms` }}
      aria-label={`Asignaturas pendientes de ${row.studentFullName}`}
    >
      <div>
        <p className={styles.name}>{row.studentFullName}</p>
        <p className={styles.meta}>
          {row.studentCode} · {row.sourceGradeLevelName} · {row.sourceSectionLabel}
        </p>
      </div>
      <ul className={styles.recoveryList}>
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
  return (
    <section
      className={styles.directory}
      aria-label="Asignaturas pendientes del año anterior"
      aria-busy={s.isPending}
    >
      {hasAny && (
        <>
          <div className={styles.filters}>
            <Select
              className={styles.filterSelect}
              aria-label="Filtrar asignaturas pendientes"
              options={PENDING_EXAM_FILTER_OPTIONS}
              value={s.pendingFilter}
              onValueChange={(value) => s.setPendingFilter(value as PendingExamFilter)}
            />
            <div className={styles.search}>
              <span className={styles.searchIcon}>
                <StudentIcon name="search" />
              </span>
              <Input
                aria-label="Buscar estudiantes con asignaturas pendientes"
                placeholder="Buscar por nombre o código"
                value={s.pendingQuery}
                onChange={(event) => s.setPendingQuery(event.target.value)}
              />
            </div>
          </div>
          <p className={styles.note} style={{ margin: "1rem 1.25rem 0" }}>
            {describePendingExamHelp(minPassing)}
          </p>
        </>
      )}
      {!hasAny ? (
        <EmptyState
          variant="school"
          className="animate-fade-in-up flex-1"
          icon={<StudentIcon name="empty-students" />}
          title="Ningún estudiante debe asignaturas"
          description="Aquí aparecen los estudiantes que pasaron de grado debiendo asignaturas del año anterior, para registrar su examen."
        />
      ) : !s.pendingFiltered.length ? (
        <EmptyState
          variant="school"
          className="animate-fade-in-up flex-1"
          icon={<StudentIcon name="empty-students" />}
          title="Sin estudiantes coincidentes"
          description="Prueba otro filtro o cambia la búsqueda."
        />
      ) : (
        <ul className={styles.pendingList} key={s.pendingPaged.page}>
          {s.pendingPaged.items.map((row, index) => (
            <PendingStudentCard key={row.sourceEnrollmentId} state={s} row={row} index={index} />
          ))}
        </ul>
      )}
      {s.pendingPaged.pages > 1 && (
        <SchoolPagination
          variant="school"
          page={s.pendingPaged.page}
          pages={s.pendingPaged.pages}
          total={s.pendingPaged.total}
          onPage={s.setPendingPage}
        />
      )}
    </section>
  );
}

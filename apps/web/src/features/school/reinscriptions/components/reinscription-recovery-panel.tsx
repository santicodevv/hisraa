import { ProblemAlert } from "@/components/api/problem-alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StudentFormField } from "../../students/components/student-form-field";
import { StudentSidePanel } from "../../students/components/student-side-panel";
import {
  RECOVERY_STATUS_META,
  REINSCRIPTION_RESULT_META,
  buildSubjectRecoveryRequest,
  canEnterCompletive,
  canEnterExtraordinary,
  describeRecoveryFormulas,
  formatSubjectScore,
  listRecoverySubjects,
  recoveryDraftKey,
  resolveRecoveryInputs,
  type ReinscriptionSubjectDto,
} from "../schemas/reinscription-schemas";
import type { ReinscriptionsWorkspaceState } from "../hooks/use-reinscriptions-workspace";
import styles from "./reinscriptions.module.css";

function RecoverySubjectCard({
  state: s,
  enrollmentId,
  subject,
  minPassingScore,
}: {
  state: ReinscriptionsWorkspaceState;
  enrollmentId: string;
  subject: ReinscriptionSubjectDto;
  minPassingScore: number;
}) {
  const key = recoveryDraftKey(enrollmentId, subject.subjectId);
  const draft = s.recoveryDrafts[key];
  const inputs = resolveRecoveryInputs(subject, draft);
  const editable = s.canManage && !s.isPending;
  const status = subject.recoveryStatus ? RECOVERY_STATUS_META[subject.recoveryStatus] : null;
  const build = buildSubjectRecoveryRequest(s.sourceYearId, enrollmentId, subject, draft);
  const invalid = !build.ok;
  const dirty = build.ok && build.changed;
  const extraEnabled = canEnterExtraordinary(subject);
  const completiveId = `recovery-completive-${subject.subjectId}`;
  const extraId = `recovery-extraordinary-${subject.subjectId}`;
  return (
    <li className={styles.recoveryCard}>
      <div className={styles.recoveryHead}>
        <span className="text-school-button font-semibold">{subject.subjectName}</span>
        {subject.isTechnical && <Badge variant="secondary">Técnica</Badge>}
        {status && <Badge variant={status.variant}>{status.label}</Badge>}
      </div>
      <p className="text-school-label text-school-secondary">
        Nota final: {formatSubjectScore(subject)}
        {subject.recoveryScore !== null && (
          <>
            {" "}
            · Nota resultante: <strong>{subject.recoveryScore.toFixed(1)}</strong> (mínimo{" "}
            {minPassingScore})
          </>
        )}
      </p>
      <div className={styles.recoveryInputs}>
        <StudentFormField id={completiveId} label="Completiva (0–100)">
          <Input
            id={completiveId}
            type="text"
            inputMode="decimal"
            placeholder="Examen"
            value={inputs.completive}
            disabled={!editable || !canEnterCompletive(subject)}
            aria-invalid={invalid}
            onChange={(event) =>
              s.updateRecoveryDraft(enrollmentId, subject.subjectId, {
                completive: event.target.value,
              })
            }
          />
        </StudentFormField>
        <StudentFormField
          id={extraId}
          label="Extraordinaria (0–100)"
          hint={
            extraEnabled
              ? undefined
              : subject.recoveryStatus === "NotRequired"
                ? "No aplica: el estudiante ya repite."
                : "Se habilita si la completiva no aprueba."
          }
        >
          <Input
            id={extraId}
            type="text"
            inputMode="decimal"
            placeholder="Examen"
            value={inputs.extraordinary}
            disabled={!editable || !extraEnabled}
            aria-invalid={invalid}
            onChange={(event) =>
              s.updateRecoveryDraft(enrollmentId, subject.subjectId, {
                extraordinary: event.target.value,
              })
            }
          />
        </StudentFormField>
      </div>
      {s.canManage && subject.recoveryStatus !== "NotRequired" && (
        <div className={styles.recoveryActions}>
          <Button
            type="button"
            size="sm"
            disabled={s.isPending || invalid || !dirty}
            onClick={() => s.saveRecovery(subject.subjectId)}
          >
            {s.isPending ? "Guardando…" : "Guardar"}
          </Button>
        </div>
      )}
    </li>
  );
}

export function ReinscriptionRecoveryPanel({ state: s }: { state: ReinscriptionsWorkspaceState }) {
  const row = s.recoveryRow;
  if (!row || !s.overview) return null;
  const subjects = listRecoverySubjects(row);
  const meta = REINSCRIPTION_RESULT_META[row.computedResult];
  return (
    <StudentSidePanel
      titleId="reinscription-recovery-title"
      title="Recuperación"
      subtitle={`${row.studentFullName} · ${row.studentCode}`}
      busy={s.isPending}
      onClose={s.closeRecovery}
      onSubmit={(event) => event.preventDefault()}
      submitLabel="Guardar"
      hideSubmit
    >
      {s.formProblem && <ProblemAlert problem={s.formProblem} />}
      <p className="flex flex-wrap items-center gap-2">
        <Badge variant={meta.variant}>{meta.label}</Badge>
        <span className="text-school-small text-school-secondary">
          {row.sourceGradeLevelName} · {row.sourceSectionLabel}
        </span>
      </p>
      <p className={styles.note}>{describeRecoveryFormulas(s.overview.minPassingScore)}</p>
      {!s.canManage && (
        <p className={styles.note}>Solo lectura: no tienes permiso para registrar notas.</p>
      )}
      <ul className={styles.recoveryList}>
        {subjects.map((subject) => (
          <RecoverySubjectCard
            key={subject.subjectId}
            state={s}
            enrollmentId={row.sourceEnrollmentId}
            subject={subject}
            minPassingScore={s.overview!.minPassingScore}
          />
        ))}
      </ul>
      {row.status !== null && (
        <p className={styles.note}>
          Este estudiante ya tiene una decisión guardada: al registrar la recuperación se actualizan
          su resultado y el grado destino, salvo que hayas corregido el resultado a mano.
        </p>
      )}
    </StudentSidePanel>
  );
}

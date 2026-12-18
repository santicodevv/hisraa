import { ProblemAlert } from "@/components/api/problem-alert";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Select } from "@/components/ui/select";
import { StudentFormField } from "../../students/components/student-form-field";
import { StudentSidePanel } from "../../students/components/student-side-panel";
import {
  REINSCRIPTION_DECIDED_RESULT_OPTIONS,
  REINSCRIPTION_RESULT_META,
  type DecidedResult,
} from "../schemas/reinscription-schemas";
import type { ReinscriptionsWorkspaceState } from "../hooks/use-reinscriptions-workspace";
import styles from "./reinscriptions.module.css";

const AUTO = "auto";

export function ReinscriptionRowPanel({ state: s }: { state: ReinscriptionsWorkspaceState }) {
  const row = s.panelRow;
  if (!row) return null;
  const id = row.sourceEnrollmentId;
  const resolved = s.resolve(row);
  const busy = s.isPending;
  const meta = REINSCRIPTION_RESULT_META[row.computedResult];
  const incomplete = row.computedResult === "Incomplete";
  const resultOptions = incomplete
    ? REINSCRIPTION_DECIDED_RESULT_OPTIONS
    : [
        { value: AUTO, label: `Según las notas (${meta.label})` },
        ...REINSCRIPTION_DECIDED_RESULT_OPTIONS,
      ];
  const resultValue = resolved.override ?? (incomplete ? "" : AUTO);
  return (
    <StudentSidePanel
      titleId="reinscription-panel-title"
      title="Reinscripción"
      subtitle={`${row.studentFullName} · ${row.studentCode}`}
      busy={busy}
      onClose={s.closePanel}
      onExitAnimationReady={s.registerPanelExit}
      onSubmit={(event) => event.preventDefault()}
      submitLabel="Guardar"
      hideSubmit
    >
      {s.formProblem && <ProblemAlert problem={s.formProblem} />}
      {s.blockMessage && <p className={styles.blockAlert}>{s.blockMessage}</p>}

      <fieldset className="space-y-3">
        <legend className={styles.sectionTitle}>Resultado del año</legend>
        <p className="flex flex-wrap items-center gap-2">
          <Badge variant={meta.variant}>{meta.label}</Badge>
          <span className="text-school-small text-school-secondary">
            {row.sourceSectionLabel.includes(row.sourceGradeLevelName)
              ? row.sourceSectionLabel
              : `${row.sourceGradeLevelName} · ${row.sourceSectionLabel}`}
          </span>
        </p>
        <StudentFormField
          id="reinscription-result"
          label={incomplete ? "Resultado final *" : "Resultado final"}
          hint="Lo que elijas aquí reemplaza al resultado calculado con las notas."
        >
          <Select
            id="reinscription-result"
            aria-label="Resultado final"
            options={resultOptions}
            value={resultValue}
            placeholder="Elige un resultado"
            onValueChange={(value) =>
              s.updateDraft(id, {
                finalResult: value === AUTO ? null : (value as DecidedResult),
              })
            }
            disabled={busy}
            className="w-full"
          />
        </StudentFormField>
      </fieldset>

      <fieldset className="border-school-border space-y-3 border-t pt-4">
        <legend className={styles.sectionTitle}>Grado destino</legend>
        <StudentFormField id="reinscription-grade" label="Grado en el año que empieza">
          <Select
            id="reinscription-grade"
            aria-label="Grado destino"
            options={s.gradeOptions}
            value={resolved.gradeLevelId}
            onValueChange={(value) => s.updateDraft(id, { targetGradeLevelId: value })}
            searchable
            searchPlaceholder="Buscar grado…"
            placeholder="Elige el grado"
            disabled={busy}
            className="w-full"
          />
        </StudentFormField>
      </fieldset>

      <fieldset className="border-school-border space-y-3 border-t pt-4">
        <legend className={styles.sectionTitle}>Documentos de reinscripción</legend>
        {s.requirements.length ? (
          <div className={styles.checklist}>
            {s.requirements.map((item) => {
              const checked = resolved.receivedRequirementIds.includes(item.id);
              return (
                <label
                  key={item.id}
                  className={styles.checkRow}
                  data-checked={checked || undefined}
                >
                  <Checkbox
                    className={styles.checkBox}
                    checked={checked}
                    disabled={busy}
                    onChange={() =>
                      s.updateDraft(id, {
                        receivedRequirementIds: checked
                          ? resolved.receivedRequirementIds.filter((value) => value !== item.id)
                          : [...resolved.receivedRequirementIds, item.id],
                      })
                    }
                  />
                  <span className={styles.checkContent}>
                    <span className={styles.checkTitleRow}>
                      <span className={styles.checkTitle}>{item.displayName}</span>
                      {item.isMandatory && (
                        <span className={styles.checkBadge} data-checked={checked || undefined}>
                          {checked ? "Recibido" : "Obligatorio"}
                        </span>
                      )}
                    </span>
                    {item.description && (
                      <span className={styles.checkDesc}>{item.description}</span>
                    )}
                  </span>
                </label>
              );
            })}
          </div>
        ) : (
          <p className="text-school-small text-school-secondary">
            El colegio no tiene documentos de reinscripción configurados.
          </p>
        )}
        <p className={styles.note}>Los documentos pendientes no impiden la reinscripción.</p>
      </fieldset>

      <fieldset className="border-school-border space-y-3 border-t pt-4">
        <legend className={styles.sectionTitle}>Observaciones</legend>
        <StudentFormField id="reinscription-notes" label="Notas">
          <textarea
            id="reinscription-notes"
            className={styles.textarea}
            maxLength={1000}
            placeholder="Información adicional sobre la reinscripción."
            value={resolved.notes}
            onChange={(event) => s.updateDraft(id, { notes: event.target.value })}
            disabled={busy}
          />
        </StudentFormField>
      </fieldset>

      <div className={styles.panelActions}>
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() => s.decidePanelRow("NotReturning")}
        >
          No regresa
        </Button>
        <Button type="button" disabled={busy} onClick={() => s.decidePanelRow("Reinscribed")}>
          {busy ? "Guardando…" : "Reinscribir"}
        </Button>
      </div>
    </StudentSidePanel>
  );
}

import { ProblemAlert } from "@/components/api/problem-alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { StudentFormField } from "../../students/components/student-form-field";
import { describePromotionSettings } from "../schemas/reinscription-schemas";
import type { ReinscriptionsWorkspaceState } from "../hooks/use-reinscriptions-workspace";
import styles from "./reinscriptions.module.css";

export function ReinscriptionRuleCard({ state: s }: { state: ReinscriptionsWorkspaceState }) {
  const overview = s.overview;
  if (!overview) return null;
  const error = s.ruleForm.formState.errors.maxPendingSubjects?.message;
  const lines = describePromotionSettings(overview.rule);
  return (
    <section className={styles.ruleCard} aria-label="Regla de promoción">
      <div className={styles.ruleHead}>
        <div className={styles.ruleLines}>
          {lines.map((line) => (
            <p key={line} className={styles.ruleText}>
              {line}
            </p>
          ))}
          <p className={styles.ruleText}>
            <span>
              Mínima aprobatoria: <strong>{overview.minPassingScore}</strong>. El encargado de cada
              curso decide el resultado final.
            </span>
            {overview.rule.isDefault && <Badge variant="secondary">Valor por defecto</Badge>}
          </p>
        </div>
        {s.canManage && !s.ruleEditing && (
          <Button variant="outline" size="sm" disabled={s.isPending} onClick={s.openRuleEditor}>
            Cambiar regla
          </Button>
        )}
      </div>
      <div className={styles.collapse} data-open={s.ruleEditing && s.canManage}>
        <div className={styles.collapseInner} inert={!s.ruleEditing}>
          <form noValidate className="space-y-3 pb-1" onSubmit={s.submitRule}>
            {s.ruleEditing && s.formProblem && (
              <div className="px-5">
                <ProblemAlert problem={s.formProblem} />
              </div>
            )}
            <div className={styles.ruleForm}>
              <div className={styles.ruleToggles}>
                <label className={styles.ruleToggle}>
                  <Switch disabled={s.isPending} {...s.ruleForm.register("allowPendingSubjects")} />
                  Permitir pasar con materias pendientes
                </label>
                <div className={styles.maxPending} data-open={s.ruleAllowsPending}>
                  <div inert={!s.ruleAllowsPending}>
                    <StudentFormField
                      id="reinscription-threshold"
                      label="Máximo de asignaturas pendientes"
                      error={error}
                    >
                      <Input
                        id="reinscription-threshold"
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={20}
                        aria-invalid={!!error}
                        disabled={s.isPending}
                        {...s.ruleForm.register("maxPendingSubjects", { valueAsNumber: true })}
                      />
                    </StudentFormField>
                  </div>
                </div>
                <label className={styles.ruleToggle}>
                  <Switch disabled={s.isPending} {...s.ruleForm.register("useSpecialEvaluation")} />
                  Usar evaluación especial (MINERD)
                </label>
                <label className={styles.ruleToggle}>
                  <Switch
                    disabled={s.isPending}
                    {...s.ruleForm.register("technicalFailureRepeats")}
                  />
                  Reprobar una materia técnica hace repetir el grado
                </label>
              </div>
              <Button type="submit" disabled={s.isPending}>
                {s.isPending ? "Guardando…" : "Guardar regla"}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={s.isPending}
                onClick={s.closeRuleEditor}
              >
                Cancelar
              </Button>
            </div>
          </form>
        </div>
      </div>
    </section>
  );
}

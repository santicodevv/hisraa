import { ProblemAlert } from "@/components/api/problem-alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StudentFormField } from "../../students/components/student-form-field";
import { describePromotionRule } from "../schemas/reinscription-schemas";
import type { ReinscriptionsWorkspaceState } from "../hooks/use-reinscriptions-workspace";
import styles from "./reinscriptions.module.css";

export function ReinscriptionRuleCard({ state: s }: { state: ReinscriptionsWorkspaceState }) {
  const overview = s.overview;
  if (!overview) return null;
  const error = s.ruleForm.formState.errors.maxPendingSubjects?.message;
  return (
    <section className={styles.ruleCard} aria-label="Regla de promoción">
      <div className={styles.ruleHead}>
        <p className={styles.ruleText}>
          <span>
            {describePromotionRule(overview.rule.maxPendingSubjects)} (mínima aprobatoria:{" "}
            <strong>{overview.minPassingScore}</strong>)
          </span>
          {overview.rule.isDefault && <Badge variant="secondary">Valor por defecto</Badge>}
        </p>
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

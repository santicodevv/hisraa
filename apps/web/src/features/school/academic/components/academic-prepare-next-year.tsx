"use client";
import { CalendarPlus } from "lucide-react";
import { ProblemAlert } from "@/components/api/problem-alert";
import { ActionDialog } from "@/components/shared/action-dialog";
import { DatePicker } from "@/components/ui/date-picker";
import { SchoolFormField } from "../../components/school-form-field";
import type { PrepareNextYearState } from "../hooks/use-prepare-next-year";
import styles from "./academic.module.css";

export function AcademicPrepareNextYear({ state: s }: { state: PrepareNextYearState }) {
  const { source, plan } = s;
  if (!source || !plan) return null;
  const sections = plan.sourceSections === 1 ? "1 curso" : `${plan.sourceSections} cursos`;
  return (
    <ActionDialog open title={`Preparar ${plan.code}`} busy={s.busy} onClose={s.close}>
      <div className={styles.prepareBody}>
        <p className="text-school-small text-school-secondary leading-5.5">
          {plan.existing
            ? `Se copiarán a ${plan.code} los cursos de ${source.code} que todavía no existan allí (${sections} en total).`
            : `Se creará el año ${plan.code} (cerrado hasta que lo abras) y se copiarán los ${sections} de ${source.code}.`}
        </p>
        <ul className={styles.prepareList}>
          <li data-tone="copy">Se copian: grado, sección, tanda y cupo.</li>
          <li data-tone="skip">No se copian: estudiantes, tutor ni materias con docente.</li>
          <li data-tone="info">
            Los estudiantes pasan al nuevo año por Reinscripciones y Colocación.
          </li>
        </ul>
        {!plan.existing && (
          <div className="grid gap-3 sm:grid-cols-2">
            <SchoolFormField id="next-year-start" label="Inicio *">
              <DatePicker
                id="next-year-start"
                aria-label={`Fecha de inicio de ${plan.code}`}
                value={plan.startDate}
                min={source.endDate.slice(0, 10)}
                allowClear={false}
                disabled={s.busy}
                onValueChange={(value) => s.setDates({ startDate: value })}
              />
            </SchoolFormField>
            <SchoolFormField
              id="next-year-end"
              label="Cierre *"
              error={s.invalidDates ? "El cierre debe ser posterior al inicio." : undefined}
            >
              <DatePicker
                id="next-year-end"
                aria-label={`Fecha de cierre de ${plan.code}`}
                value={plan.endDate}
                min={plan.startDate}
                allowClear={false}
                disabled={s.busy}
                aria-invalid={s.invalidDates}
                onValueChange={(value) => s.setDates({ endDate: value })}
              />
            </SchoolFormField>
          </div>
        )}
        {s.problem && <ProblemAlert problem={s.problem} />}
        <div className="flex justify-end gap-2.5">
          <button
            type="button"
            className={styles.secondaryAction}
            disabled={s.busy}
            onClick={s.close}
          >
            Cancelar
          </button>
          <button
            type="button"
            className={styles.primaryAction}
            disabled={s.busy || s.invalidDates}
            onClick={() => void s.confirm()}
          >
            <CalendarPlus size={16} aria-hidden="true" />
            {s.busy ? "Preparando…" : `Preparar ${plan.code}`}
          </button>
        </div>
      </div>
    </ActionDialog>
  );
}

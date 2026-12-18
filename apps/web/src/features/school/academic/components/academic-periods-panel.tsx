"use client";

import { ProblemAlert } from "@/components/api/problem-alert";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { SchoolFormField } from "@/features/school/components/school-form-field";
import { SchoolSidePanel } from "@/features/school/components/school-side-panel";
import type { AcademicPeriodsState } from "../hooks/use-academic-periods";

export function AcademicPeriodsPanel({
  state: s,
  canManage,
}: {
  state: AcademicPeriodsState;
  canManage: boolean;
}) {
  if (!s.year) return null;

  const readOnly = !canManage || s.year.isClosed;

  return (
    <SchoolSidePanel
      title={`Períodos · ${s.year.code}`}
      subtitle={`${s.year.name} (${s.year.startDate} – ${s.year.endDate})`}
      busy={s.saving}
      submitDisabled={s.busy || readOnly || s.periods.length === 0}
      submitLabel="Guardar períodos"
      hideSubmit={readOnly}
      onClose={s.close}
      onSubmit={(event) => {
        event.preventDefault();
        void s.save();
      }}
    >
      <div className="space-y-4">
        {s.problem && <ProblemAlert problem={s.problem} />}

        {s.validationError && (
          <p role="alert" className="text-school-small text-school-error font-medium">
            {s.validationError}
          </p>
        )}

        {s.year.isClosed && (
          <p className="text-school-small text-school-secondary">
            Este año escolar está cerrado. Reábrelo si necesitas ajustar las fechas de sus períodos.
          </p>
        )}

        {s.suggested && !s.loading && (
          <p className="rounded-xl border border-[#bfdbfe] bg-[#eff6ff] p-3 text-xs leading-relaxed text-[#1d4ed8]">
            Este año aún no tenía períodos configurados. Se generaron fechas sugeridas para P1–P4;
            ajústalas y guarda para confirmar.
          </p>
        )}

        {s.loading ? (
          <p role="status" className="text-school-small text-school-secondary">
            Cargando períodos académicos…
          </p>
        ) : (
          <div className="space-y-4">
            {s.periods.map((period, index) => {
              const nameId = `period-${period.code}-name`;
              const startId = `period-${period.code}-start`;
              const endId = `period-${period.code}-end`;
              const closedId = `period-${period.code}-closed`;
              return (
                <fieldset
                  key={period.code}
                  className="space-y-3 rounded-xl border border-[#e2e8f0] bg-white p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Badge variant={period.isClosed ? "secondary" : "success"}>
                        {period.code}
                      </Badge>
                      <span className="text-xs font-medium text-[#52617a]">
                        Bloque {period.sequenceOrder}
                      </span>
                    </div>
                    <label
                      htmlFor={closedId}
                      className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[#0f172a]"
                    >
                      <Checkbox
                        id={closedId}
                        checked={period.isClosed}
                        disabled={readOnly || s.saving}
                        onChange={(event) =>
                          s.updatePeriod(index, { isClosed: event.target.checked })
                        }
                      />
                      Cerrado
                    </label>
                  </div>

                  <SchoolFormField id={nameId} label="Nombre del período *">
                    <Input
                      id={nameId}
                      value={period.name}
                      disabled={readOnly || s.saving}
                      maxLength={80}
                      onChange={(event) => s.updatePeriod(index, { name: event.target.value })}
                    />
                  </SchoolFormField>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <SchoolFormField id={startId} label="Fecha de inicio *">
                      <DatePicker
                        id={startId}
                        aria-label={`Fecha de inicio de ${period.code}`}
                        value={period.startDate}
                        min={s.year?.startDate}
                        max={s.year?.endDate}
                        disabled={readOnly || s.saving}
                        allowClear={false}
                        onValueChange={(value) => s.updatePeriod(index, { startDate: value })}
                      />
                    </SchoolFormField>

                    <SchoolFormField id={endId} label="Fecha de fin *">
                      <DatePicker
                        id={endId}
                        aria-label={`Fecha de fin de ${period.code}`}
                        value={period.endDate}
                        min={period.startDate || s.year?.startDate}
                        max={s.year?.endDate}
                        disabled={readOnly || s.saving}
                        allowClear={false}
                        onValueChange={(value) => s.updatePeriod(index, { endDate: value })}
                      />
                    </SchoolFormField>
                  </div>
                </fieldset>
              );
            })}
          </div>
        )}
      </div>
    </SchoolSidePanel>
  );
}

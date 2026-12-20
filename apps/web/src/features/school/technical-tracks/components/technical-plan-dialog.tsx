"use client";
import { ProblemAlert } from "@/components/api/problem-alert";
import { ActionDialog } from "@/components/shared/action-dialog";
import { Button } from "@/components/ui/button";
import { useRetained } from "../hooks/use-retained";
import type { TechnicalPlanState } from "../hooks/use-technical-plan";
import { formatModuleCount } from "../schemas/technical-track-view";

const EMPTY_GRADES = "Marca la modalidad Técnico-Profesional en los grados de 4.º a 6.º.";
const EMPTY_SUBJECTS = "Marca como técnicas las materias de los módulos.";

export function TechnicalPlanDialog({ state: s }: { state: TechnicalPlanState }) {
  const track = useRetained(s.track);
  const subjects = s.options?.subjects ?? [];
  const plans = track?.plans ?? [];
  const noGrades = !s.loading && s.options !== null && s.options.grades.length === 0;
  const noSubjects = !s.loading && s.options !== null && subjects.length === 0;
  return (
    <ActionDialog
      open={s.track !== null}
      title={track ? `Plan de ${track.name}` : "Plan de la técnica"}
      busy={s.savingGradeId !== null}
      onClose={s.close}
    >
      <p className="mb-4 text-sm leading-6 text-[#52617a]">
        Elige los módulos técnicos que se imparten en cada grado Técnico-Profesional. Cada grado se
        guarda por separado.
      </p>
      {s.loading && (
        <p className="animate-fade-in-up text-sm text-[#52617a]" role="status">
          Cargando materias técnicas…
        </p>
      )}
      {noGrades || (!s.loading && s.options !== null && plans.length === 0) ? (
        <p
          className="animate-fade-in-up rounded-xl bg-[#eff6ff] p-3 text-sm text-[#1d4ed8]"
          role="status"
        >
          {EMPTY_GRADES}
        </p>
      ) : noSubjects ? (
        <p
          className="animate-fade-in-up rounded-xl bg-[#eff6ff] p-3 text-sm text-[#1d4ed8]"
          role="status"
        >
          {EMPTY_SUBJECTS}
        </p>
      ) : (
        <div className="grid gap-4">
          {s.options &&
            plans.map((plan) => {
              const draft = s.drafts[plan.gradeLevelId] ?? [];
              const saving = s.savingGradeId === plan.gradeLevelId;
              return (
                <fieldset
                  key={plan.gradeLevelId}
                  className="animate-fade-in-up grid gap-1 rounded-xl border border-[#e2e8f0] p-3"
                  disabled={s.savingGradeId !== null}
                >
                  <legend className="px-1 text-sm font-semibold">{plan.gradeLevelName}</legend>
                  <ul
                    className="m-0 grid list-none gap-0.5 p-0"
                    aria-label={`Módulos de ${plan.gradeLevelName}`}
                  >
                    {subjects.map((subject) => (
                      <li key={subject.id}>
                        <label className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm transition-colors duration-150 hover:bg-[#f8fafc] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[#38bdf8]">
                          <input
                            type="checkbox"
                            className="size-4 accent-[#2563eb]"
                            checked={draft.includes(subject.id)}
                            onChange={() => s.toggle(plan.gradeLevelId, subject.id)}
                          />
                          <span>{subject.name}</span>
                          <span className="ml-auto text-xs text-[#94a3b8]">{subject.code}</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-1 flex items-center justify-between gap-3">
                    <span className="text-xs text-[#52617a]" aria-live="polite">
                      {formatModuleCount(draft.length)}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      disabled={!s.isDirty(plan.gradeLevelId) || s.savingGradeId !== null}
                      onClick={() => void s.saveGrade(plan.gradeLevelId)}
                    >
                      {saving ? "Guardando…" : "Guardar grado"}
                    </Button>
                  </div>
                </fieldset>
              );
            })}
        </div>
      )}
      {s.problem && (
        <div className="animate-fade-in-up mt-4">
          <ProblemAlert problem={s.problem} />
        </div>
      )}
      <div className="mt-5 flex justify-end">
        <Button
          type="button"
          variant="outline"
          disabled={s.savingGradeId !== null}
          onClick={s.close}
        >
          Cerrar
        </Button>
      </div>
    </ActionDialog>
  );
}

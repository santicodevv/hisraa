"use client";
import { ProblemAlert } from "@/components/api/problem-alert";
import { ActionDialog } from "@/components/shared/action-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { SchoolFormField } from "../../components/school-form-field";
import { useRetained } from "../hooks/use-retained";
import type { TechnicalTrackFormState } from "../hooks/use-technical-track-form";

export function TechnicalTrackFormDialog({ state: s }: { state: TechnicalTrackFormState }) {
  const target = useRetained(s.target);
  const errors = s.form.formState.errors;
  const editing = target?.kind === "edit";
  return (
    <ActionDialog
      open={s.target !== null}
      title={editing ? "Editar técnica" : "Nueva técnica"}
      busy={s.busy}
      onClose={s.close}
    >
      <form className="grid gap-4" onSubmit={s.submit} noValidate>
        <SchoolFormField
          id="technical-track-code"
          label="Código *"
          error={errors.code?.message}
          hint="Por ejemplo INF. Se guarda en mayúsculas."
        >
          <Input
            id="technical-track-code"
            autoComplete="off"
            maxLength={20}
            placeholder="INF"
            disabled={s.busy}
            aria-invalid={!!errors.code}
            {...s.form.register("code")}
          />
        </SchoolFormField>
        <SchoolFormField id="technical-track-name" label="Nombre *" error={errors.name?.message}>
          <Input
            id="technical-track-name"
            autoComplete="off"
            maxLength={120}
            placeholder="Informática"
            disabled={s.busy}
            aria-invalid={!!errors.name}
            {...s.form.register("name")}
          />
        </SchoolFormField>
        <SchoolFormField
          id="technical-track-capacity"
          label="Cupo por grado y año"
          error={errors.capacity?.message}
          hint="Déjalo vacío si no hay límite."
        >
          <Input
            id="technical-track-capacity"
            inputMode="numeric"
            autoComplete="off"
            placeholder="Sin límite"
            disabled={s.busy}
            aria-invalid={!!errors.capacity}
            {...s.form.register("capacity")}
          />
        </SchoolFormField>
        {editing && (
          <label
            className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#e2e8f0] px-3 py-2.5 transition-colors duration-150 hover:bg-[#f8fafc]"
            htmlFor="technical-track-active"
          >
            <span className="text-sm font-medium">Técnica activa</span>
            <Switch
              id="technical-track-active"
              disabled={s.busy}
              {...s.form.register("isActive")}
            />
          </label>
        )}
        {s.problem && (
          <div className="animate-fade-in-up">
            <ProblemAlert problem={s.problem} />
          </div>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" disabled={s.busy} onClick={s.close}>
            Cancelar
          </Button>
          <Button type="submit" disabled={s.busy}>
            {s.busy ? "Guardando…" : editing ? "Guardar cambios" : "Crear técnica"}
          </Button>
        </div>
      </form>
    </ActionDialog>
  );
}

"use client";

import { useId, useRef } from "react";
import { Building2, Trash2, Upload } from "lucide-react";
import { ProblemAlert } from "@/components/api/problem-alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SchoolFormField } from "@/features/school/components/school-form-field";
import type { InstitutionProfileDto } from "@/lib/api/types";
import { useSchoolProfile } from "../hooks/use-school-profile";
import styles from "./settings-overview.module.css";

interface SchoolProfileFormProps {
  initialProfile: InstitutionProfileDto;
  csrfToken: string;
}

export function SchoolProfileForm({ initialProfile, csrfToken }: SchoolProfileFormProps) {
  const state = useSchoolProfile({ initialProfile, csrfToken });
  const logoInputId = useId();
  const logoInputRef = useRef<HTMLInputElement>(null);

  return (
    <form
      className={styles.profileForm}
      onSubmit={(event) => {
        event.preventDefault();
        void state.handleSubmit();
      }}
      noValidate
      aria-busy={state.saving || state.reloading || state.logoBusy}
    >
      {state.problem && <ProblemAlert problem={state.problem} />}

      <div className="border-school-border bg-school-app flex flex-wrap items-center gap-4 rounded-xl border p-4">
        <div className="border-school-border flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border bg-white p-1.5 shadow-xs">
          {state.logoPreviewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- Vista previa autenticada vía BFF
            <img
              src={state.logoPreviewUrl}
              alt={`Logo de ${state.profile.name}`}
              className="size-full object-contain"
            />
          ) : (
            <Building2 className="text-school-secondary size-7" aria-hidden="true" />
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <h4 className="text-school-small text-school-ink font-semibold">Logo institucional</h4>
          <p className="text-school-label text-school-secondary">
            Se muestra en la barra lateral y en los encabezados de las boletas PDF. Formatos: PNG,
            JPG o WebP.
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <input
              ref={logoInputRef}
              id={logoInputId}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              disabled={state.logoBusy || state.saving || state.reloading}
              onChange={(event) => {
                const file = event.target.files?.[0] ?? null;
                event.target.value = "";
                void state.handleUploadLogo(file);
              }}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={state.logoBusy || state.saving || state.reloading}
              onClick={() => logoInputRef.current?.click()}
            >
              <Upload aria-hidden="true" />
              {state.logoBusy ? "Subiendo…" : "Subir logo (PNG/JPG/WebP)"}
            </Button>
            {state.logoPreviewUrl && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={state.logoBusy || state.saving || state.reloading}
                onClick={() => void state.handleDeleteLogo()}
              >
                <Trash2 aria-hidden="true" />
                Quitar logo
              </Button>
            )}
          </div>
        </div>
      </div>

      <div className={styles.formGrid}>
        <SchoolFormField
          id="school-profile-name"
          label="Nombre del colegio *"
          error={state.fieldErrors.name}
          className={styles.formSpanFull}
        >
          <Input
            id="school-profile-name"
            value={state.values.name}
            onChange={(event) => state.updateField("name", event.target.value)}
            maxLength={160}
            disabled={state.saving || state.reloading}
            aria-invalid={Boolean(state.fieldErrors.name)}
            aria-describedby={state.fieldErrors.name ? "school-profile-name-error" : undefined}
          />
        </SchoolFormField>

        <SchoolFormField
          id="school-profile-email"
          label="Correo de contacto"
          error={state.fieldErrors.contactEmail}
        >
          <Input
            id="school-profile-email"
            type="email"
            value={state.values.contactEmail}
            onChange={(event) => state.updateField("contactEmail", event.target.value)}
            placeholder="contacto@colegio.edu.do"
            maxLength={254}
            disabled={state.saving || state.reloading}
            aria-invalid={Boolean(state.fieldErrors.contactEmail)}
            aria-describedby={
              state.fieldErrors.contactEmail ? "school-profile-email-error" : undefined
            }
          />
        </SchoolFormField>

        <SchoolFormField id="school-profile-phone" label="Teléfono" error={state.fieldErrors.phone}>
          <Input
            id="school-profile-phone"
            type="tel"
            value={state.values.phone}
            onChange={(event) => state.updateField("phone", event.target.value)}
            placeholder="809-555-0100"
            maxLength={40}
            disabled={state.saving || state.reloading}
            aria-invalid={Boolean(state.fieldErrors.phone)}
            aria-describedby={state.fieldErrors.phone ? "school-profile-phone-error" : undefined}
          />
        </SchoolFormField>

        <SchoolFormField
          id="school-profile-address"
          label="Dirección"
          error={state.fieldErrors.address}
          className={styles.formSpanFull}
        >
          <textarea
            id="school-profile-address"
            value={state.values.address}
            onChange={(event) => state.updateField("address", event.target.value)}
            placeholder="Calle, número, sector y ciudad"
            maxLength={300}
            disabled={state.saving || state.reloading}
            aria-invalid={Boolean(state.fieldErrors.address)}
            aria-describedby={
              state.fieldErrors.address ? "school-profile-address-error" : undefined
            }
            className={styles.profileTextarea}
          />
        </SchoolFormField>

        <div className={`${styles.readonlyField} ${styles.formSpanFull}`}>
          <span className={styles.readonlyLabel}>Identificador de acceso</span>
          <span className={styles.readonlyValue}>{state.profile.slug}</span>
          <span className={styles.readonlyHint}>
            No se puede modificar porque identifica la dirección de acceso del colegio.
          </span>
        </div>
      </div>

      <div className={styles.formActions}>
        {state.isDirty && (
          <Button
            type="button"
            variant="outline"
            disabled={state.saving || state.reloading}
            onClick={state.resetForm}
          >
            Descartar cambios
          </Button>
        )}
        <Button type="submit" disabled={state.saving || state.reloading || !state.isDirty}>
          {state.saving ? "Guardando…" : "Guardar cambios"}
        </Button>
      </div>
    </form>
  );
}

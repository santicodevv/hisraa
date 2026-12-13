"use client";

import { ProblemAlert } from "@/components/api/problem-alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SchoolFormField } from "@/features/school/components/school-form-field";
import type { InstitutionProfileDto } from "@/lib/api/types";
import { useSchoolProfile } from "../hooks/use-school-profile";
import { InstitutionLogoField } from "./institution-logo-field";
import styles from "./settings-overview.module.css";

interface SchoolProfileFormProps {
  initialProfile: InstitutionProfileDto;
  csrfToken: string;
}

export function SchoolProfileForm({ initialProfile, csrfToken }: SchoolProfileFormProps) {
  const state = useSchoolProfile({ initialProfile, csrfToken });
  const logoDisabled = Boolean(state.logoBusy) || state.saving || state.reloading;

  return (
    <form
      className={styles.profileForm}
      onSubmit={(event) => {
        event.preventDefault();
        void state.handleSubmit();
      }}
      noValidate
      aria-busy={state.saving || state.reloading || Boolean(state.logoBusy)}
    >
      {state.problem && <ProblemAlert problem={state.problem} />}

      <div className="grid gap-3">
        <InstitutionLogoField
          variant="full"
          title="Logo grande"
          description="Se muestra arriba en la barra lateral del portal."
          schoolName={state.profile.name}
          previewUrl={state.logoPreviewUrls.full}
          busy={state.logoBusy === "full"}
          disabled={logoDisabled}
          onUpload={(file) => void state.handleUploadLogo("full", file)}
          onDelete={() => void state.handleDeleteLogo("full")}
        />
        <InstitutionLogoField
          variant="compact"
          title="Logo del menú compacto"
          description="Se muestra cuando la barra lateral está contraída (solo íconos)."
          schoolName={state.profile.name}
          previewUrl={state.logoPreviewUrls.compact}
          busy={state.logoBusy === "compact"}
          disabled={logoDisabled}
          onUpload={(file) => void state.handleUploadLogo("compact", file)}
          onDelete={() => void state.handleDeleteLogo("compact")}
        />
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

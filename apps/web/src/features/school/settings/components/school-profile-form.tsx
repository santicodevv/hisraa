"use client";

import { ProblemAlert } from "@/components/api/problem-alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SchoolFormField } from "@/features/school/components/school-form-field";
import type { InstitutionProfileDto } from "@/lib/api/types";
import { useSchoolProfile } from "../hooks/use-school-profile";
import { InstitutionLogoField } from "./institution-logo-field";
import styles from "./settings.module.css";

interface SchoolProfileFormProps {
  initialProfile: InstitutionProfileDto;
  csrfToken: string;
}

export function SchoolProfileForm({ initialProfile, csrfToken }: SchoolProfileFormProps) {
  const state = useSchoolProfile({ initialProfile, csrfToken });
  const busy = state.saving || state.reloading;
  const logoDisabled = Boolean(state.logoBusy) || busy;

  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        void state.handleSubmit();
      }}
      noValidate
      aria-busy={busy || Boolean(state.logoBusy)}
    >
      {state.problem && <ProblemAlert problem={state.problem} />}

      <section className={styles.card} aria-label="Logo del colegio">
        <InstitutionLogoField
          variant="full"
          title={state.profile.name}
          description="El logo sale en el menú y en los boletines."
          schoolName={state.profile.name}
          previewUrl={state.logoPreviewUrls.full}
          busy={state.logoBusy === "full"}
          disabled={logoDisabled}
          onUpload={(file) => void state.handleUploadLogo("full", file)}
          onDelete={() => void state.handleDeleteLogo("full")}
        />
        <InstitutionLogoField
          variant="compact"
          title="Logo compacto"
          description="Se usa cuando el menú está contraído."
          schoolName={state.profile.name}
          previewUrl={state.logoPreviewUrls.compact}
          busy={state.logoBusy === "compact"}
          disabled={logoDisabled}
          onUpload={(file) => void state.handleUploadLogo("compact", file)}
          onDelete={() => void state.handleDeleteLogo("compact")}
        />
      </section>

      <section className={styles.card} aria-labelledby="settings-contact">
        <div className={styles.cardHead}>
          <div>
            <h2 id="settings-contact">Datos de contacto</h2>
            <p>El nombre y la dirección salen impresos en los boletines.</p>
          </div>
        </div>
        <div className={styles.fields}>
          <SchoolFormField
            id="school-profile-name"
            label="Nombre del colegio *"
            error={state.fieldErrors.name}
            className={styles.wide}
          >
            <Input
              id="school-profile-name"
              value={state.values.name}
              onChange={(event) => state.updateField("name", event.target.value)}
              maxLength={160}
              disabled={busy}
              aria-invalid={Boolean(state.fieldErrors.name)}
              aria-describedby={state.fieldErrors.name ? "school-profile-name-error" : undefined}
            />
          </SchoolFormField>
          <SchoolFormField
            id="school-profile-email"
            label="Correo"
            error={state.fieldErrors.contactEmail}
          >
            <Input
              id="school-profile-email"
              type="email"
              value={state.values.contactEmail}
              onChange={(event) => state.updateField("contactEmail", event.target.value)}
              placeholder="contacto@colegio.edu.do"
              maxLength={254}
              disabled={busy}
              aria-invalid={Boolean(state.fieldErrors.contactEmail)}
              aria-describedby={
                state.fieldErrors.contactEmail ? "school-profile-email-error" : undefined
              }
            />
          </SchoolFormField>
          <SchoolFormField
            id="school-profile-phone"
            label="Teléfono"
            error={state.fieldErrors.phone}
          >
            <Input
              id="school-profile-phone"
              type="tel"
              value={state.values.phone}
              onChange={(event) => state.updateField("phone", event.target.value)}
              placeholder="809-555-0100"
              maxLength={40}
              disabled={busy}
              aria-invalid={Boolean(state.fieldErrors.phone)}
              aria-describedby={state.fieldErrors.phone ? "school-profile-phone-error" : undefined}
            />
          </SchoolFormField>
          <SchoolFormField
            id="school-profile-address"
            label="Dirección"
            error={state.fieldErrors.address}
            className={styles.wide}
          >
            <Input
              id="school-profile-address"
              value={state.values.address}
              onChange={(event) => state.updateField("address", event.target.value)}
              placeholder="Calle, número, sector y ciudad"
              maxLength={300}
              disabled={busy}
              aria-invalid={Boolean(state.fieldErrors.address)}
              aria-describedby={
                state.fieldErrors.address ? "school-profile-address-error" : undefined
              }
            />
          </SchoolFormField>
        </div>
        <p className={styles.slug}>
          Identificador de acceso: <strong>{state.profile.slug}</strong>. No se puede modificar
          porque forma parte de la dirección web del colegio.
        </p>
      </section>

      <div className={styles.saveBar} data-visible={state.isDirty} aria-hidden={!state.isDirty}>
        <span role="status">{state.isDirty ? "Tienes cambios sin guardar" : ""}</span>
        <div className={styles.saveActions}>
          <Button variant="outline" disabled={busy || !state.isDirty} onClick={state.resetForm}>
            Descartar
          </Button>
          <Button type="submit" disabled={busy || !state.isDirty}>
            {state.saving ? "Guardando…" : "Guardar cambios"}
          </Button>
        </div>
      </div>
    </form>
  );
}

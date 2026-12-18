import { HeartPulse, Pencil, PhoneCall } from "lucide-react";
import { Input } from "@/components/ui/input";
import { ProblemAlert } from "@/components/api/problem-alert";
import { SchoolSidePanel } from "../../components/school-side-panel";
import { SchoolFormField } from "../../components/school-form-field";
import { BLOOD_TYPE_OPTIONS } from "../schemas/students-schemas";
import type { StudentHealthState } from "../hooks/use-student-health";
import styles from "./students.module.css";

export function StudentHealthCard({ state: h }: { state: StudentHealthState }) {
  const p = h.profile;
  const medicalItems = [
    {
      label: "Tipo de sangre",
      value: p?.bloodType || "No registrado",
      missing: !p?.bloodType,
      highlight: Boolean(p?.bloodType),
    },
    {
      label: "ARS / Seguro médico",
      value: p?.insuranceProvider
        ? p.insurancePolicyNumber
          ? `${p.insuranceProvider} · Póliza ${p.insurancePolicyNumber}`
          : p.insuranceProvider
        : "No registrado",
      missing: !p?.insuranceProvider,
    },
    {
      label: "Alergias",
      value: p?.allergies || "Ninguna registrada",
      missing: !p?.allergies,
    },
    {
      label: "Condiciones médicas",
      value: p?.medicalConditions || "Ninguna registrada",
      missing: !p?.medicalConditions,
    },
    {
      label: "Necesidades educativas especiales (NEAE)",
      value: p?.specialEducationalNeeds || "Ninguna registrada",
      missing: !p?.specialEducationalNeeds,
      wide: true,
    },
  ];

  const hasEmergency = Boolean(p?.emergencyContactName || p?.emergencyContactPhone);

  return (
    <>
      <section className={styles.profileCard} aria-label="Salud y emergencia">
        <header className={styles.profileCardHead}>
          <div className={styles.profileCardTitleGroup}>
            <span className={styles.profileCardIcon} data-tone="health" aria-hidden="true">
              <HeartPulse size={16} />
            </span>
            <div>
              <h2 className={styles.profileCardTitle}>Salud y emergencia</h2>
              <p className={styles.profileCardDesc}>
                Información médica básica, ARS y contacto prioritario ante emergencias.
              </p>
            </div>
          </div>
          {h.canManage && (
            <button
              type="button"
              className={styles.secondaryAction}
              disabled={h.isPending}
              onClick={h.openPanel}
            >
              <Pencil size={14} aria-hidden="true" />
              Editar salud y emergencia
            </button>
          )}
        </header>

        {h.problem && <ProblemAlert problem={h.problem} />}

        {h.loading ? (
          <p className={styles.profileCardDesc}>Cargando perfil de salud…</p>
        ) : (
          <div className={styles.healthBody}>
            <dl className={styles.detailGrid}>
              {medicalItems.map(({ label, value, missing, highlight, wide }) => (
                <div key={label} className={wide ? styles.detailItemWide : styles.detailItem}>
                  <dt>{label}</dt>
                  <dd data-missing={missing || undefined}>
                    {highlight ? <span className={styles.bloodBadge}>{value}</span> : value}
                  </dd>
                </div>
              ))}
            </dl>

            <div className={styles.emergencyBox} data-empty={!hasEmergency || undefined}>
              <span className={styles.emergencyIcon} aria-hidden="true">
                <PhoneCall size={16} />
              </span>
              <div className={styles.emergencyContent}>
                <span className={styles.emergencyLabel}>Contacto de emergencia</span>
                {hasEmergency ? (
                  <p className={styles.emergencyValue}>
                    <strong>{p?.emergencyContactName || "Contacto registrado"}</strong>
                    {p?.emergencyContactRelationship && (
                      <span> · {p.emergencyContactRelationship}</span>
                    )}
                    {p?.emergencyContactPhone && (
                      <span className={styles.emergencyPhone}> · {p.emergencyContactPhone}</span>
                    )}
                  </p>
                ) : (
                  <p className={styles.emergencyEmpty}>No registrado</p>
                )}
              </div>
            </div>
          </div>
        )}
      </section>
      {h.panelOpen && <StudentHealthPanel state={h} />}
    </>
  );
}

function StudentHealthPanel({ state: h }: { state: StudentHealthState }) {
  const errors = h.form.formState.errors;
  return (
    <SchoolSidePanel
      title="Salud y emergencia"
      subtitle="Ficha médica y contacto de emergencia"
      busy={h.isPending}
      onClose={h.closePanel}
      onExitAnimationReady={h.registerPanelExit}
      onSubmit={h.submit}
      submitLabel="Guardar salud"
    >
      <div className="grid grid-cols-2 gap-4">
        <SchoolFormField
          id="health-bloodType"
          label="Tipo de sangre"
          error={errors.bloodType?.message}
        >
          <select
            id="health-bloodType"
            className="border-school-border bg-school-surface text-school-ink h-10 w-full rounded-md border px-3 text-sm"
            disabled={h.isPending}
            {...h.form.register("bloodType")}
          >
            <option value="">Sin especificar</option>
            {BLOOD_TYPE_OPTIONS.map((blood) => (
              <option key={blood} value={blood}>
                {blood}
              </option>
            ))}
          </select>
        </SchoolFormField>
        <SchoolFormField
          id="health-insuranceProvider"
          label="ARS / Seguro médico"
          error={errors.insuranceProvider?.message}
        >
          <Input
            id="health-insuranceProvider"
            placeholder="ARS Humano, SeNaSa…"
            disabled={h.isPending}
            {...h.form.register("insuranceProvider")}
          />
        </SchoolFormField>
      </div>
      <SchoolFormField
        id="health-insurancePolicyNumber"
        label="Número de póliza / afiliado"
        error={errors.insurancePolicyNumber?.message}
      >
        <Input
          id="health-insurancePolicyNumber"
          placeholder="Número de póliza o NSS"
          disabled={h.isPending}
          {...h.form.register("insurancePolicyNumber")}
        />
      </SchoolFormField>
      <SchoolFormField id="health-allergies" label="Alergias" error={errors.allergies?.message}>
        <Input
          id="health-allergies"
          placeholder="Alimentos, medicamentos, látex…"
          disabled={h.isPending}
          {...h.form.register("allergies")}
        />
      </SchoolFormField>
      <SchoolFormField
        id="health-medicalConditions"
        label="Condiciones médicas"
        error={errors.medicalConditions?.message}
      >
        <Input
          id="health-medicalConditions"
          placeholder="Asma, diabetes, medicación habitual…"
          disabled={h.isPending}
          {...h.form.register("medicalConditions")}
        />
      </SchoolFormField>
      <SchoolFormField
        id="health-specialEducationalNeeds"
        label="Necesidades educativas especiales (NEAE)"
        error={errors.specialEducationalNeeds?.message}
      >
        <Input
          id="health-specialEducationalNeeds"
          placeholder="Apoyos pedagógicos o adaptaciones"
          disabled={h.isPending}
          {...h.form.register("specialEducationalNeeds")}
        />
      </SchoolFormField>
      <fieldset className="border-school-border space-y-4 border-t pt-4">
        <legend className="text-school-label text-school-secondary font-semibold">
          Contacto de emergencia
        </legend>
        <SchoolFormField
          id="health-emergencyContactName"
          label="Nombre completo"
          error={errors.emergencyContactName?.message}
        >
          <Input
            id="health-emergencyContactName"
            placeholder="Nombre y apellidos"
            disabled={h.isPending}
            {...h.form.register("emergencyContactName")}
          />
        </SchoolFormField>
        <div className="grid grid-cols-2 gap-4">
          <SchoolFormField
            id="health-emergencyContactRelationship"
            label="Parentesco"
            error={errors.emergencyContactRelationship?.message}
          >
            <Input
              id="health-emergencyContactRelationship"
              placeholder="Madre, Tía, Pediatra…"
              disabled={h.isPending}
              {...h.form.register("emergencyContactRelationship")}
            />
          </SchoolFormField>
          <SchoolFormField
            id="health-emergencyContactPhone"
            label="Teléfono"
            error={errors.emergencyContactPhone?.message}
          >
            <Input
              id="health-emergencyContactPhone"
              type="tel"
              placeholder="809-555-0000"
              disabled={h.isPending}
              {...h.form.register("emergencyContactPhone")}
            />
          </SchoolFormField>
        </div>
      </fieldset>
    </SchoolSidePanel>
  );
}

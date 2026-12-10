"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { SchoolFormField } from "@/features/school/components/school-form-field";
import { SchoolSidePanel } from "@/features/school/components/school-side-panel";
import type { MembersWorkspaceState } from "../hooks/use-members-workspace";
import styles from "./members.module.css";

interface InviteStaffPanelProps {
  state: MembersWorkspaceState;
}

export function InviteStaffPanel({ state }: InviteStaffPanelProps) {
  if (!state.inviteOpen) return null;

  const { valid, invalid } = state.parsedEmails;
  const emailHint =
    invalid.length > 0
      ? `Formato inválido: ${invalid.join(", ")}`
      : valid.length > 1
        ? `Se detectaron ${valid.length} correos válidos. Se enviará una invitación a cada uno.`
        : "Puedes pegar uno o varios correos separados por coma, espacio o salto de línea.";

  return (
    <SchoolSidePanel
      title="Invitar persona"
      subtitle="Envía invitaciones de acceso y elige los roles iniciales en el colegio."
      busy={state.inviteSubmitting}
      onClose={state.closeInvitePanel}
      onSubmit={(event) => {
        event.preventDefault();
        void state.submitInvitations();
      }}
      submitLabel={valid.length > 1 ? `Enviar ${valid.length} invitaciones` : "Enviar invitación"}
      submitDisabled={
        state.assignableRoles.length === 0 ||
        valid.length === 0 ||
        invalid.length > 0 ||
        state.inviteRoleIds.length === 0
      }
    >
      <SchoolFormField
        id="invite-emails"
        label="Correos electrónicos *"
        error={state.inviteError ?? undefined}
        hint={emailHint}
      >
        <textarea
          id="invite-emails"
          value={state.emailsInput}
          onChange={(event) => state.setEmailsInput(event.target.value)}
          placeholder={"docente@colegio.edu.do\ncoordinacion@colegio.edu.do"}
          disabled={state.inviteSubmitting}
          aria-invalid={Boolean(state.inviteError || invalid.length > 0)}
          aria-describedby={state.inviteError ? "invite-emails-error" : "invite-emails-hint"}
          className={styles.textarea}
          autoFocus
        />
      </SchoolFormField>

      <fieldset className="space-y-2.5" disabled={state.inviteSubmitting}>
        <legend className="text-school-button text-school-ink font-medium">
          Roles que se asignarán *
        </legend>

        {state.assignableRoles.length === 0 ? (
          <p className={styles.note}>No hay roles disponibles que tu cuenta pueda asignar.</p>
        ) : (
          <div className={styles.roleCards}>
            {state.assignableRoles.map((role) => {
              const selected = state.inviteRoleIds.includes(role.id);
              return (
                <label
                  key={role.id}
                  className={styles.roleCard}
                  data-selected={selected}
                  data-disabled={state.inviteSubmitting}
                >
                  <Checkbox
                    checked={selected}
                    disabled={state.inviteSubmitting}
                    onChange={() => state.toggleInviteRole(role.id)}
                    className="mt-0.5"
                  />
                  <span className={styles.roleCardText}>
                    <span className={styles.roleCardName}>{role.name}</span>
                    <span className={styles.roleCardDesc}>
                      {role.description?.trim() || "Rol institucional del colegio."}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        )}
      </fieldset>

      <p className={styles.note}>
        La invitación vence en 48 horas y solo puede utilizarse una vez.
      </p>

      {state.inviteResults.length > 0 && (
        <div className="space-y-2">
          <p className="text-school-small text-school-ink font-semibold">Resultado del envío</p>
          <ul className={styles.resultsList}>
            {state.inviteResults.map((result) => (
              <li
                key={result.email}
                className={`${styles.resultItem} ${result.ok ? styles.resultOk : styles.resultFail}`}
              >
                <span className="font-medium">{result.email}</span>
                <span>{result.ok ? "Invitación enviada." : result.error}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </SchoolSidePanel>
  );
}

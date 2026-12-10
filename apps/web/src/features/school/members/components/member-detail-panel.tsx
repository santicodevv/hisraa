"use client";

import { UserMinus } from "lucide-react";
import { MembershipStatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { SchoolSidePanel } from "@/features/school/components/school-side-panel";
import type { MembersWorkspaceState } from "../hooks/use-members-workspace";
import { getInitials, resolveMemberRoleNames } from "../schemas/members-schemas";
import styles from "./members.module.css";

interface MemberDetailPanelProps {
  state: MembersWorkspaceState;
}

export function MemberDetailPanel({ state }: MemberDetailPanelProps) {
  const member = state.selectedMember;
  if (!member) return null;

  const isActive = member.status === "Active";
  const canEdit = state.canManageMembers && isActive;
  const assignableIds = new Set(state.assignableRoles.map((role) => role.id));
  const currentRoleNames = resolveMemberRoleNames(member, state.roles);

  return (
    <SchoolSidePanel
      title={member.displayName}
      subtitle={member.email}
      busy={state.savingRoles}
      onClose={state.closeMemberDetail}
      onSubmit={(event) => {
        event.preventDefault();
        void state.saveMemberRoles();
      }}
      submitLabel="Guardar roles"
      hideSubmit={!canEdit}
      submitDisabled={state.editRoleIds.length === 0}
    >
      <div className={styles.memberHeader}>
        <span className={styles.avatar} aria-hidden="true">
          {getInitials(member.displayName)}
        </span>
        <div className="min-w-0 flex-1">
          <div className={styles.personName}>{member.displayName}</div>
          <div className={styles.personEmail}>{member.email}</div>
        </div>
        <MembershipStatusBadge status={member.status} />
      </div>

      <div className={styles.memberMetaGrid}>
        <div className={styles.memberMetaItem}>
          <span className={styles.memberMetaLabel}>Fecha de alta</span>
          <span className={styles.memberMetaValue}>
            {new Date(member.createdAt).toLocaleString("es-DO", {
              dateStyle: "medium",
              timeStyle: "short",
            })}
          </span>
        </div>
        <div className={styles.memberMetaItem}>
          <span className={styles.memberMetaLabel}>Estado</span>
          <span className={styles.memberMetaValue}>
            {isActive ? "Con acceso activo" : "Acceso retirado"}
          </span>
        </div>
      </div>

      {canEdit ? (
        <fieldset className="space-y-2.5" disabled={state.savingRoles}>
          <legend className="text-school-button text-school-ink font-medium">
            Roles asignados
          </legend>
          <div className={styles.roleCards}>
            {state.staffRoles.map((role) => {
              const selected = state.editRoleIds.includes(role.id);
              const unavailable = !selected && !assignableIds.has(role.id);
              const disabled = state.savingRoles || unavailable;

              return (
                <label
                  key={role.id}
                  className={styles.roleCard}
                  data-selected={selected}
                  data-disabled={disabled}
                >
                  <Checkbox
                    checked={selected}
                    disabled={disabled}
                    onChange={() => state.toggleMemberRole(role.id)}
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
          {state.rolesError && (
            <p role="alert" className="text-school-small text-school-error">
              {state.rolesError}
            </p>
          )}
        </fieldset>
      ) : (
        <div className="space-y-2">
          <span className="text-school-button text-school-ink block font-medium">
            Roles asignados
          </span>
          <div className={styles.rolesList}>
            {currentRoleNames.map((roleName) => (
              <Badge key={roleName} variant="secondary">
                {roleName}
              </Badge>
            ))}
          </div>
        </div>
      )}

      {canEdit && (
        <div className={styles.dangerZone}>
          <div>
            <p className="text-school-small text-school-ink font-semibold">Acceso al colegio</p>
            <p className="text-school-label text-school-secondary mt-0.5">
              Retirar el acceso impide que esta persona vuelva a entrar al portal del colegio.
            </p>
          </div>
          <div>
            <Button
              type="button"
              variant="outline"
              disabled={state.savingRoles}
              onClick={() => state.requestRevokeMember(member)}
              className="school:border-school-error school:text-school-error school:hover:bg-school-error-bg"
            >
              <UserMinus className="size-4" aria-hidden="true" />
              Quitar acceso
            </Button>
          </div>
        </div>
      )}
    </SchoolSidePanel>
  );
}

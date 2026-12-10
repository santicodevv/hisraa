"use client";

import { RefreshCw, UserPlus } from "lucide-react";
import { ProblemAlert } from "@/components/api/problem-alert";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import type {
  InstitutionStaffInvitationDto,
  MemberDto,
  ProblemDetails,
  RoleDto,
} from "@/lib/api/types";
import { useMembersWorkspace, type MembersWorkspaceTab } from "../hooks/use-members-workspace";
import { InvitationsDirectory } from "./invitations-directory";
import { InviteStaffPanel } from "./invite-staff-panel";
import { MemberConfirmDialog } from "./member-confirm-dialog";
import { MemberDetailPanel } from "./member-detail-panel";
import { MembersDirectory } from "./members-directory";
import styles from "./members.module.css";

interface MembersWorkspaceProps {
  initialMembers: MemberDto[];
  initialInvitations: InstitutionStaffInvitationDto[];
  initialRoles: RoleDto[];
  initialProblem: ProblemDetails | null;
  actorPermissions: string[];
  isAdmin: boolean;
  canReadMembers: boolean;
  canManageMembers: boolean;
  csrfToken: string;
}

export function MembersWorkspace({
  initialMembers,
  initialInvitations,
  initialRoles,
  initialProblem,
  actorPermissions,
  isAdmin,
  canReadMembers,
  canManageMembers,
  csrfToken,
}: MembersWorkspaceProps) {
  const state = useMembersWorkspace({
    initialMembers,
    initialInvitations,
    initialRoles,
    initialProblem,
    actorPermissions,
    isAdmin,
    canManageMembers,
    csrfToken,
  });

  if (!canReadMembers) {
    return (
      <div className={styles.workspace}>
        <header className={styles.header}>
          <div className={styles.headerText}>
            <h1 className="text-school-page">Usuarios</h1>
            <p className="text-school-body text-school-secondary mt-1.5">
              Administra las personas con acceso al colegio y las invitaciones pendientes.
            </p>
          </div>
        </header>
        <section className={styles.surface}>
          <div className={styles.emptyWrap}>
            <EmptyState
              variant="school"
              title="Sin permiso para consultar usuarios"
              description="Tu cuenta necesita permiso de lectura de usuarios para ver el equipo del colegio."
            />
          </div>
        </section>
      </div>
    );
  }

  const invitationsLabel =
    state.pendingInvitationsCount > 0
      ? `Invitaciones (${state.pendingInvitationsCount} ${state.pendingInvitationsCount === 1 ? "pendiente" : "pendientes"})`
      : "Invitaciones";

  return (
    <div className={styles.workspace} aria-busy={state.refreshing}>
      <header className={styles.header}>
        <div className={styles.headerText}>
          <h1 className="text-school-page">Usuarios</h1>
          <p className="text-school-body text-school-secondary mt-1.5">
            Administra las personas con acceso al colegio y las invitaciones pendientes.
          </p>
        </div>
        <div className={styles.headerActions}>
          <Button variant="outline" disabled={state.refreshing} onClick={state.refreshAll}>
            <RefreshCw className={state.refreshing ? "animate-spin" : ""} aria-hidden="true" />
            {state.refreshing ? "Actualizando…" : "Actualizar"}
          </Button>
          {canManageMembers && (
            <Button onClick={state.openInvitePanel}>
              <UserPlus aria-hidden="true" />
              Invitar persona
            </Button>
          )}
        </div>
      </header>

      {state.problem && <ProblemAlert problem={state.problem} />}

      {canManageMembers && (
        <div className={styles.toolbar}>
          <SegmentedControl
            name="members-tab"
            label="Secciones de usuarios"
            value={state.activeTab}
            onValueChange={(value) => state.setActiveTab(value as MembersWorkspaceTab)}
            options={[
              { value: "people", label: "Personas" },
              { value: "invitations", label: invitationsLabel },
            ]}
          />
        </div>
      )}

      {state.activeTab === "invitations" && canManageMembers ? (
        <InvitationsDirectory state={state} />
      ) : (
        <MembersDirectory state={state} />
      )}

      <InviteStaffPanel state={state} />
      <MemberDetailPanel state={state} />
      <MemberConfirmDialog state={state} />
    </div>
  );
}

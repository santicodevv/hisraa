"use client";

import { RotateCw, UserRoundX } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { MembersWorkspaceState } from "../hooks/use-members-workspace";
import { getInvitationStatusMeta } from "../schemas/members-schemas";
import { RowActionMenu, type RowActionMenuItem } from "./row-action-menu";
import styles from "./members.module.css";

interface InvitationsDirectoryProps {
  state: MembersWorkspaceState;
}

export function InvitationsDirectory({ state }: InvitationsDirectoryProps) {
  return (
    <section className={styles.surface} aria-label="Invitaciones del colegio">
      {state.invitations.length === 0 ? (
        <div className={styles.emptyWrap}>
          <EmptyState
            variant="school"
            title="No hay invitaciones registradas"
            description="Usa el botón «Invitar persona» para enviar accesos al equipo del colegio."
            action={<Button onClick={state.openInvitePanel}>Invitar persona</Button>}
          />
        </div>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Correo electrónico</th>
                <th>Roles</th>
                <th>Estado</th>
                <th>Vence</th>
                <th className={styles.actionsCell}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {state.invitations.map((item) => {
                const status = getInvitationStatusMeta(item);
                const isBusy = state.busyInvitationId === item.id;
                const menuItems: RowActionMenuItem[] = status.isPending
                  ? [
                      {
                        key: "resend",
                        label: "Reenviar invitación",
                        icon: <RotateCw className="size-4" aria-hidden="true" />,
                        disabled: isBusy,
                        onSelect: () => {
                          void state.handleResendInvitation(item);
                        },
                      },
                      {
                        key: "revoke",
                        label: "Revocar invitación",
                        icon: <UserRoundX className="size-4" aria-hidden="true" />,
                        danger: true,
                        disabled: isBusy,
                        onSelect: () => state.requestRevokeInvitation(item),
                      },
                    ]
                  : [];

                return (
                  <tr key={item.id} className={status.isMuted ? styles.mutedRow : undefined}>
                    <td>
                      <span className={styles.personName}>{item.email}</span>
                    </td>
                    <td>
                      <div className={styles.rolesList}>
                        {item.roleIds.map((roleId) => (
                          <Badge key={roleId} variant="secondary">
                            {state.roles.find((role) => role.id === roleId)?.name ?? "Rol"}
                          </Badge>
                        ))}
                      </div>
                    </td>
                    <td>
                      <Badge variant={status.variant}>{status.label}</Badge>
                    </td>
                    <td className={styles.dateCell}>
                      {new Date(item.expiresAtUtc).toLocaleString("es-DO", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </td>
                    <td className={styles.actionsCell}>
                      {menuItems.length > 0 ? (
                        <RowActionMenu
                          label={`Acciones para la invitación de ${item.email}`}
                          items={menuItems}
                          disabled={isBusy}
                        />
                      ) : (
                        <span className="text-school-muted">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

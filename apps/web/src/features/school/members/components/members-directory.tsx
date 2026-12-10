"use client";

import { Search, ShieldCheck, UserMinus } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { MembershipStatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import type { MembersWorkspaceState } from "../hooks/use-members-workspace";
import { getInitials, resolveMemberRoleNames } from "../schemas/members-schemas";
import { RowActionMenu, type RowActionMenuItem } from "./row-action-menu";
import styles from "./members.module.css";

interface MembersDirectoryProps {
  state: MembersWorkspaceState;
}

export function MembersDirectory({ state }: MembersDirectoryProps) {
  const roleFilterOptions = state.staffRoles.map((role) => ({
    value: role.id,
    label: role.name,
  }));

  return (
    <section className={styles.surface} aria-label="Personas del colegio">
      <div className={styles.filters}>
        <div className={styles.search}>
          <Search className={`${styles.searchIcon} size-4.5`} aria-hidden="true" />
          <Input
            type="search"
            value={state.search}
            onChange={(event) => state.setSearch(event.target.value)}
            placeholder="Buscar por nombre o correo…"
            aria-label="Buscar personas por nombre o correo"
          />
        </div>
        {roleFilterOptions.length > 0 && (
          <Select
            value={state.roleFilterId}
            onValueChange={state.setRoleFilterId}
            options={roleFilterOptions}
            allowEmpty
            placeholder="Todos los roles"
            aria-label="Filtrar por rol"
            className={styles.roleFilter}
          />
        )}
      </div>

      {state.filteredMembers.length === 0 ? (
        <div className={styles.emptyWrap}>
          <EmptyState
            variant="school"
            title={
              state.members.length === 0
                ? "Todavía no hay personas registradas"
                : "Sin resultados con estos filtros"
            }
            description={
              state.members.length === 0
                ? "Invita al personal del colegio para que puedan acceder con sus roles."
                : "Prueba con otro nombre, correo o selecciona todos los roles."
            }
          />
        </div>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Persona</th>
                <th>Roles</th>
                <th>Estado</th>
                <th>Fecha de alta</th>
                <th className={styles.actionsCell}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {state.filteredMembers.map((member) => {
                const roleNames = resolveMemberRoleNames(member, state.roles);
                const isActive = member.status === "Active";
                const menuItems: RowActionMenuItem[] = [
                  {
                    key: "detail",
                    label: state.canManageMembers && isActive ? "Cambiar roles" : "Ver detalle",
                    icon: <ShieldCheck className="size-4" aria-hidden="true" />,
                    onSelect: () => state.openMemberDetail(member),
                  },
                ];

                if (state.canManageMembers && isActive) {
                  menuItems.push({
                    key: "revoke",
                    label: "Quitar acceso",
                    icon: <UserMinus className="size-4" aria-hidden="true" />,
                    danger: true,
                    onSelect: () => state.requestRevokeMember(member),
                  });
                }

                return (
                  <tr
                    key={member.membershipId}
                    className={`${styles.clickableRow} ${!isActive ? styles.mutedRow : ""}`}
                    onClick={() => state.openMemberDetail(member)}
                  >
                    <td>
                      <div className={styles.personCell}>
                        <span className={styles.avatar} aria-hidden="true">
                          {getInitials(member.displayName)}
                        </span>
                        <div className="min-w-0">
                          <div className={styles.personName}>{member.displayName}</div>
                          <div className={styles.personEmail}>{member.email}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div className={styles.rolesList}>
                        {roleNames.map((roleName) => (
                          <Badge key={roleName} variant="secondary">
                            {roleName}
                          </Badge>
                        ))}
                      </div>
                    </td>
                    <td>
                      <MembershipStatusBadge status={member.status} />
                    </td>
                    <td className={styles.dateCell}>
                      {new Date(member.createdAt).toLocaleDateString("es-DO", {
                        dateStyle: "medium",
                      })}
                    </td>
                    <td className={styles.actionsCell}>
                      <RowActionMenu
                        label={`Acciones para ${member.displayName}`}
                        items={menuItems}
                      />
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

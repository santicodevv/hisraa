"use client";

import { Plus, RefreshCw } from "lucide-react";
import { ProblemAlert } from "@/components/api/problem-alert";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import type { PermissionDefinitionDto, ProblemDetails, RoleDto } from "@/lib/api/types";
import { useSchoolRoles } from "../hooks/use-school-roles";
import { RoleCard } from "./role-card";
import { RoleDeleteDialog } from "./role-delete-dialog";
import { RoleEditorPanel } from "./role-editor-panel";
import styles from "./roles.module.css";

interface RolesWorkspaceProps {
  initialRoles: RoleDto[];
  catalog: PermissionDefinitionDto[];
  actorPermissions: string[];
  initialProblem: ProblemDetails | null;
  csrfToken: string;
  canManageRoles: boolean;
}

export function RolesWorkspace({
  initialRoles,
  catalog,
  actorPermissions,
  initialProblem,
  csrfToken,
  canManageRoles,
}: RolesWorkspaceProps) {
  const state = useSchoolRoles({
    initialRoles,
    catalog,
    actorPermissions,
    initialProblem,
    csrfToken,
  });

  if (!canManageRoles) {
    return (
      <div className={styles.workspace}>
        <header className={styles.header}>
          <div className={styles.headerText}>
            <h1 className="text-school-page">Roles</h1>
            <p className="text-school-body text-school-secondary mt-1.5">
              Define qué tareas puede realizar cada perfil dentro del colegio.
            </p>
          </div>
        </header>
        <section className={styles.emptyCard}>
          <EmptyState
            variant="school"
            title="Sin permiso para administrar roles"
            description="Solo la administración del colegio con permiso de gestión de roles puede consultar o modificar esta sección."
          />
        </section>
      </div>
    );
  }

  return (
    <div className={styles.workspace} aria-busy={state.refreshing || state.saving}>
      <header className={styles.header}>
        <div className={styles.headerText}>
          <h1 className="text-school-page">Roles</h1>
          <p className="text-school-body text-school-secondary mt-1.5">
            Agrupa permisos por perfil y controla qué puede hacer cada persona en el colegio.
          </p>
        </div>
        <div className={styles.headerActions}>
          <Button variant="outline" disabled={state.refreshing} onClick={state.refreshRoles}>
            <RefreshCw className={state.refreshing ? "animate-spin" : ""} aria-hidden="true" />
            {state.refreshing ? "Actualizando…" : "Actualizar"}
          </Button>
          <Button onClick={() => state.openCreate()}>
            <Plus aria-hidden="true" />
            Nuevo rol
          </Button>
        </div>
      </header>

      {state.problem && <ProblemAlert problem={state.problem} />}

      {state.roles.length === 0 ? (
        <section className={styles.emptyCard}>
          <EmptyState
            variant="school"
            title={state.problem ? "No se pudieron cargar los roles" : "No hay roles disponibles"}
            description={
              state.problem
                ? "Vuelve a intentarlo para obtener los roles del colegio."
                : "Crea el primer rol personalizado para organizar los permisos del equipo."
            }
            action={
              state.problem ? (
                <Button variant="outline" onClick={state.refreshRoles}>
                  Reintentar
                </Button>
              ) : (
                <Button onClick={() => state.openCreate()}>Nuevo rol</Button>
              )
            }
          />
        </section>
      ) : (
        <div className={styles.grid}>
          {state.roles.map((role) => (
            <RoleCard
              key={role.id}
              role={role}
              catalog={state.catalog}
              onOpen={state.openEdit}
              onDuplicate={state.openCreate}
              onDelete={state.requestDelete}
            />
          ))}
        </div>
      )}

      {state.editorMode && (
        <RoleEditorPanel
          key={
            state.editorMode.kind === "edit"
              ? `edit-${state.editorMode.role.id}`
              : `create-${state.editorMode.sourceRole?.id ?? "blank"}`
          }
          state={state}
        />
      )}

      <RoleDeleteDialog
        role={state.roleToDelete}
        deleting={state.deleting}
        onCancel={state.cancelDelete}
        onConfirm={state.confirmDelete}
      />
    </div>
  );
}

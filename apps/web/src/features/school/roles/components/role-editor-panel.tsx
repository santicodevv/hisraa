"use client";

import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { SchoolFormField } from "@/features/school/components/school-form-field";
import { SchoolSidePanel } from "@/features/school/components/school-side-panel";
import type { SchoolRolesState } from "../hooks/use-school-roles";
import {
  formatPermissionsCount,
  isPermissionLocked,
  isPermissionUnavailable,
  TAB_VISIBILITY_GROUP_ID,
} from "../schemas/role-permissions";
import styles from "./roles.module.css";

interface RoleEditorPanelProps {
  state: SchoolRolesState;
}

export function RoleEditorPanel({ state }: RoleEditorPanelProps) {
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    for (const group of state.permissionGroups) {
      initial[group.id] = group.permissions.some((permission) =>
        state.selectedPermissions.includes(permission.code),
      );
    }
    // «Pestañas visibles» siempre empieza abierto: es lo primero que se revisa de un rol.
    initial[TAB_VISIBILITY_GROUP_ID] = true;
    if (Object.values(initial).every((v) => !v) && state.permissionGroups[0]) {
      initial[state.permissionGroups[0].id] = true;
    }
    return initial;
  });

  if (!state.editorMode) return null;

  const isCreate = state.editorMode.kind === "create";
  const editingRole = state.editingRole;

  const baseRoleOptions = state.roles.map((role) => ({
    value: role.id,
    label: role.name,
  }));

  function toggleGroupExpanded(groupId: string) {
    setExpandedGroups((current) => ({ ...current, [groupId]: !current[groupId] }));
  }

  return (
    <SchoolSidePanel
      title={isCreate ? "Nuevo rol" : (editingRole?.name ?? "Editar rol")}
      subtitle={
        isCreate
          ? "Define el nombre y los permisos que tendrá este rol en el colegio."
          : editingRole?.isSystem
            ? "Ajusta los permisos asignados a este rol predefinido."
            : "Edita los datos y permisos de este rol personalizado."
      }
      busy={state.saving}
      onClose={state.closeEditor}
      onSubmit={(event) => {
        event.preventDefault();
        void state.handleSave();
      }}
      submitLabel={isCreate ? "Crear rol" : "Guardar cambios"}
      className={styles.editorPanel}
    >
      {state.canEditMetadata ? (
        <>
          <SchoolFormField id="role-name" label="Nombre del rol *" error={state.fieldErrors.name}>
            <Input
              id="role-name"
              value={state.name}
              onChange={(event) => state.setName(event.target.value)}
              placeholder="Ej. Coordinador de primaria"
              maxLength={120}
              disabled={state.saving}
              aria-invalid={Boolean(state.fieldErrors.name)}
              aria-describedby={state.fieldErrors.name ? "role-name-error" : undefined}
              autoFocus={isCreate}
            />
          </SchoolFormField>

          <SchoolFormField
            id="role-description"
            label="Descripción"
            error={state.fieldErrors.description}
            hint="Explica brevemente qué tareas realiza una persona con este rol."
          >
            <textarea
              id="role-description"
              value={state.description}
              onChange={(event) => state.setDescription(event.target.value)}
              placeholder="Ej. Supervisa asistencia y revisa calificaciones del nivel primario."
              maxLength={500}
              disabled={state.saving}
              aria-invalid={Boolean(state.fieldErrors.description)}
              aria-describedby={
                state.fieldErrors.description ? "role-description-error" : "role-description-hint"
              }
              className={styles.textarea}
            />
          </SchoolFormField>

          {isCreate && baseRoleOptions.length > 0 && (
            <SchoolFormField
              id="role-base"
              label="Basar en un rol existente (opcional)"
              hint="Copia los permisos de otro rol como punto de partida."
            >
              <Select
                id="role-base"
                value={state.baseRoleId}
                onValueChange={state.handleBaseRoleChange}
                options={baseRoleOptions}
                allowEmpty
                placeholder="Empezar desde cero"
                aria-label="Basar en un rol existente"
                disabled={state.saving}
                className="w-full"
              />
            </SchoolFormField>
          )}
        </>
      ) : (
        editingRole && (
          <div className={styles.readonlyMeta}>
            <span className={styles.readonlyMetaName}>{editingRole.name}</span>
            {editingRole.description && (
              <span className={styles.readonlyMetaDesc}>{editingRole.description}</span>
            )}
            <span className={styles.readonlyMetaHint}>
              Los roles predefinidos conservan su nombre y descripción originales.
            </span>
          </div>
        )
      )}

      <p className={styles.notice}>
        Los cambios de permisos se aplican a todas las personas que tengan este rol en el colegio.
      </p>

      <div className={styles.groupsSection}>
        <div className={styles.groupsHeading}>
          <h3>Permisos por área</h3>
          <span>{formatPermissionsCount(state.selectedPermissions.length)} seleccionados</span>
        </div>

        {state.permissionGroups.map((group) => {
          const isOpen = Boolean(expandedGroups[group.id]);
          const selectedInGroup = group.permissions.filter(
            (permission) =>
              state.selectedPermissions.includes(permission.code) ||
              isPermissionLocked(permission.code, state.isAdminRole),
          ).length;

          const toggleableCodes = group.permissions
            .filter((permission) => {
              if (isPermissionLocked(permission.code, state.isAdminRole)) return false;
              const originallyAssigned = editingRole
                ? editingRole.permissions.includes(permission.code)
                : false;
              return !isPermissionUnavailable(
                permission.code,
                originallyAssigned,
                state.isAdminRole,
                state.actorPermissions,
              );
            })
            .map((permission) => permission.code);

          const allToggleableSelected =
            toggleableCodes.length > 0 &&
            toggleableCodes.every((code) => state.selectedPermissions.includes(code));

          return (
            <div key={group.id} className={styles.groupCard}>
              <div className={styles.groupHeader}>
                <button
                  type="button"
                  className={styles.groupToggleButton}
                  aria-expanded={isOpen}
                  onClick={() => toggleGroupExpanded(group.id)}
                >
                  <ChevronRight
                    className={styles.groupChevron}
                    data-open={isOpen}
                    aria-hidden="true"
                  />
                  <span className="truncate">{group.title}</span>
                </button>
                <span className={styles.groupCount}>
                  {selectedInGroup} de {group.permissions.length}
                </span>
                <Switch
                  aria-label={`Activar o desactivar todos los permisos de ${group.title}`}
                  checked={
                    allToggleableSelected ||
                    (toggleableCodes.length === 0 && selectedInGroup === group.permissions.length)
                  }
                  disabled={state.saving || toggleableCodes.length === 0}
                  onChange={(event) =>
                    state.toggleGroupPermissions(
                      group.permissions.map((p) => p.code),
                      event.target.checked,
                    )
                  }
                />
              </div>

              {isOpen && (
                <div className={styles.groupList}>
                  {group.permissions.map((permission) => {
                    const locked = isPermissionLocked(permission.code, state.isAdminRole);
                    const originallyAssigned = editingRole
                      ? editingRole.permissions.includes(permission.code)
                      : false;
                    const unavailable = isPermissionUnavailable(
                      permission.code,
                      originallyAssigned,
                      state.isAdminRole,
                      state.actorPermissions,
                    );
                    const checked = locked || state.selectedPermissions.includes(permission.code);
                    const disabled = state.saving || locked || unavailable;

                    return (
                      <label
                        key={permission.code}
                        className={styles.permissionRow}
                        data-disabled={disabled}
                      >
                        <Checkbox
                          checked={checked}
                          disabled={disabled}
                          onChange={() => state.togglePermission(permission.code)}
                          className="mt-0.5"
                        />
                        <span className={styles.permissionText}>
                          <span className={styles.permissionName}>{permission.name}</span>
                          {permission.description && (
                            <span className={styles.permissionDescription}>
                              {permission.description}
                            </span>
                          )}
                          {locked && (
                            <span className={styles.permissionNote}>
                              Obligatorio para el rol administrador.
                            </span>
                          )}
                          {unavailable && (
                            <span className={styles.permissionNote}>
                              Tu cuenta no tiene este permiso para delegarlo.
                            </span>
                          )}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </SchoolSidePanel>
  );
}

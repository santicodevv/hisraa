"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  createSchoolRole,
  deleteSchoolRole,
  fetchSchoolRoles,
  updateSchoolRole,
  updateSchoolRolePermissions,
} from "@/features/school/api/school-api";
import { useSchoolFeedback } from "@/features/school/hooks/use-school-feedback";
import type { PermissionDefinitionDto, ProblemDetails, RoleDto } from "@/lib/api/types";
import {
  extractHiddenPermissions,
  extractVisibleRolePermissions,
  filterVisibleRoles,
  groupVisiblePermissions,
  isPermissionLocked,
  isPermissionUnavailable,
  mergeVisibleAndHiddenPermissions,
  roleMetadataSchema,
} from "../schemas/role-permissions";

export type RoleEditorMode =
  { kind: "create"; sourceRole?: RoleDto } | { kind: "edit"; role: RoleDto };

interface UseSchoolRolesParams {
  initialRoles: RoleDto[];
  catalog: PermissionDefinitionDto[];
  actorPermissions: string[];
  initialProblem: ProblemDetails | null;
  csrfToken: string;
}

export function useSchoolRoles({
  initialRoles,
  catalog,
  actorPermissions,
  initialProblem,
  csrfToken,
}: UseSchoolRolesParams) {
  const router = useRouter();
  const [roles, setRoles] = useState<RoleDto[]>(initialRoles);
  const [problem, setProblem] = useState<ProblemDetails | null>(initialProblem);
  const [feedback, setFeedback] = useState<Parameters<typeof useSchoolFeedback>[0]>(null);
  useSchoolFeedback(feedback);

  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [editorMode, setEditorMode] = useState<RoleEditorMode | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [baseRoleId, setBaseRoleId] = useState("");
  const [selectedPermissions, setSelectedPermissions] = useState<string[]>([]);
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; description?: string }>({});

  const [roleToDelete, setRoleToDelete] = useState<RoleDto | null>(null);

  const visibleRoles = useMemo(() => filterVisibleRoles(roles), [roles]);
  const permissionGroups = useMemo(() => groupVisiblePermissions(catalog), [catalog]);

  const isEditMode = editorMode?.kind === "edit";
  const editingRole = editorMode?.kind === "edit" ? editorMode.role : null;
  const isAdminRole = editingRole?.code === "InstitutionAdmin";
  const canEditMetadata =
    editorMode?.kind === "create" || (editingRole ? !editingRole.isSystem : false);

  async function refreshRoles() {
    setRefreshing(true);
    setProblem(null);
    const result = await fetchSchoolRoles();
    setRefreshing(false);
    if (result.ok) {
      setRoles(result.data);
      router.refresh();
    } else {
      setProblem(result.problem);
    }
  }

  function openCreate(sourceRole?: RoleDto) {
    setFieldErrors({});
    setFeedback(null);
    if (sourceRole) {
      const visibleFromSource = extractVisibleRolePermissions(
        sourceRole.permissions,
        catalog,
      ).filter((code) => actorPermissions.includes(code));
      setName(`${sourceRole.name} (copia)`);
      setDescription(sourceRole.description ?? "");
      setBaseRoleId(sourceRole.id);
      setSelectedPermissions(visibleFromSource);
      setEditorMode({ kind: "create", sourceRole });
    } else {
      setName("");
      setDescription("");
      setBaseRoleId("");
      setSelectedPermissions([]);
      setEditorMode({ kind: "create" });
    }
  }

  function openEdit(role: RoleDto) {
    setFieldErrors({});
    setFeedback(null);
    setName(role.name);
    setDescription(role.description ?? "");
    setBaseRoleId("");
    setSelectedPermissions(extractVisibleRolePermissions(role.permissions, catalog));
    setEditorMode({ kind: "edit", role });
  }

  function closeEditor() {
    if (saving) return;
    setEditorMode(null);
    setFieldErrors({});
  }

  function handleBaseRoleChange(roleId: string) {
    setBaseRoleId(roleId);
    if (!roleId) {
      setSelectedPermissions([]);
      return;
    }
    const source = visibleRoles.find((role) => role.id === roleId);
    if (!source) return;
    const copied = extractVisibleRolePermissions(source.permissions, catalog).filter((code) =>
      actorPermissions.includes(code),
    );
    setSelectedPermissions(copied);
  }

  function togglePermission(code: string) {
    if (isPermissionLocked(code, isAdminRole)) return;
    const originallyAssigned = editingRole ? editingRole.permissions.includes(code) : false;
    if (isPermissionUnavailable(code, originallyAssigned, isAdminRole, actorPermissions)) return;

    setSelectedPermissions((current) =>
      current.includes(code) ? current.filter((item) => item !== code) : [...current, code],
    );
  }

  function toggleGroupPermissions(groupCodes: readonly string[], enable: boolean) {
    setSelectedPermissions((current) => {
      const next = new Set(current);
      for (const code of groupCodes) {
        if (isPermissionLocked(code, isAdminRole)) {
          next.add(code);
          continue;
        }
        const originallyAssigned = editingRole ? editingRole.permissions.includes(code) : false;
        if (isPermissionUnavailable(code, originallyAssigned, isAdminRole, actorPermissions)) {
          continue;
        }
        if (enable) {
          next.add(code);
        } else {
          next.delete(code);
        }
      }
      return Array.from(next);
    });
  }

  async function handleSave() {
    if (!editorMode) return;
    setFeedback(null);
    setFieldErrors({});

    if (canEditMetadata) {
      const parsed = roleMetadataSchema.safeParse({ name, description });
      if (!parsed.success) {
        const errors: { name?: string; description?: string } = {};
        for (const issue of parsed.error.issues) {
          if (issue.path[0] === "name" && !errors.name) errors.name = issue.message;
          if (issue.path[0] === "description" && !errors.description) {
            errors.description = issue.message;
          }
        }
        setFieldErrors(errors);
        return;
      }
    }

    setSaving(true);
    if (editorMode.kind === "create") {
      const parsed = roleMetadataSchema.parse({ name, description });
      const result = await createSchoolRole(
        {
          name: parsed.name,
          description: parsed.description,
          permissions: selectedPermissions,
        },
        csrfToken,
      );
      setSaving(false);

      if (!result.ok) {
        setFeedback({ tone: "error", ...result.problem, status: result.status });
        return;
      }

      setRoles((current) => [...current, result.data]);
      setEditorMode(null);
      setFeedback({ tone: "success", title: "Rol creado." });
      router.refresh();
      return;
    }

    const role = editorMode.role;
    if (!role.isSystem) {
      const parsed = roleMetadataSchema.parse({ name, description });
      const metadataChanged =
        parsed.name !== role.name || parsed.description !== (role.description ?? "");
      if (metadataChanged) {
        const updateMetaResult = await updateSchoolRole(
          role.id,
          { name: parsed.name, description: parsed.description },
          csrfToken,
        );
        if (!updateMetaResult.ok) {
          setSaving(false);
          setFeedback({
            tone: "error",
            ...updateMetaResult.problem,
            status: updateMetaResult.status,
          });
          return;
        }
      }
    }

    const hiddenPermissions = extractHiddenPermissions(role.permissions, catalog);
    const mergedPermissions = mergeVisibleAndHiddenPermissions(
      selectedPermissions,
      hiddenPermissions,
      isAdminRole,
    );

    const permResult = await updateSchoolRolePermissions(role.id, mergedPermissions, csrfToken);
    setSaving(false);

    if (!permResult.ok) {
      setFeedback({ tone: "error", ...permResult.problem, status: permResult.status });
      return;
    }

    const refreshed = await fetchSchoolRoles();
    if (refreshed.ok) {
      setRoles(refreshed.data);
    } else {
      setRoles((current) =>
        current.map((item) =>
          item.id === role.id
            ? {
                ...item,
                name: !role.isSystem ? name.trim() : item.name,
                description: !role.isSystem ? description.trim() : item.description,
                permissions: mergedPermissions,
              }
            : item,
        ),
      );
    }

    setEditorMode(null);
    setFeedback({ tone: "success", title: "Cambios del rol guardados." });
    router.refresh();
  }

  function requestDelete(role: RoleDto) {
    if (role.isSystem) return;
    setFeedback(null);
    setRoleToDelete(role);
  }

  function cancelDelete() {
    if (deleting) return;
    setRoleToDelete(null);
  }

  async function confirmDelete() {
    if (!roleToDelete) return;
    setDeleting(true);
    setFeedback(null);
    const result = await deleteSchoolRole(roleToDelete.id, csrfToken);
    setDeleting(false);

    if (!result.ok) {
      setRoleToDelete(null);
      setFeedback({ tone: "error", ...result.problem, status: result.status });
      return;
    }

    const deletedId = roleToDelete.id;
    setRoles((current) => current.filter((role) => role.id !== deletedId));
    setRoleToDelete(null);
    if (editingRole?.id === deletedId) {
      setEditorMode(null);
    }
    setFeedback({ tone: "success", title: "Rol eliminado." });
    router.refresh();
  }

  return {
    roles: visibleRoles,
    catalog,
    permissionGroups,
    actorPermissions,
    problem,
    refreshing,
    saving,
    deleting,
    editorMode,
    isEditMode,
    editingRole,
    isAdminRole,
    canEditMetadata,
    name,
    setName,
    description,
    setDescription,
    baseRoleId,
    handleBaseRoleChange,
    selectedPermissions,
    fieldErrors,
    roleToDelete,
    refreshRoles,
    openCreate,
    openEdit,
    closeEditor,
    togglePermission,
    toggleGroupPermissions,
    handleSave,
    requestDelete,
    cancelDelete,
    confirmDelete,
  };
}

export type SchoolRolesState = ReturnType<typeof useSchoolRoles>;

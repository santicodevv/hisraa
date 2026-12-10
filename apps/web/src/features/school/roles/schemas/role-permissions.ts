import { z } from "zod";
import type { PermissionDefinitionDto, RoleDto } from "@/lib/api/types";

export const HIDDEN_PERMISSION_MODULES = new Set(["SupportAccess", "Audit"]);

export const REQUIRED_ADMIN_PERMISSIONS = new Set([
  "institution.context.read",
  "institution.roles.read",
  "institution.roles.manage",
]);

export interface PermissionAreaDefinition {
  id: string;
  title: string;
  modules: readonly string[];
}

export const PERMISSION_AREA_DEFINITIONS: readonly PermissionAreaDefinition[] = [
  { id: "students", title: "Estudiantes y responsables", modules: ["Students"] },
  { id: "academic", title: "Organización académica", modules: ["Academic"] },
  { id: "enrollments", title: "Matrícula", modules: ["Enrollments"] },
  { id: "attendance", title: "Asistencia", modules: ["Attendance"] },
  { id: "grading", title: "Calificaciones", modules: ["Grading"] },
  { id: "report-cards", title: "Boletas", modules: ["ReportCards"] },
  { id: "documents", title: "Documentos y archivos", modules: ["Documents", "Files"] },
  { id: "authorization", title: "Usuarios y roles", modules: ["Authorization"] },
  { id: "tenants", title: "Colegio", modules: ["Tenants"] },
  { id: "integrations", title: "Importaciones", modules: ["Integrations"] },
  { id: "reports", title: "Reportes", modules: ["Reports"] },
];

export interface PermissionAreaGroup {
  id: string;
  title: string;
  permissions: PermissionDefinitionDto[];
}

export function isHiddenPermission(permission: Pick<PermissionDefinitionDto, "module">): boolean {
  return HIDDEN_PERMISSION_MODULES.has(permission.module);
}

export function groupVisiblePermissions(
  catalog: readonly PermissionDefinitionDto[],
): PermissionAreaGroup[] {
  const visible = catalog.filter((permission) => !isHiddenPermission(permission));
  const moduleToArea = new Map<string, PermissionAreaDefinition>();
  for (const area of PERMISSION_AREA_DEFINITIONS) {
    for (const mod of area.modules) {
      moduleToArea.set(mod, area);
    }
  }

  const buckets = new Map<string, PermissionAreaGroup>();
  for (const area of PERMISSION_AREA_DEFINITIONS) {
    buckets.set(area.id, { id: area.id, title: area.title, permissions: [] });
  }
  const fallback: PermissionAreaGroup = { id: "other", title: "Otros permisos", permissions: [] };

  for (const permission of visible) {
    const area = moduleToArea.get(permission.module);
    if (area) {
      buckets.get(area.id)!.permissions.push(permission);
    } else {
      fallback.permissions.push(permission);
    }
  }

  const groups = Array.from(buckets.values()).filter((group) => group.permissions.length > 0);
  if (fallback.permissions.length > 0) {
    groups.push(fallback);
  }
  return groups;
}

export function getVisiblePermissionCodes(
  catalog: readonly PermissionDefinitionDto[],
): Set<string> {
  return new Set(
    catalog.filter((permission) => !isHiddenPermission(permission)).map((p) => p.code),
  );
}

export function extractHiddenPermissions(
  rolePermissions: readonly string[],
  catalog: readonly PermissionDefinitionDto[],
): string[] {
  const visibleCodes = getVisiblePermissionCodes(catalog);
  return rolePermissions.filter((code) => !visibleCodes.has(code));
}

export function extractVisibleRolePermissions(
  rolePermissions: readonly string[],
  catalog: readonly PermissionDefinitionDto[],
): string[] {
  const visibleCodes = getVisiblePermissionCodes(catalog);
  return rolePermissions.filter((code) => visibleCodes.has(code));
}

export function countVisiblePermissions(
  rolePermissions: readonly string[],
  catalog: readonly PermissionDefinitionDto[],
): number {
  if (catalog.length === 0) return rolePermissions.length;
  return extractVisibleRolePermissions(rolePermissions, catalog).length;
}

export function mergeVisibleAndHiddenPermissions(
  selectedVisible: readonly string[],
  hiddenPermissions: readonly string[],
  isAdminRole: boolean,
): string[] {
  const merged = new Set<string>([...selectedVisible, ...hiddenPermissions]);
  if (isAdminRole) {
    for (const required of REQUIRED_ADMIN_PERMISSIONS) {
      merged.add(required);
    }
  }
  return Array.from(merged);
}

export function isPermissionLocked(code: string, isAdminRole: boolean): boolean {
  return isAdminRole && REQUIRED_ADMIN_PERMISSIONS.has(code);
}

export function isPermissionUnavailable(
  code: string,
  originallyAssigned: boolean,
  isAdminRole: boolean,
  actorPermissions: readonly string[],
): boolean {
  return !originallyAssigned && !isAdminRole && !actorPermissions.includes(code);
}

export function filterVisibleRoles(roles: readonly RoleDto[]): RoleDto[] {
  return roles.filter((role) => role.code !== "Guardian");
}

export function formatPeopleCount(count: number): string {
  return count === 1 ? "1 persona" : `${count} personas`;
}

export function formatPermissionsCount(count: number): string {
  return count === 1 ? "1 permiso" : `${count} permisos`;
}

export const roleMetadataSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "El nombre del rol debe tener al menos 2 caracteres.")
    .max(120, "El nombre del rol no puede superar 120 caracteres."),
  description: z.string().trim().max(500, "La descripción no puede superar 500 caracteres."),
});

export type RoleMetadataValues = z.infer<typeof roleMetadataSchema>;

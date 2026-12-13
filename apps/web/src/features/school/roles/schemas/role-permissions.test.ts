import { describe, expect, it } from "vitest";
import type { PermissionDefinitionDto, RoleDto } from "@/lib/api/types";
import {
  countVisiblePermissions,
  extractHiddenPermissions,
  filterVisibleRoles,
  groupVisiblePermissions,
  isPermissionLocked,
  isPermissionUnavailable,
  mergeVisibleAndHiddenPermissions,
  roleMetadataSchema,
} from "./role-permissions";

const sampleCatalog: PermissionDefinitionDto[] = [
  {
    code: "institution.students.read",
    name: "Consultar estudiantes",
    description: "Ver expedientes estudiantiles",
    module: "Students",
  },
  {
    code: "institution.academic.read",
    name: "Consultar estructura académica",
    description: "Ver años, grados y secciones",
    module: "Academic",
  },
  {
    code: "institution.documents.read",
    name: "Consultar documentos",
    description: "Ver archivos del colegio",
    module: "Documents",
  },
  {
    code: "institution.files.upload",
    name: "Subir archivos",
    description: "Cargar adjuntos",
    module: "Files",
  },
  {
    code: "institution.support-access.read",
    name: "Consultar soporte",
    description: "Ver solicitudes de soporte",
    module: "SupportAccess",
  },
  {
    code: "institution.audit.read",
    name: "Consultar auditoría",
    description: "Ver bitácora del colegio",
    module: "Audit",
  },
  {
    code: "institution.roles.manage",
    name: "Administrar roles",
    description: "Crear y editar roles",
    module: "Authorization",
  },
];

describe("agrupación y preservación de permisos de roles", () => {
  it("agrupa los permisos visibles por área en español y oculta SupportAccess y Audit", () => {
    const groups = groupVisiblePermissions(sampleCatalog);
    expect(groups.map((group) => group.title)).toEqual([
      "Pestañas visibles",
      "Organización académica",
      "Documentos y archivos",
      "Usuarios y roles",
    ]);
    expect(groups[0]?.permissions.map((p) => p.code)).toEqual(["institution.students.read"]);
    const documentsGroup = groups.find((group) => group.id === "documents");
    expect(documentsGroup?.permissions.map((p) => p.code)).toEqual([
      "institution.documents.read",
      "institution.files.upload",
    ]);
    const allCodes = groups.flatMap((g) => g.permissions.map((p) => p.code));
    expect(allCodes).not.toContain("institution.support-access.read");
    expect(allCodes).not.toContain("institution.audit.read");
  });

  it("extrae y preserva permisos ocultos al guardar un rol", () => {
    const rolePermissions = [
      "institution.students.read",
      "institution.support-access.read",
      "institution.audit.read",
    ];
    const hidden = extractHiddenPermissions(rolePermissions, sampleCatalog);
    expect(hidden).toEqual(["institution.support-access.read", "institution.audit.read"]);

    const merged = mergeVisibleAndHiddenPermissions(["institution.academic.read"], hidden, false);
    expect(merged).toEqual([
      "institution.academic.read",
      "institution.support-access.read",
      "institution.audit.read",
    ]);
  });

  it("mantiene bloqueados los permisos obligatorios en InstitutionAdmin al combinar", () => {
    expect(isPermissionLocked("institution.context.read", true)).toBe(true);
    expect(isPermissionLocked("institution.roles.read", true)).toBe(true);
    expect(isPermissionLocked("institution.roles.manage", true)).toBe(true);
    expect(isPermissionLocked("institution.roles.manage", false)).toBe(false);

    const merged = mergeVisibleAndHiddenPermissions(["institution.students.read"], [], true);
    expect(merged).toContain("institution.context.read");
    expect(merged).toContain("institution.roles.read");
    expect(merged).toContain("institution.roles.manage");
    expect(merged).toContain("institution.students.read");
  });

  it("deshabilita permisos que el actor no posee para roles que no son administrador", () => {
    expect(
      isPermissionUnavailable("institution.roles.manage", false, false, [
        "institution.students.read",
      ]),
    ).toBe(true);
    expect(
      isPermissionUnavailable("institution.roles.manage", true, false, [
        "institution.students.read",
      ]),
    ).toBe(false);
    expect(
      isPermissionUnavailable("institution.roles.manage", false, true, [
        "institution.students.read",
      ]),
    ).toBe(false);
  });

  it("oculta el rol Guardian y cuenta solo permisos visibles", () => {
    const roles: RoleDto[] = [
      {
        id: "1",
        code: "Teacher",
        name: "Docente",
        description: "Docente de aula",
        isSystem: true,
        permissions: ["institution.students.read", "institution.audit.read"],
        memberCount: 5,
      },
      {
        id: "2",
        code: "Guardian",
        name: "Responsable",
        description: "Acceso familiar",
        isSystem: true,
        permissions: [],
        memberCount: 20,
      },
    ];
    expect(filterVisibleRoles(roles).map((r) => r.code)).toEqual(["Teacher"]);
    expect(countVisiblePermissions(roles[0].permissions, sampleCatalog)).toBe(1);
  });

  it("valida nombre y descripción del rol", () => {
    expect(roleMetadataSchema.safeParse({ name: "A", description: "" }).success).toBe(false);
    expect(
      roleMetadataSchema.safeParse({
        name: "Coordinador de nivel",
        description: "Supervisa asistencia y calificaciones de su nivel.",
      }).success,
    ).toBe(true);
  });
});

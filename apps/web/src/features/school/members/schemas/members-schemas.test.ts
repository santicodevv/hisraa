import { describe, expect, it } from "vitest";
import type { MemberDto, RoleDto } from "@/lib/api/types";
import {
  filterMembers,
  getAssignableStaffRoles,
  getInvitationStatusMeta,
  parseMultiEmails,
  resolveMemberRoleNames,
} from "./members-schemas";

const rolesCatalog: RoleDto[] = [
  {
    id: "r-admin",
    code: "InstitutionAdmin",
    name: "Administrador",
    description: "Control total del colegio",
    isSystem: true,
    permissions: ["institution.members.manage", "institution.roles.manage"],
    memberCount: 1,
  },
  {
    id: "r-teacher",
    code: "Teacher",
    name: "Docente",
    description: "Asistencia y calificaciones",
    isSystem: true,
    permissions: ["institution.attendance.record"],
    memberCount: 5,
  },
  {
    id: "r-guardian",
    code: "Guardian",
    name: "Responsable",
    description: "Acceso familiar",
    isSystem: true,
    permissions: [],
    memberCount: 10,
  },
];

describe("esquemas y utilidades de usuarios del colegio", () => {
  it("separa, deduplica y valida múltiples correos por coma, espacio y salto de línea", () => {
    const result = parseMultiEmails(
      "Ana@colegio.edu.do, pedro@colegio.edu.do\nANA@colegio.edu.do; invalido  maria@colegio.edu.do",
    );
    expect(result.valid).toEqual([
      "ana@colegio.edu.do",
      "pedro@colegio.edu.do",
      "maria@colegio.edu.do",
    ]);
    expect(result.invalid).toEqual(["invalido"]);
  });

  it("resuelve nombres legibles de roles desde roleIds o códigos", () => {
    const memberWithIds = {
      roleIds: ["r-teacher"],
      roles: ["Teacher"],
    };
    expect(resolveMemberRoleNames(memberWithIds, rolesCatalog)).toEqual(["Docente"]);

    const memberWithCodesOnly = {
      roleIds: [],
      roles: ["InstitutionAdmin", "Teacher"],
    };
    expect(resolveMemberRoleNames(memberWithCodesOnly, rolesCatalog)).toEqual([
      "Administrador",
      "Docente",
    ]);
  });

  it("filtra miembros por búsqueda de nombre/correo y por rol", () => {
    const members: MemberDto[] = [
      {
        membershipId: "m1",
        userId: "u1",
        displayName: "Ana Pérez",
        email: "ana@colegio.edu.do",
        status: "Active",
        roles: ["Teacher"],
        roleIds: ["r-teacher"],
        createdAt: "2026-01-10T12:00:00Z",
      },
      {
        membershipId: "m2",
        userId: "u2",
        displayName: "Carlos Gómez",
        email: "carlos@colegio.edu.do",
        status: "Active",
        roles: ["InstitutionAdmin"],
        roleIds: ["r-admin"],
        createdAt: "2026-01-11T12:00:00Z",
      },
    ];

    expect(filterMembers(members, "carlos", "", rolesCatalog).map((m) => m.membershipId)).toEqual([
      "m2",
    ]);
    expect(
      filterMembers(members, "", "r-teacher", rolesCatalog).map((m) => m.membershipId),
    ).toEqual(["m1"]);
  });

  it("excluye el rol Guardian y respeta permisos del actor al listar roles asignables", () => {
    expect(
      getAssignableStaffRoles(rolesCatalog, ["institution.attendance.record"], false).map(
        (r) => r.code,
      ),
    ).toEqual(["Teacher"]);

    expect(getAssignableStaffRoles(rolesCatalog, [], true).map((r) => r.code)).toEqual([
      "InstitutionAdmin",
      "Teacher",
    ]);
  });

  it("clasifica invitaciones pendientes, aceptadas y expiradas correctamente", () => {
    const now = new Date("2026-12-08T12:00:00Z");
    expect(
      getInvitationStatusMeta(
        {
          acceptedAtUtc: null,
          revokedAtUtc: null,
          expiresAtUtc: "2026-12-10T12:00:00Z",
          deliveryStatus: "Sent",
        },
        now,
      ),
    ).toMatchObject({ label: "Enviada", isMuted: false, isPending: true });

    expect(
      getInvitationStatusMeta(
        {
          acceptedAtUtc: "2026-12-07T12:00:00Z",
          revokedAtUtc: null,
          expiresAtUtc: "2026-12-10T12:00:00Z",
          deliveryStatus: "Sent",
        },
        now,
      ),
    ).toMatchObject({ label: "Aceptada", isMuted: true, isPending: false });

    expect(
      getInvitationStatusMeta(
        {
          acceptedAtUtc: null,
          revokedAtUtc: null,
          expiresAtUtc: "2026-12-01T12:00:00Z",
          deliveryStatus: "Sent",
        },
        now,
      ),
    ).toMatchObject({ label: "Expirada", isMuted: true, isPending: false });
  });
});

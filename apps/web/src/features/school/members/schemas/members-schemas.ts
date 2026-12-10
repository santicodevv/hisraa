import { z } from "zod";
import type { InstitutionStaffInvitationDto, MemberDto, RoleDto } from "@/lib/api/types";

const singleEmailSchema = z
  .email("Introduce un correo electrónico válido.")
  .max(254, "El correo es demasiado largo.");

export interface ParsedMultiEmails {
  valid: string[];
  invalid: string[];
}

export function parseMultiEmails(raw: string): ParsedMultiEmails {
  const tokens = raw
    .split(/[\s,;]+/)
    .map((token) => token.trim())
    .filter(Boolean);

  const seen = new Set<string>();
  const valid: string[] = [];
  const invalid: string[] = [];

  for (const token of tokens) {
    const normalized = token.toLowerCase();
    if (seen.has(normalized)) continue;
    seen.add(normalized);

    if (singleEmailSchema.safeParse(normalized).success) {
      valid.push(normalized);
    } else {
      invalid.push(token);
    }
  }

  return { valid, invalid };
}

export function getStaffRoles(roles: readonly RoleDto[]): RoleDto[] {
  return roles.filter((role) => role.code !== "Guardian");
}

export function getAssignableStaffRoles(
  roles: readonly RoleDto[],
  actorPermissions: readonly string[],
  isAdmin: boolean,
): RoleDto[] {
  const staffRoles = getStaffRoles(roles);
  if (isAdmin) return staffRoles;
  return staffRoles.filter((role) =>
    role.permissions.every((permission) => actorPermissions.includes(permission)),
  );
}

export function resolveMemberRoleIds(
  member: Pick<MemberDto, "roleIds" | "roles">,
  rolesCatalog: readonly Pick<RoleDto, "id" | "code">[],
): string[] {
  if (member.roleIds && member.roleIds.length > 0) {
    return member.roleIds;
  }
  const byCode = new Map(rolesCatalog.map((role) => [role.code, role.id]));
  return member.roles.map((code) => byCode.get(code)).filter((id): id is string => Boolean(id));
}

export function resolveMemberRoleNames(
  member: Pick<MemberDto, "roleIds" | "roles">,
  rolesCatalog: readonly Pick<RoleDto, "id" | "code" | "name">[],
): string[] {
  const byId = new Map(rolesCatalog.map((role) => [role.id, role.name]));
  const byCode = new Map(rolesCatalog.map((role) => [role.code, role.name]));

  if (member.roleIds && member.roleIds.length > 0) {
    return member.roleIds.map((id, index) => {
      const nameById = byId.get(id);
      if (nameById) return nameById;
      const fallbackCode = member.roles[index];
      if (fallbackCode) return byCode.get(fallbackCode) ?? fallbackCode;
      return "Rol";
    });
  }

  return member.roles.map((code) => byCode.get(code) ?? code);
}

export function filterMembers(
  members: readonly MemberDto[],
  search: string,
  roleFilterId: string,
  rolesCatalog: readonly Pick<RoleDto, "id" | "code">[],
): MemberDto[] {
  const query = search.trim().toLocaleLowerCase("es");
  const filterRole = roleFilterId
    ? rolesCatalog.find((role) => role.id === roleFilterId)
    : undefined;

  return members.filter((member) => {
    if (query) {
      const matchesName = member.displayName.toLocaleLowerCase("es").includes(query);
      const matchesEmail = member.email.toLocaleLowerCase("es").includes(query);
      if (!matchesName && !matchesEmail) return false;
    }

    if (roleFilterId) {
      const hasRoleId = member.roleIds?.includes(roleFilterId);
      const hasRoleCode = filterRole ? member.roles.includes(filterRole.code) : false;
      if (!hasRoleId && !hasRoleCode) return false;
    }

    return true;
  });
}

export function isInvitationPending(
  item: Pick<InstitutionStaffInvitationDto, "acceptedAtUtc" | "revokedAtUtc" | "expiresAtUtc">,
  now: Date = new Date(),
): boolean {
  return !item.acceptedAtUtc && !item.revokedAtUtc && new Date(item.expiresAtUtc) > now;
}

export function getInvitationStatusMeta(
  item: Pick<
    InstitutionStaffInvitationDto,
    "acceptedAtUtc" | "revokedAtUtc" | "expiresAtUtc" | "deliveryStatus"
  >,
  now: Date = new Date(),
): {
  label: string;
  variant: "success" | "destructive" | "warning" | "secondary" | "default";
  isMuted: boolean;
  isPending: boolean;
} {
  if (item.acceptedAtUtc) {
    return { label: "Aceptada", variant: "success", isMuted: true, isPending: false };
  }
  if (item.revokedAtUtc) {
    return { label: "Revocada", variant: "destructive", isMuted: true, isPending: false };
  }
  if (new Date(item.expiresAtUtc) <= now) {
    return { label: "Expirada", variant: "warning", isMuted: true, isPending: false };
  }
  if (item.deliveryStatus === "Failed") {
    return { label: "Error de envío", variant: "destructive", isMuted: false, isPending: true };
  }
  if (item.deliveryStatus === "Sent") {
    return { label: "Enviada", variant: "success", isMuted: false, isPending: true };
  }
  return { label: "Pendiente", variant: "secondary", isMuted: false, isPending: true };
}

export function getInitials(displayName: string): string {
  const trimmed = displayName.trim();
  if (!trimmed) return "?";
  return trimmed
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toLocaleUpperCase("es");
}

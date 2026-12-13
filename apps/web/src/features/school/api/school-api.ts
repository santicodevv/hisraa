import { bffFetch } from "@/lib/api/bff-client";
import type {
  ApiResult,
  CreateInstitutionStaffInvitationRequest,
  CreateRoleRequest,
  InstitutionProfileDto,
  InstitutionStaffInvitationDto,
  MemberDto,
  PermissionDefinitionDto,
  RoleDto,
  SupportAccessGrantDto,
  UpdateInstitutionProfileRequest,
  UpdateMemberRolesRequest,
  UpdateRoleRequest,
} from "@/lib/api/types";

export type SupportGrantAction = "approve" | "reject" | "revoke";

export async function fetchSchoolMembers(): Promise<ApiResult<MemberDto[]>> {
  return bffFetch<MemberDto[]>("tenant/members");
}

export async function revokeSchoolMember(
  membershipId: string,
  csrfToken: string,
): Promise<ApiResult<void>> {
  return bffFetch<void>(`tenant/members/${encodeURIComponent(membershipId)}/revoke`, {
    method: "POST",
    csrfToken,
  });
}

export async function fetchSchoolSupportAccessGrants(): Promise<
  ApiResult<SupportAccessGrantDto[]>
> {
  return bffFetch<SupportAccessGrantDto[]>("tenant/support-access");
}

export async function executeSchoolSupportGrantAction(
  grantId: string,
  action: SupportGrantAction,
  csrfToken: string,
): Promise<ApiResult<void>> {
  return bffFetch<void>(`tenant/support-access/${encodeURIComponent(grantId)}/${action}`, {
    method: "POST",
    csrfToken,
  });
}

export async function fetchSchoolRoles(): Promise<ApiResult<RoleDto[]>> {
  return bffFetch<RoleDto[]>("tenant/roles");
}

export async function fetchStaffInvitations(): Promise<ApiResult<InstitutionStaffInvitationDto[]>> {
  return bffFetch<InstitutionStaffInvitationDto[]>("tenant/staff-invitations");
}

export async function createStaffInvitation(
  payload: CreateInstitutionStaffInvitationRequest,
  csrfToken: string,
): Promise<ApiResult<InstitutionStaffInvitationDto>> {
  return bffFetch<InstitutionStaffInvitationDto>("tenant/staff-invitations", {
    method: "POST",
    body: payload,
    csrfToken,
  });
}

export async function resendStaffInvitation(
  id: string,
  csrfToken: string,
): Promise<ApiResult<void>> {
  return bffFetch<void>(`tenant/staff-invitations/${encodeURIComponent(id)}/resend`, {
    method: "POST",
    csrfToken,
  });
}

export async function revokeStaffInvitation(
  id: string,
  csrfToken: string,
): Promise<ApiResult<void>> {
  return bffFetch<void>(`tenant/staff-invitations/${encodeURIComponent(id)}/revoke`, {
    method: "POST",
    csrfToken,
  });
}

export async function updateSchoolMemberRoles(
  membershipId: string,
  payload: UpdateMemberRolesRequest,
  csrfToken: string,
): Promise<ApiResult<void>> {
  return bffFetch<void>(`tenant/members/${encodeURIComponent(membershipId)}/roles`, {
    method: "PUT",
    body: payload,
    csrfToken,
  });
}

export async function fetchSchoolRolePermissionsCatalog(): Promise<
  ApiResult<PermissionDefinitionDto[]>
> {
  return bffFetch<PermissionDefinitionDto[]>("tenant/roles/permissions");
}

export async function createSchoolRole(
  payload: CreateRoleRequest,
  csrfToken: string,
): Promise<ApiResult<RoleDto>> {
  return bffFetch<RoleDto>("tenant/roles", {
    method: "POST",
    body: payload,
    csrfToken,
  });
}

export async function updateSchoolRole(
  roleId: string,
  payload: UpdateRoleRequest,
  csrfToken: string,
): Promise<ApiResult<void>> {
  return bffFetch<void>(`tenant/roles/${encodeURIComponent(roleId)}`, {
    method: "PUT",
    body: payload,
    csrfToken,
  });
}

export async function deleteSchoolRole(
  roleId: string,
  csrfToken: string,
): Promise<ApiResult<void>> {
  return bffFetch<void>(`tenant/roles/${encodeURIComponent(roleId)}`, {
    method: "DELETE",
    csrfToken,
  });
}

export function updateSchoolRolePermissions(
  roleId: string,
  permissions: string[],
  csrfToken: string,
) {
  return bffFetch<void>(`tenant/roles/${encodeURIComponent(roleId)}/permissions`, {
    method: "PUT",
    body: { permissions },
    csrfToken,
  });
}

export async function fetchInstitutionProfile(): Promise<ApiResult<InstitutionProfileDto>> {
  return bffFetch<InstitutionProfileDto>("tenant/settings/profile");
}

export async function updateInstitutionProfile(
  payload: UpdateInstitutionProfileRequest,
  csrfToken: string,
): Promise<ApiResult<InstitutionProfileDto>> {
  return bffFetch<InstitutionProfileDto>("tenant/settings/profile", {
    method: "PUT",
    body: payload,
    csrfToken,
  });
}

/** Logo grande (horizontal) o logo del menú compacto (cuadrado). */
export type InstitutionLogoVariant = "full" | "compact";

function institutionLogoPath(variant: InstitutionLogoVariant): string {
  return variant === "compact" ? "tenant/settings/logo/compact" : "tenant/settings/logo";
}

export function institutionLogoUrl(
  version?: number | string,
  variant: InstitutionLogoVariant = "full",
): string {
  const base = `/api/bff/${institutionLogoPath(variant)}`;
  return version ? `${base}?v=${encodeURIComponent(String(version))}` : base;
}

export async function uploadInstitutionLogo(
  file: File,
  csrfToken: string,
  variant: InstitutionLogoVariant = "full",
): Promise<ApiResult<InstitutionProfileDto>> {
  const formData = new FormData();
  formData.append("file", file, file.name);
  return bffFetch<InstitutionProfileDto>(institutionLogoPath(variant), {
    method: "POST",
    body: formData,
    csrfToken,
  });
}

export async function deleteInstitutionLogo(
  csrfToken: string,
  variant: InstitutionLogoVariant = "full",
): Promise<ApiResult<InstitutionProfileDto>> {
  return bffFetch<InstitutionProfileDto>(institutionLogoPath(variant), {
    method: "DELETE",
    csrfToken,
  });
}

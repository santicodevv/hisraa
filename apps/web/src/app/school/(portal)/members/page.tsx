import { SchoolPageAccess } from "@/components/school/school-page-access";
import { SchoolRouteBoundary } from "@/features/school/components/school-route-boundary";
import { MembersWorkspace } from "@/features/school/members/components/members-workspace";
import { getSchoolContext } from "@/features/school/server/school-context";
import { serverApiFetch } from "@/lib/api/server-api";
import type { InstitutionStaffInvitationDto, MemberDto, RoleDto } from "@/lib/api/types";

async function SchoolMembersPage() {
  const data = await getSchoolContext();
  const context = data.contextResult?.ok ? data.contextResult.data : null;

  const canReadMembers = Boolean(context?.permissions.includes("institution.members.read"));
  const canManageMembers = Boolean(context?.permissions.includes("institution.members.manage"));
  const canReadRoles = Boolean(
    context?.permissions.includes("institution.roles.read") || canManageMembers,
  );
  const isAdmin = Boolean(context?.roles.some((role) => role.code === "InstitutionAdmin"));

  const [membersResult, invitationsResult, rolesResult] =
    data.session && context && canReadMembers
      ? await Promise.all([
          serverApiFetch<MemberDto[]>("/api/tenant/members"),
          canManageMembers
            ? serverApiFetch<InstitutionStaffInvitationDto[]>("/api/tenant/staff-invitations")
            : Promise.resolve(null),
          canReadRoles ? serverApiFetch<RoleDto[]>("/api/tenant/roles") : Promise.resolve(null),
        ])
      : [null, null, null];

  const initialProblem =
    membersResult && !membersResult.ok
      ? membersResult.problem
      : invitationsResult && !invitationsResult.ok
        ? invitationsResult.problem
        : rolesResult && !rolesResult.ok && canManageMembers
          ? rolesResult.problem
          : null;

  return (
    <SchoolPageAccess {...data} activeTab="members" returnTo="/members">
      {data.session && context && (
        <MembersWorkspace
          initialMembers={membersResult?.ok ? membersResult.data : []}
          initialInvitations={invitationsResult?.ok ? invitationsResult.data : []}
          initialRoles={rolesResult?.ok ? rolesResult.data : []}
          initialProblem={initialProblem}
          actorPermissions={context.permissions}
          isAdmin={isAdmin}
          canReadMembers={canReadMembers}
          canManageMembers={canManageMembers}
          csrfToken={data.session.csrfToken}
        />
      )}
    </SchoolPageAccess>
  );
}

export default function Page() {
  return (
    <SchoolRouteBoundary>
      <SchoolMembersPage />
    </SchoolRouteBoundary>
  );
}

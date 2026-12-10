import { serverApiFetch } from "@/lib/api/server-api";
import type { PermissionDefinitionDto, RoleDto } from "@/lib/api/types";
import { SchoolPageAccess } from "@/components/school/school-page-access";
import { RolesWorkspace } from "../roles/components/roles-workspace";
import { getSchoolContext } from "./school-context";

export async function SchoolRolesPage() {
  const data = await getSchoolContext();
  const context = data.contextResult?.ok ? data.contextResult.data : null;

  const canManageRoles = Boolean(
    context?.roles.some((role) => role.code === "InstitutionAdmin") &&
    context.permissions.includes("institution.roles.manage"),
  );

  const [rolesResult, catalogResult] = canManageRoles
    ? await Promise.all([
        serverApiFetch<RoleDto[]>("/api/tenant/roles"),
        serverApiFetch<PermissionDefinitionDto[]>("/api/tenant/roles/permissions"),
      ])
    : [null, null];

  const initialProblem =
    rolesResult && !rolesResult.ok
      ? rolesResult.problem
      : catalogResult && !catalogResult.ok
        ? catalogResult.problem
        : null;

  return (
    <SchoolPageAccess {...data} activeTab="roles" returnTo="/roles">
      {context && data.session && (
        <RolesWorkspace
          initialRoles={rolesResult?.ok ? rolesResult.data : []}
          catalog={catalogResult?.ok ? catalogResult.data : []}
          actorPermissions={context.permissions}
          initialProblem={initialProblem}
          csrfToken={data.session.csrfToken}
          canManageRoles={canManageRoles}
        />
      )}
    </SchoolPageAccess>
  );
}

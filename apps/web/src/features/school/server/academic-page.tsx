import "server-only";
import {
  canReadModule,
  canWriteModule,
  isModuleHidden,
  type SchoolModuleCode,
} from "../modules/module-access";
import { TechnicalModuleProvider } from "../modules/technical-module-context";
import { TechnicalTracksWorkspace } from "../technical-tracks/components/technical-tracks-workspace";
import { getWorkingYear } from "./working-year";
import { schoolViewKey, getSchoolCapabilities, getSchoolContext } from "./school-context";
import { SchoolPageAccess } from "@/components/school/school-page-access";
import { AcademicWorkspace } from "@/features/school/academic/components/academic-workspace";
import { serverApiFetch } from "@/lib/api/server-api";
import type {
  AcademicStructureOverviewDto,
  EnrollmentsOverviewDto,
  MemberDto,
} from "@/lib/api/types";
const EMPTY_OVERVIEW: AcademicStructureOverviewDto = {
  academicYears: [],
  gradeLevels: [],
  sections: [],
  subjects: [],
  teacherAssignments: [],
};
export async function SchoolAcademicPage({ path = [] }: { path?: string[] } = {}) {
  const [context, working] = await Promise.all([getSchoolContext(), getWorkingYear()]);
  const { session, contextResult } = context;
  const capabilities = session && contextResult?.ok ? await getSchoolCapabilities() : null;
  const permission = (value: string) =>
    contextResult?.ok === true && contextResult.data.permissions.includes(value);
  const modules = capabilities?.ok ? capabilities.data.modules : null;
  const readable = (code: SchoolModuleCode) => !!modules && canReadModule(modules, code);
  const writable = (code: SchoolModuleCode) => !!modules && canWriteModule(modules, code);
  const canReadAcademic = permission("institution.academic.read") && readable("academic");
  const canManageAcademic = permission("institution.academic.manage") && writable("academic");
  const canReadMembers = permission("institution.members.read");
  const technicalHidden = isModuleHidden(modules, "technical");
  if (path[1] === "technical-tracks") {
    return (
      <SchoolPageAccess {...context} returnTo="/academic/technical-tracks" activeTab="academic">
        {session && contextResult?.ok ? (
          <TechnicalTracksWorkspace
            csrfToken={session.csrfToken}
            canRead={permission("institution.academic.grades.read") && readable("technical")}
            canManage={permission("institution.academic.manage") && writable("technical")}
            academicYearId={working.selectedYearId}
          />
        ) : null}
      </SchoolPageAccess>
    );
  }
  const canReadEnrollments = permission("institution.enrollments.read") && readable("enrollments");
  const [overviewResult, membersResult, capacitiesResult] = await Promise.all([
    canReadAcademic
      ? serverApiFetch<AcademicStructureOverviewDto>("/api/tenant/academic/overview")
      : Promise.resolve(null),
    canReadAcademic &&
    canReadMembers &&
    (path[1] === "assignments" || (canManageAcademic && ["grades", "sections"].includes(path[1])))
      ? serverApiFetch<MemberDto[]>("/api/tenant/members")
      : Promise.resolve(null),
    canReadAcademic && canReadEnrollments && (path[1] === "grades" || path[1] === "sections")
      ? serverApiFetch<EnrollmentsOverviewDto>("/api/tenant/enrollments/overview")
      : Promise.resolve(null),
  ]);
  const initialProblem =
    (capabilities && !capabilities.ok ? capabilities.problem : null) ??
    (overviewResult && !overviewResult.ok ? overviewResult.problem : null) ??
    (membersResult && !membersResult.ok ? membersResult.problem : null) ??
    (capacitiesResult && !capacitiesResult.ok ? capacitiesResult.problem : null);
  return (
    <SchoolPageAccess {...context} returnTo={"/" + path.join("/")} activeTab="academic">
      {session && contextResult?.ok ? (
        <TechnicalModuleProvider hidden={technicalHidden} writable={writable("technical")}>
          <AcademicWorkspace
            key={schoolViewKey(
              path,
              overviewResult,
              membersResult,
              capacitiesResult,
              capabilities,
              contextResult.data.permissions,
            )}
            path={path}
            initialOverview={overviewResult?.ok ? overviewResult.data : EMPTY_OVERVIEW}
            workingYearId={working.selectedYearId}
            initialProblem={initialProblem}
            members={
              membersResult?.ok
                ? membersResult.data.map(({ membershipId, displayName, status, roles }) => ({
                    membershipId,
                    displayName,
                    status,
                    roles,
                  }))
                : []
            }
            csrfToken={session.csrfToken}
            canReadAcademic={canReadAcademic}
            canManageAcademic={canManageAcademic}
            canReadMembers={canReadMembers}
            membersAvailable={membersResult?.ok === true}
            overviewAvailable={overviewResult?.ok === true}
            canReadEnrollments={canReadEnrollments}
            initialSectionCapacities={
              capacitiesResult?.ok
                ? capacitiesResult.data.sectionCapacities.map(
                    ({ sectionId, capacity, activeEnrollmentsCount }) => ({
                      sectionId,
                      capacity,
                      activeEnrollmentsCount,
                    }),
                  )
                : null
            }
          />
        </TechnicalModuleProvider>
      ) : null}
    </SchoolPageAccess>
  );
}

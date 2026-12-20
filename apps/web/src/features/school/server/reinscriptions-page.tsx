import "server-only";
import { canReadModule, canWriteModule, type SchoolModuleCode } from "../modules/module-access";
import { getWorkingYear } from "./working-year";
import { getSchoolCapabilities, getSchoolContext, schoolViewKey } from "./school-context";
import { SchoolPageAccess } from "@/components/school/school-page-access";
import type { DocumentRequirementDto } from "@/features/school/admissions/schemas/admission-schemas";
import { ReinscriptionsWorkspace } from "@/features/school/reinscriptions/components/reinscriptions-workspace";
import {
  pickWorkingYears,
  type ReinscriptionOverviewDto,
} from "@/features/school/reinscriptions/schemas/reinscription-schemas";
import { serverApiFetch } from "@/lib/api/server-api";
import type { AcademicStructureOverviewDto } from "@/lib/api/types";

export async function SchoolReinscriptionsPage() {
  const { session, contextResult, rawHost, slug } = await getSchoolContext();
  const capabilities = session && contextResult?.ok ? await getSchoolCapabilities() : null;
  const permissions = contextResult?.ok ? contextResult.data.permissions : [];
  const modules = capabilities?.ok ? capabilities.data.modules : null;
  // Reinscripciones, promoción y recuperaciones pertenecen al módulo de matrículas.
  const moduleAllows = (flag: "canRead" | "canWrite", code: SchoolModuleCode = "enrollments") =>
    Boolean(modules && (flag === "canRead" ? canReadModule : canWriteModule)(modules, code));
  const canRead = Boolean(
    contextResult?.ok &&
    permissions.includes("institution.students.read") &&
    moduleAllows("canRead"),
  );
  const canManage = Boolean(
    canRead && permissions.includes("institution.students.manage") && moduleAllows("canWrite"),
  );
  const canReadAcademic =
    canRead &&
    permissions.includes("institution.academic.read") &&
    moduleAllows("canRead", "academic");

  const academic =
    session && canReadAcademic
      ? await serverApiFetch<AcademicStructureOverviewDto>("/api/tenant/academic/overview")
      : null;
  const years = academic?.ok ? academic.data.academicYears : [];
  const working = await getWorkingYear();
  const { sourceId, targetId } = pickWorkingYears(years, working.selectedYearId);

  const [overview, requirements] =
    session && canRead
      ? await Promise.all([
          sourceId && targetId
            ? serverApiFetch<ReinscriptionOverviewDto>(
                `/api/tenant/reinscriptions?sourceAcademicYearId=${encodeURIComponent(sourceId)}&targetAcademicYearId=${encodeURIComponent(targetId)}`,
              )
            : Promise.resolve(null),
          serverApiFetch<DocumentRequirementDto[]>("/api/tenant/students/document-requirements"),
        ])
      : [null, null];

  const initialProblem =
    (capabilities && !capabilities.ok ? capabilities.problem : null) ??
    (academic && !academic.ok ? academic.problem : null) ??
    (overview && !overview.ok ? overview.problem : null);

  return (
    <SchoolPageAccess
      session={session}
      rawHost={rawHost}
      slug={slug}
      returnTo="/students/reinscriptions"
      activeTab="reinscriptions"
      contextResult={contextResult}
    >
      {session && contextResult?.ok ? (
        <ReinscriptionsWorkspace
          key={schoolViewKey(
            ["students", "reinscriptions"],
            overview?.ok ? overview.data : null,
            requirements?.ok ? requirements.data : null,
            capabilities,
            contextResult.data.permissions,
          )}
          initialOverview={overview?.ok ? overview.data : null}
          requirements={requirements?.ok ? requirements.data : []}
          academicYears={years}
          gradeLevels={academic?.ok ? academic.data.gradeLevels : []}
          initialProblem={initialProblem}
          csrfToken={session.csrfToken}
          canRead={canRead}
          canManage={canManage}
          reinscriptionsAvailable={overview?.ok === true}
        />
      ) : null}
    </SchoolPageAccess>
  );
}

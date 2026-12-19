import "server-only";
import { canReadModule, canWriteModule } from "../modules/module-access";
import { getSchoolCapabilities, getSchoolContext, schoolViewKey } from "./school-context";
import { SchoolPageAccess } from "@/components/school/school-page-access";
import { AdmissionsWorkspace } from "@/features/school/admissions/components/admissions-workspace";
import type {
  AdmissionApplicationDto,
  DocumentRequirementDto,
} from "@/features/school/admissions/schemas/admission-schemas";
import { serverApiFetch } from "@/lib/api/server-api";
import type { AcademicStructureOverviewDto } from "@/lib/api/types";

export async function SchoolAdmissionsPage() {
  const { session, contextResult, rawHost, slug } = await getSchoolContext();
  const capabilities = session && contextResult?.ok ? await getSchoolCapabilities() : null;
  const modules = capabilities?.ok ? capabilities.data.modules : null;
  const moduleAllows = (flag: "canRead" | "canWrite") =>
    Boolean(modules && (flag === "canRead" ? canReadModule : canWriteModule)(modules, "students"));
  const canRead = Boolean(
    contextResult?.ok &&
    contextResult.data.permissions.includes("institution.students.read") &&
    moduleAllows("canRead"),
  );
  const canManage = Boolean(
    canRead &&
    contextResult?.ok &&
    contextResult.data.permissions.includes("institution.students.manage") &&
    moduleAllows("canWrite"),
  );

  const [admissions, requirements, academic] =
    session && contextResult?.ok && canRead
      ? await Promise.all([
          serverApiFetch<AdmissionApplicationDto[]>("/api/tenant/admissions"),
          serverApiFetch<DocumentRequirementDto[]>("/api/tenant/students/document-requirements"),
          canManage
            ? serverApiFetch<AcademicStructureOverviewDto>("/api/tenant/academic/overview")
            : Promise.resolve(null),
        ])
      : [null, null, null];

  const initialProblem =
    (capabilities && !capabilities.ok ? capabilities.problem : null) ??
    (admissions && !admissions.ok ? admissions.problem : null) ??
    (academic && !academic.ok ? academic.problem : null);

  return (
    <SchoolPageAccess
      session={session}
      rawHost={rawHost}
      slug={slug}
      returnTo="/students/admissions"
      activeTab="admissions"
      contextResult={contextResult}
    >
      {session && contextResult?.ok ? (
        <AdmissionsWorkspace
          key={schoolViewKey(
            ["students", "admissions"],
            admissions?.ok ? admissions.data : null,
            requirements?.ok ? requirements.data : null,
            capabilities,
            contextResult.data.permissions,
          )}
          initialAdmissions={admissions?.ok ? admissions.data : []}
          requirements={requirements?.ok ? requirements.data : []}
          academicYears={academic?.ok ? academic.data.academicYears : []}
          gradeLevels={academic?.ok ? academic.data.gradeLevels : []}
          initialProblem={initialProblem}
          csrfToken={session.csrfToken}
          canRead={canRead}
          canManage={canManage}
          admissionsAvailable={admissions?.ok === true}
        />
      ) : null}
    </SchoolPageAccess>
  );
}

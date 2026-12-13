import "server-only";
import { SchoolPageAccess } from "@/components/school/school-page-access";
import { EnrollmentsWorkspace } from "../enrollments/components/enrollments-workspace";
import { getSchoolContext, getSchoolCapabilities, schoolViewKey } from "./school-context";
import { serverApiFetch } from "@/lib/api/server-api";
import type { AcademicStructureOverviewDto, EnrollmentsOverviewDto } from "@/lib/api/types";
import { pickDefaultYears } from "../reinscriptions/schemas/reinscription-schemas";
import type { PlacementOverviewDto } from "../enrollments/schemas/placement-schemas";
import type {
  EnrollmentProblem,
  EnrollmentsWorkspaceData,
} from "../enrollments/schemas/enrollment-types";

export async function SchoolEnrollmentsPage() {
  const context = await getSchoolContext();
  const permissions = context.contextResult?.ok ? context.contextResult.data.permissions : [];
  const capabilities =
    context.session && context.contextResult?.ok ? await getSchoolCapabilities() : null;
  const allowed = (permission: string, module: string, write = false) =>
    permissions.includes(permission) &&
    capabilities?.ok === true &&
    capabilities.data.modules.some(
      (item) => item.code === module && (write ? item.canWrite : item.canRead),
    );
  const canReadEnrollments = allowed("institution.enrollments.read", "enrollments");
  const canManageEnrollments = allowed("institution.enrollments.manage", "enrollments", true);
  const canReadStudents = allowed("institution.students.read", "students");
  const canReadAcademic = allowed("institution.academic.read", "academic");
  const [enrollments, academic] = await Promise.all([
    canReadEnrollments
      ? serverApiFetch<EnrollmentsOverviewDto>("/api/tenant/enrollments/overview")
      : Promise.resolve(null),
    canReadEnrollments && canReadAcademic
      ? serverApiFetch<AcademicStructureOverviewDto>("/api/tenant/academic/overview")
      : Promise.resolve(null),
  ]);
  // Año por defecto: el abierto más reciente; sin estructura académica, el de las secciones.
  const sectionCapacities = enrollments?.ok ? enrollments.data.sectionCapacities : [];
  const defaultYearId = academic?.ok
    ? pickDefaultYears(academic.data.academicYears).targetId
    : (sectionCapacities.find((item) => !item.isAcademicYearClosed)?.academicYearId ??
      sectionCapacities[0]?.academicYearId ??
      "");
  const placements =
    canReadEnrollments && defaultYearId
      ? await serverApiFetch<PlacementOverviewDto>(
          `/api/tenant/placements?academicYearId=${encodeURIComponent(defaultYearId)}`,
        )
      : null;
  const problems: EnrollmentProblem[] = [];
  if (capabilities && !capabilities.ok)
    problems.push({ source: "capabilities", problem: capabilities.problem });
  if (enrollments && !enrollments.ok)
    problems.push({ source: "enrollments", problem: enrollments.problem });
  if (academic && !academic.ok) problems.push({ source: "academic", problem: academic.problem });
  if (placements && !placements.ok)
    problems.push({ source: "placements", problem: placements.problem });
  const data: EnrollmentsWorkspaceData = {
    years: academic?.ok
      ? academic.data.academicYears.map(({ id, code, isClosed }) => ({ id, code, isClosed }))
      : null,
    placements: placements?.ok ? placements.data : null,
    overview: enrollments?.ok
      ? {
          enrollments: enrollments.data.enrollments.map(
            ({
              id,
              studentId,
              studentCode,
              studentFullName,
              academicYearId,
              sectionId,
              status,
              enrolledAtUtc,
            }) => ({
              id,
              studentId,
              studentCode,
              studentFullName,
              academicYearId,
              sectionId,
              status,
              enrolledAtUtc,
            }),
          ),
          sectionCapacities: enrollments.data.sectionCapacities.map(
            ({
              sectionId,
              academicYearId,
              academicYearCode,
              isAcademicYearClosed,
              gradeLevelName,
              sectionCode,
              shift,
              capacity,
              activeEnrollmentsCount,
              availableSeats,
            }) => ({
              sectionId,
              academicYearId,
              academicYearCode,
              isAcademicYearClosed,
              gradeLevelName,
              sectionCode,
              shift,
              capacity,
              activeEnrollmentsCount,
              availableSeats,
            }),
          ),
        }
      : null,
    problems,
    canReadEnrollments,
    canManageEnrollments,
    canReadStudents,
    csrfToken: context.session?.csrfToken ?? "",
  };
  return (
    <SchoolPageAccess {...context} returnTo="/enrollments" activeTab="enrollments">
      {context.session && context.contextResult?.ok && (
        <EnrollmentsWorkspace key={schoolViewKey(["enrollments"], data)} data={data} />
      )}
    </SchoolPageAccess>
  );
}

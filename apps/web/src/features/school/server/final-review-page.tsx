import "server-only";
import { canReadModule } from "../modules/module-access";
import { SchoolPageAccess } from "@/components/school/school-page-access";
import { serverApiFetch } from "@/lib/api/server-api";
import { getSchoolCapabilities, getSchoolContext, schoolViewKey } from "./school-context";
import { FinalReviewWorkspace } from "../report-cards/components/final-review-workspace";
import type {
  FinalReviewWorkspaceDto,
  TutoredSectionDto,
} from "../report-cards/schemas/final-review-types";

export async function SchoolFinalReviewPage({
  sectionId = null,
  page = 1,
}: { sectionId?: string | null; page?: number } = {}) {
  const context = await getSchoolContext();
  const authenticated = Boolean(context.session && context.contextResult?.ok);
  const capabilities = authenticated ? await getSchoolCapabilities() : null;
  const canRead = Boolean(
    context.contextResult?.ok &&
    context.contextResult.data.permissions.includes("institution.report-cards.read") &&
    capabilities?.ok &&
    canReadModule(capabilities.data.modules, "reportcards"),
  );
  const [sections, workspace] = await Promise.all([
    canRead
      ? serverApiFetch<TutoredSectionDto[]>("/api/tenant/report-cards/tutored-sections")
      : Promise.resolve(null),
    canRead && sectionId
      ? serverApiFetch<FinalReviewWorkspaceDto>(
          `/api/tenant/report-cards/final-review?${new URLSearchParams({ sectionId })}`,
        )
      : Promise.resolve(null),
  ]);
  const data = {
    sectionId,
    page,
    sections: sections?.ok ? sections.data : null,
    workspace: workspace?.ok ? workspace.data : null,
    canRead,
    csrfToken: context.session?.csrfToken ?? "",
    initialProblem:
      capabilities && !capabilities.ok
        ? capabilities.problem
        : sections && !sections.ok
          ? { ...sections.problem, status: sections.status }
          : workspace && !workspace.ok
            ? { ...workspace.problem, status: workspace.status }
            : null,
  };
  return (
    <SchoolPageAccess
      {...context}
      returnTo={sectionId ? `/report-cards/${sectionId}` : "/report-cards"}
      activeTab="report-cards"
    >
      {authenticated && (
        <FinalReviewWorkspace
          key={schoolViewKey(["report-cards", sectionId ?? ""], data)}
          data={data}
        />
      )}
    </SchoolPageAccess>
  );
}

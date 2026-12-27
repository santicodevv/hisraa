import "server-only";
import { SchoolPageAccess } from "@/components/school/school-page-access";
import { EmptyState } from "@/components/shared/empty-state";
import { ProblemAlert } from "@/components/api/problem-alert";
import { serverApiFetch } from "@/lib/api/server-api";
import { canReadModule } from "../modules/module-access";
import {
  reportCardSectionPath,
  reportCardSectionsPath,
} from "../report-cards/api/report-cards-api";
import { ReportCardListWorkspace } from "../report-cards/components/report-card-list-workspace";
import { ReportCardSectionWorkspace } from "../report-cards/components/report-card-section-workspace";
import {
  REPORT_CARDS_HREF,
  reportCardHref,
  type ReportCardSectionListDto,
  type ReportCardSectionWorkspaceDto,
} from "../report-cards/schemas/report-card-schemas";
import { getSchoolCapabilities, getSchoolContext, schoolViewKey } from "./school-context";
import { getWorkingYear } from "./working-year";

export async function SchoolReportCardsPage({
  sectionId = null,
  period,
}: { sectionId?: string | null; period?: string } = {}) {
  const context = await getSchoolContext();
  const { session, contextResult } = context;
  const authenticated = !!session && contextResult?.ok === true;
  const capabilities = authenticated ? await getSchoolCapabilities() : null;
  const canRead =
    authenticated &&
    contextResult.data.permissions.includes("institution.report-cards.read") &&
    !!capabilities?.ok &&
    canReadModule(capabilities.data.modules, "reportcards");
  const section =
    canRead && sectionId
      ? await serverApiFetch<ReportCardSectionWorkspaceDto>(reportCardSectionPath(sectionId))
      : null;
  const list =
    canRead && !sectionId
      ? await serverApiFetch<ReportCardSectionListDto>(
          reportCardSectionsPath((await getWorkingYear()).selectedYearId),
        )
      : null;
  const failed = [capabilities, section, list].find((item) => item && !item.ok);
  const problem = failed && !failed.ok ? { ...failed.problem, status: failed.status } : null;
  return (
    <SchoolPageAccess
      {...context}
      returnTo={sectionId ? reportCardHref(sectionId) : REPORT_CARDS_HREF}
      activeTab="report-cards"
    >
      {authenticated &&
        (section?.ok ? (
          <ReportCardSectionWorkspace
            key={schoolViewKey(["report-cards", section.data.sectionId], section)}
            workspace={section.data}
            requestedPeriod={period}
            csrfToken={session.csrfToken}
          />
        ) : sectionId && canRead ? (
          <div className="space-y-4">
            {problem && <ProblemAlert problem={problem} />}
            <EmptyState
              variant="school"
              title="No encontramos esta sección"
              description="Puede que no exista o que no tengas acceso a sus boletines."
            />
          </div>
        ) : (
          <ReportCardListWorkspace
            key={schoolViewKey(["report-cards"], list)}
            list={list?.ok ? list.data : null}
            problem={problem}
            canRead={canRead || !!problem}
          />
        ))}
    </SchoolPageAccess>
  );
}

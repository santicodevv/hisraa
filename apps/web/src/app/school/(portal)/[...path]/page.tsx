import { SchoolRouteBoundary } from "@/features/school/components/school-route-boundary";
import { notFound } from "next/navigation";
import { SchoolStudentsPage } from "@/features/school/server/students-page";
import { SchoolAdmissionsPage } from "@/features/school/server/admissions-page";
import { SchoolReinscriptionsPage } from "@/features/school/server/reinscriptions-page";
import { SchoolCoursesPage } from "@/features/school/server/courses-page";
import { SchoolTechnicalClassPage } from "@/features/school/server/technical-class-page";
import { SchoolPendingExamsPage } from "@/features/school/server/pending-exams-page";
import { SchoolAcademicPage } from "@/features/school/server/academic-page";
import { SchoolEvaluationsPage } from "@/features/school/server/evaluations-page";
import { SchoolFinalReviewPage } from "@/features/school/server/final-review-page";
import { SchoolSettingsPage } from "@/features/school/server/settings-page";
type RouteProps = {
  params: Promise<{ path: string[] }>;
  searchParams?: Promise<{
    date?: string | string[];
    page?: string | string[];
    section?: string | string[];
    tab?: string | string[];
    subject?: string | string[];
  }>;
};
async function SchoolRouteContent({ params, searchParams }: RouteProps) {
  const { path } = await params;
  const [area, view, action] = path;
  if (area === "students" && view === "admissions" && path.length === 2)
    return <SchoolAdmissionsPage />;
  if (area === "students" && view === "reinscriptions" && path.length === 2)
    return <SchoolReinscriptionsPage />;
  if (area === "students" && path.length === 2) return <SchoolStudentsPage path={path} />;
  if (area === "guardians" && (path.length === 1 || (view === "new" && path.length === 2)))
    return <SchoolStudentsPage path={path} />;
  if (area === "academic" && view === "courses" && path.length === 2) return <SchoolCoursesPage />;
  if (area === "academic" && view === "pending-exams" && path.length === 2)
    return <SchoolPendingExamsPage />;
  if (
    area === "academic" &&
    view === "courses" &&
    path.length === 3 &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(action ?? "")
  ) {
    const search = await searchParams;
    return (
      <SchoolCoursesPage
        sectionId={action}
        tab={typeof search?.tab === "string" ? search.tab : undefined}
        subject={typeof search?.subject === "string" ? search.subject : undefined}
      />
    );
  }
  if (
    area === "academic" &&
    view === "courses" &&
    action === "technical" &&
    path.length === 4 &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(path[3])
  ) {
    const search = await searchParams;
    return (
      <SchoolTechnicalClassPage
        assignmentId={path[3]}
        tab={typeof search?.tab === "string" ? search.tab : undefined}
      />
    );
  }
  if (
    area === "academic" &&
    ["years", "grades", "sections", "subjects", "assignments", "technical-tracks"].includes(view) &&
    (path.length === 2 || (action === "new" && path.length === 3))
  )
    return <SchoolAcademicPage path={path} />;
  if (
    area === "report-cards" &&
    (path.length === 1 ||
      (path.length === 2 &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(view)))
  ) {
    const search = await searchParams;
    const requestedPage = Number(search?.page);
    const page = Number.isFinite(requestedPage) ? Math.max(1, Math.floor(requestedPage)) : 1;
    return <SchoolFinalReviewPage sectionId={view ?? null} page={page} />;
  }
  if (
    area === "settings" &&
    view === "policies" &&
    (path.length === 2 || (action === "new" && path.length === 3))
  )
    return <SchoolEvaluationsPage path={path} />;
  if ((area === "settings" || area === "moodle") && path.length === 1) {
    const search = await searchParams;
    return (
      <SchoolSettingsPage
        moodle={area === "moodle"}
        section={typeof search?.section === "string" ? search.section : undefined}
      />
    );
  }
  notFound();
}

export default function Page(props: RouteProps) {
  return (
    <SchoolRouteBoundary>
      <SchoolRouteContent {...props} />
    </SchoolRouteBoundary>
  );
}

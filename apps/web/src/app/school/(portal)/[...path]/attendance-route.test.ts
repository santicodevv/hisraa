import { describe, expect, it, vi } from "vitest";
import Page from "./page";
import { SchoolEvaluationsPage } from "@/features/school/server/evaluations-page";
import { SchoolGradingPage } from "@/features/school/server/grading-page";
import { SchoolFinalReviewPage } from "@/features/school/server/final-review-page";

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("route-not-found");
  },
}));
vi.mock("@/features/school/components/school-route-boundary", () => ({
  SchoolRouteBoundary: () => null,
}));
vi.mock("@/features/school/server/evaluations-page", () => ({ SchoolEvaluationsPage: () => null }));
vi.mock("@/features/school/server/grading-page", () => ({ SchoolGradingPage: () => null }));
vi.mock("@/features/school/server/final-review-page", () => ({
  SchoolFinalReviewPage: () => null,
}));
vi.mock("@/features/school/server/admissions-page", () => ({ SchoolAdmissionsPage: () => null }));
vi.mock("@/features/school/server/reinscriptions-page", () => ({
  SchoolReinscriptionsPage: () => null,
}));
vi.mock("@/features/school/server/students-page", () => ({ SchoolStudentsPage: () => null }));
vi.mock("@/features/school/server/courses-page", () => ({ SchoolCoursesPage: () => null }));
vi.mock("@/features/school/server/academic-page", () => ({ SchoolAcademicPage: () => null }));
vi.mock("@/features/school/server/settings-page", () => ({ SchoolSettingsPage: () => null }));

async function route(path: string[], date?: string) {
  const props = { params: Promise.resolve({ path }), searchParams: Promise.resolve({ date }) };
  const boundary = Page(props);
  const content = boundary.props.children;
  return content.type(content.props);
}
describe("rutas de asistencia retiradas del menú", () => {
  it("la pantalla independiente de asistencia ya no existe", async () => {
    await expect(route(["attendance"])).rejects.toThrow("route-not-found");
    await expect(route(["attendance", "0195b3c4-1111-7000-8000-000000000001"])).rejects.toThrow(
      "route-not-found",
    );
  });
  it.each(["grading", "report-cards"])("mantiene la ruta existente %s", async (area) => {
    expect((await route([area])).type).toBe(
      area === "grading" ? SchoolGradingPage : SchoolFinalReviewPage,
    );
  });
  it("separa detalle de materia, revisión final y administración de políticas", async () => {
    const id = "0195b3c4-1111-7000-8000-000000000001";
    expect((await route(["grading", id])).props.assignmentId).toBe(id);
    expect((await route(["report-cards", id])).props.sectionId).toBe(id);
    expect((await route(["settings", "policies"])).type).toBe(SchoolEvaluationsPage);
    await expect(route(["grading", "not-an-assignment"])).rejects.toThrow("route-not-found");
    await expect(route(["report-cards", id, "extra"])).rejects.toThrow("route-not-found");
  });
});

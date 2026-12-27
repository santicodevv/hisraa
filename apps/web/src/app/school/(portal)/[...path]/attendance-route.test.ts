import { describe, expect, it, vi } from "vitest";
import Page from "./page";
import { SchoolEvaluationsPage } from "@/features/school/server/evaluations-page";
import { SchoolCoursesPage } from "@/features/school/server/courses-page";
import { SchoolTechnicalClassPage } from "@/features/school/server/technical-class-page";
import { SchoolReportCardsPage } from "@/features/school/server/report-cards-page";

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("route-not-found");
  },
}));
vi.mock("@/features/school/components/school-route-boundary", () => ({
  SchoolRouteBoundary: () => null,
}));
vi.mock("@/features/school/server/evaluations-page", () => ({ SchoolEvaluationsPage: () => null }));
vi.mock("@/features/school/server/report-cards-page", () => ({
  SchoolReportCardsPage: () => null,
}));
vi.mock("@/features/school/server/admissions-page", () => ({ SchoolAdmissionsPage: () => null }));
vi.mock("@/features/school/server/reinscriptions-page", () => ({
  SchoolReinscriptionsPage: () => null,
}));
vi.mock("@/features/school/server/students-page", () => ({ SchoolStudentsPage: () => null }));
vi.mock("@/features/school/server/courses-page", () => ({ SchoolCoursesPage: () => null }));
vi.mock("@/features/school/server/technical-class-page", () => ({
  SchoolTechnicalClassPage: () => null,
}));
vi.mock("@/features/school/server/pending-exams-page", () => ({
  SchoolPendingExamsPage: () => null,
}));
vi.mock("@/features/school/server/academic-page", () => ({ SchoolAcademicPage: () => null }));
vi.mock("@/features/school/server/settings-page", () => ({ SchoolSettingsPage: () => null }));

async function route(path: string[], search: Record<string, string> = {}) {
  const props = { params: Promise.resolve({ path }), searchParams: Promise.resolve(search) };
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
  it("la pantalla independiente de calificaciones ya no existe", async () => {
    const id = "0195b3c4-1111-7000-8000-000000000001";
    await expect(route(["grading"])).rejects.toThrow("route-not-found");
    await expect(route(["grading", id])).rejects.toThrow("route-not-found");
  });
  it("la clase técnica se abre por su asignación docente", async () => {
    const id = "0195b3c4-1111-7000-8000-000000000001";
    const element = await route(["academic", "courses", "technical", id], { tab: "attendance" });
    expect(element.type).toBe(SchoolTechnicalClassPage);
    expect(element.props).toEqual({ assignmentId: id, tab: "attendance" });
    await expect(route(["academic", "courses", "technical", "otra"])).rejects.toThrow();
    await expect(route(["academic", "courses", "technical"])).rejects.toThrow();
  });
  it("abre los boletines", async () => {
    expect((await route(["report-cards"])).type).toBe(SchoolReportCardsPage);
  });
  it("el detalle del curso recibe pestaña y materia de la URL; el período no", async () => {
    const id = "0195b3c4-1111-7000-8000-000000000001";
    const element = await route(["academic", "courses", id], {
      tab: "grading",
      subject: "t2",
    });
    expect(element.type).toBe(SchoolCoursesPage);
    expect(element.props).toMatchObject({ sectionId: id, tab: "grading", subject: "t2" });
    expect(element.props).not.toHaveProperty("period");
  });
  it("separa revisión final y administración de políticas", async () => {
    const id = "0195b3c4-1111-7000-8000-000000000001";
    const section = await route(["report-cards", id], { period: "P2" });
    expect(section.props).toEqual({ sectionId: id, period: "P2" });
    expect((await route(["settings", "policies"])).type).toBe(SchoolEvaluationsPage);
    await expect(route(["report-cards", id, "extra"])).rejects.toThrow("route-not-found");
  });
});

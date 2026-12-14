import type { ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SchoolFinalReviewPage } from "./final-review-page";
import { finalData, finalWorkspace } from "../report-cards/tests/final-review-test-data";
const mocks = vi.hoisted(() => ({ context: vi.fn(), capabilities: vi.fn(), api: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("./school-context", () => ({
  getSchoolContext: mocks.context,
  getSchoolCapabilities: mocks.capabilities,
  schoolViewKey: () => "test-view",
}));
vi.mock("@/lib/api/server-api", () => ({ serverApiFetch: mocks.api }));
vi.mock("@/components/school/school-page-access", () => ({ SchoolPageAccess: () => null }));
vi.mock("../report-cards/components/final-review-workspace", () => ({
  FinalReviewWorkspace: () => null,
}));
function context(permissions = ["institution.report-cards.read"]) {
  return {
    session: { csrfToken: "csrf" },
    contextResult: { ok: true, data: { permissions } },
    rawHost: "colegio-a.localhost:3000",
    slug: "colegio-a",
  };
}
function data(
  page: ReactElement<{
    children: ReactElement<{ data: { canRead: boolean } }> | false;
  }>,
) {
  if (!page.props.children) throw new Error("Falta la vista autenticada");
  return page.props.children.props.data;
}
beforeEach(() => {
  vi.clearAllMocks();
  mocks.context.mockResolvedValue(context());
  mocks.capabilities.mockResolvedValue({
    ok: true,
    data: { modules: [{ code: "reportcards", canRead: true }] },
  });
  mocks.api.mockImplementation(async (path: string) => ({
    ok: true,
    data: path.includes("tutored-sections") ? finalData().sections : finalWorkspace(),
  }));
});
describe("carga inicial de la revisión final autorizada", () => {
  it("no consulta servicios sin sesión ni contexto institucional válido", async () => {
    mocks.context.mockResolvedValue({ ...context(), session: null, contextResult: null });
    await SchoolFinalReviewPage();
    expect(mocks.api).not.toHaveBeenCalled();
    expect(mocks.capabilities).not.toHaveBeenCalled();
  });
  it("exige permiso y módulo de lectura sin usar el catálogo académico como autorización", async () => {
    mocks.context.mockResolvedValue(context(["institution.academic.read"]));
    expect(data(await SchoolFinalReviewPage()).canRead).toBe(false);
    expect(mocks.api).not.toHaveBeenCalled();
  });
  it("las finales consultan secciones tuteladas y revisión por sección sin endpoint legacy", async () => {
    await SchoolFinalReviewPage({ sectionId: "section" });
    expect(mocks.api).toHaveBeenCalledWith("/api/tenant/report-cards/tutored-sections");
    expect(mocks.api).toHaveBeenCalledWith(
      "/api/tenant/report-cards/final-review?sectionId=section",
    );
    expect(mocks.api).not.toHaveBeenCalledWith("/api/tenant/report-cards");
  });
});

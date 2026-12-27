import type { ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { sectionWorkspace } from "../report-cards/tests/report-card-test-data";
import { SchoolReportCardsPage } from "./report-cards-page";
const mocks = vi.hoisted(() => ({ context: vi.fn(), capabilities: vi.fn(), api: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("./school-context", () => ({
  getSchoolContext: mocks.context,
  getSchoolCapabilities: mocks.capabilities,
  schoolViewKey: () => "test-view",
}));
vi.mock("./working-year", () => ({
  getWorkingYear: async () => ({ selectedYearId: "year-1" }),
}));
vi.mock("@/lib/api/server-api", () => ({ serverApiFetch: mocks.api }));
vi.mock("@/components/school/school-page-access", () => ({ SchoolPageAccess: () => null }));
vi.mock("../report-cards/components/report-card-list-workspace", () => ({
  ReportCardListWorkspace: () => null,
}));
vi.mock("../report-cards/components/report-card-section-workspace", () => ({
  ReportCardSectionWorkspace: () => null,
}));
const context = (permissions = ["institution.report-cards.read"]) => ({
  session: { csrfToken: "csrf" },
  contextResult: { ok: true, data: { permissions } },
  rawHost: "colegio-a.localhost:3000",
  slug: "colegio-a",
});
const view = (page: ReactElement<{ children: ReactElement<Record<string, unknown>> }>) =>
  page.props.children.props;
beforeEach(() => {
  vi.clearAllMocks();
  mocks.context.mockResolvedValue(context());
  mocks.capabilities.mockResolvedValue({
    ok: true,
    data: { modules: [{ code: "reportcards", canRead: true }] },
  });
  mocks.api.mockResolvedValue({ ok: true, data: sectionWorkspace() });
});
describe("carga inicial de boletines", () => {
  it("no consulta servicios sin sesión", async () => {
    mocks.context.mockResolvedValue({ ...context(), session: null, contextResult: null });
    await SchoolReportCardsPage();
    expect(mocks.api).not.toHaveBeenCalled();
    expect(mocks.capabilities).not.toHaveBeenCalled();
  });
  it("exige permiso y módulo de lectura", async () => {
    mocks.context.mockResolvedValue(context(["institution.academic.read"]));
    expect(view(await SchoolReportCardsPage()).canRead).toBe(false);
    mocks.context.mockResolvedValue(context());
    mocks.capabilities.mockResolvedValue({
      ok: true,
      data: { modules: [{ code: "reportcards", canRead: false }] },
    });
    expect(view(await SchoolReportCardsPage()).canRead).toBe(false);
    expect(mocks.api).not.toHaveBeenCalled();
  });
  it("la lista usa el año de trabajo y el detalle solo su sección", async () => {
    await SchoolReportCardsPage();
    expect(mocks.api).toHaveBeenLastCalledWith(
      "/api/tenant/report-cards/sections?academicYearId=year-1",
    );
    const props = view(await SchoolReportCardsPage({ sectionId: "s1", period: "P2" }));
    expect(mocks.api).toHaveBeenLastCalledWith("/api/tenant/report-cards/sections/s1");
    expect(props).toMatchObject({ requestedPeriod: "P2", csrfToken: "csrf" });
  });
});

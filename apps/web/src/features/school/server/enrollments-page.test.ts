import { randomUUID } from "node:crypto";
import type { ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SchoolEnrollmentsPage } from "./enrollments-page";

const mocks = vi.hoisted(() => ({ context: vi.fn(), capabilities: vi.fn(), api: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("./school-context", () => ({
  getSchoolContext: mocks.context,
  getSchoolCapabilities: mocks.capabilities,
  schoolViewKey: () => "vista-de-prueba",
}));
vi.mock("@/lib/api/server-api", () => ({ serverApiFetch: mocks.api }));
vi.mock("@/components/school/school-page-access", () => ({ SchoolPageAccess: () => null }));
vi.mock("@/features/school/enrollments/components/enrollments-workspace", () => ({
  EnrollmentsWorkspace: () => null,
}));
const permissions = [
  "institution.enrollments.read",
  "institution.enrollments.manage",
  "institution.students.read",
  "institution.academic.read",
];
const year = {
  id: randomUUID(),
  code: "QA-YEAR",
  name: "Año de prueba",
  startDate: "2026-08-01",
  endDate: "2027-06-30",
  isClosed: false,
};
const enrollment = {
  id: randomUUID(),
  studentId: randomUUID(),
  studentCode: "QA-CODE",
  studentFullName: "Persona de prueba",
  academicYearId: year.id,
  sectionId: randomUUID(),
  status: "Active",
  enrolledAtUtc: "2026-11-25T00:00:00Z",
  sigerdExternalId: null,
  shift: "Morning",
};
const overview = { enrollments: [enrollment], sectionCapacities: [] };
const placements = {
  academicYearId: year.id,
  academicYearCode: year.code,
  isClosed: false,
  placedCount: 0,
  candidates: [],
  sections: [],
};
function context(permitted = permissions) {
  return {
    session: { csrfToken: randomUUID() },
    contextResult: { ok: true, data: { permissions: permitted } },
    rawHost: "colegio-a.localhost:3101",
    slug: "colegio-a",
  };
}
function capabilities(canRead = true, canWrite = true) {
  return {
    ok: true,
    data: {
      modules: ["enrollments", "students", "academic"].map((code) => ({ code, canRead, canWrite })),
    },
  };
}
function data(
  page: ReactElement<{ children: ReactElement<{ data: Record<string, unknown> }> | false | null }>,
) {
  if (!page.props.children) throw new Error("Se esperaba una vista autenticada.");
  return page.props.children.props.data;
}
beforeEach(() => {
  vi.clearAllMocks();
  mocks.context.mockResolvedValue(context());
  mocks.capabilities.mockResolvedValue(capabilities());
  mocks.api.mockImplementation(async (path: string) => ({
    ok: true,
    data: path.includes("placements")
      ? placements
      : path.includes("academic/")
        ? { academicYears: [year] }
        : overview,
  }));
});
describe("carga mínima y autorizada de matrículas", () => {
  it("no consulta datos ni capacidades sin sesión", async () => {
    mocks.context.mockResolvedValue({ ...context(), session: null, contextResult: null });
    expect((await SchoolEnrollmentsPage()).props.children).toBeNull();
    expect(mocks.api).not.toHaveBeenCalled();
    expect(mocks.capabilities).not.toHaveBeenCalled();
  });
  it("no consulta datos tras rechazar el contexto institucional", async () => {
    mocks.context.mockResolvedValue({
      ...context(),
      contextResult: { ok: false, problem: { title: "Sin acceso", status: 403 } },
    });
    expect((await SchoolEnrollmentsPage()).props.children).toBe(false);
    expect(mocks.api).not.toHaveBeenCalled();
  });
  it("no consulta módulos adicionales si falta lectura de matrículas", async () => {
    mocks.context.mockResolvedValue(
      context(["institution.academic.read", "institution.students.read"]),
    );
    const props = data(await SchoolEnrollmentsPage());
    expect(mocks.api).not.toHaveBeenCalled();
    expect(props).toMatchObject({
      canReadEnrollments: false,
      overview: null,
      placements: null,
      years: null,
    });
  });
  it("exige capacidad de lectura además de los permisos", async () => {
    mocks.capabilities.mockResolvedValue(capabilities(false, false));
    const props = data(await SchoolEnrollmentsPage());
    expect(mocks.api).not.toHaveBeenCalled();
    expect(props.canReadEnrollments).toBe(false);
  });
  it("conserva consulta de ubicación sin descargar el directorio personal cuando no puede gestionar", async () => {
    mocks.capabilities.mockResolvedValue(capabilities(true, false));
    const props = data(await SchoolEnrollmentsPage());
    expect(mocks.api).toHaveBeenCalledWith("/api/tenant/enrollments/overview");
    expect(mocks.api).not.toHaveBeenCalledWith("/api/tenant/students/overview");
    expect(props).toMatchObject({
      canReadEnrollments: true,
      canManageEnrollments: false,
      placements,
    });
  });
  it("respeta los permisos independientes de directorio y estructura académica", async () => {
    mocks.context.mockResolvedValue(
      context(["institution.enrollments.read", "institution.enrollments.manage"]),
    );
    const props = data(await SchoolEnrollmentsPage());
    expect(mocks.api).toHaveBeenCalledTimes(1);
    expect(props).toMatchObject({ placements: null, years: null, canReadStudents: false });
  });
  it("consulta la ubicación del año abierto sin enviar identificadores de institución", async () => {
    const props = data(await SchoolEnrollmentsPage());
    expect(mocks.api).toHaveBeenCalledWith(`/api/tenant/placements?academicYearId=${year.id}`);
    expect(mocks.api).not.toHaveBeenCalledWith(expect.stringContaining("tenantId"));
    expect(props.placements).toEqual(placements);
    expect(props.years).toEqual([{ id: year.id, code: year.code, isClosed: false }]);
    expect(JSON.stringify(props)).not.toContain("birthDate");
  });
  it("conserva el fallo de ubicación sin ocultar las secciones", async () => {
    const problem = { title: "Ubicación no disponible", status: 503 };
    mocks.api.mockImplementation(async (path: string) =>
      path.includes("placements")
        ? { ok: false, problem }
        : { ok: true, data: path.includes("academic/") ? { academicYears: [year] } : overview },
    );
    const props = data(await SchoolEnrollmentsPage());
    expect(props.placements).toBeNull();
    expect(props.problems).toContainEqual({ source: "placements", problem });
    expect(props.overview).not.toBeNull();
  });
  it("conserva el fallo de capacidades y no ejecuta consultas con acceso desconocido", async () => {
    const problem = { title: "Capacidades no disponibles", status: 503 };
    mocks.capabilities.mockResolvedValue({ ok: false, problem });
    const props = data(await SchoolEnrollmentsPage());
    expect(mocks.api).not.toHaveBeenCalled();
    expect(props.problems).toEqual([{ source: "capabilities", problem }]);
    expect(props.overview).toBeNull();
  });
  it("distingue el fallo de matrículas de un listado vacío válido", async () => {
    const problem = { title: "Matrículas no disponibles", status: 503 };
    mocks.api.mockImplementation(async (path: string) =>
      path.includes("enrollments")
        ? { ok: false, problem }
        : { ok: true, data: { academicYears: [] } },
    );
    const failed = data(await SchoolEnrollmentsPage());
    expect(failed.overview).toBeNull();
    expect(failed.problems).toContainEqual({ source: "enrollments", problem });
    mocks.api.mockImplementation(async (path: string) => ({
      ok: true,
      data: path.includes("enrollments")
        ? { enrollments: [], sectionCapacities: [] }
        : { academicYears: [] },
    }));
    const empty = data(await SchoolEnrollmentsPage());
    expect(empty).toMatchObject({
      overview: { enrollments: [], sectionCapacities: [] },
      problems: [],
    });
  });
});

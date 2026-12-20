import { randomUUID } from "node:crypto";
import type { ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SchoolAcademicPage } from "./academic-page";
import { TechnicalModuleProvider } from "../modules/technical-module-context";

const mocks = vi.hoisted(() => ({ context: vi.fn(), capabilities: vi.fn(), api: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("./school-context", () => ({
  getSchoolContext: mocks.context,
  getSchoolCapabilities: mocks.capabilities,
  schoolViewKey: () => "vista-de-prueba",
}));
vi.mock("@/lib/api/server-api", () => ({ serverApiFetch: mocks.api }));
vi.mock("./working-year", () => ({
  getWorkingYear: async () => ({
    years: [],
    currentYearId: null,
    nextYearId: null,
    selectedYearId: null,
    selected: null,
  }),
}));
vi.mock("@/components/school/school-page-access", () => ({ SchoolPageAccess: () => null }));
vi.mock("@/features/school/academic/components/academic-workspace", () => ({
  AcademicWorkspace: () => null,
}));

const permissions = [
  "institution.academic.read",
  "institution.academic.manage",
  "institution.members.read",
];
const overview = {
  academicYears: [],
  gradeLevels: [],
  sections: [],
  subjects: [],
  teacherAssignments: [],
};
const member = {
  membershipId: randomUUID(),
  userId: randomUUID(),
  displayName: "Persona de prueba",
  email: "qa@example.invalid",
  status: "Active",
  roles: ["InstitutionAdmin"],
  createdAt: "2026-08-01T00:00:00Z",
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
  return { ok: true, data: { modules: [{ code: "academic", canRead, canWrite }] } };
}
function workspace(page: ReactElement<{ children: ReactElement<Record<string, unknown>> | null }>) {
  if (!page.props.children) throw new Error("Se esperaba una vista escolar autenticada.");
  const child = page.props.children;
  // La vista va envuelta en el proveedor que indica si el módulo de técnicas está oculto.
  return child.type === TechnicalModuleProvider
    ? (child.props.children as ReactElement<Record<string, unknown>>).props
    : child.props;
}
function providerHidden(
  page: ReactElement<{ children: ReactElement<{ hidden?: boolean }> | null }>,
) {
  return page.props.children?.props.hidden;
}
beforeEach(() => {
  vi.clearAllMocks();
  mocks.context.mockResolvedValue(context());
  mocks.capabilities.mockResolvedValue(capabilities());
  mocks.api.mockImplementation(async (path: string) => ({
    ok: true,
    data: path.includes("members") ? [member] : overview,
  }));
});

describe("autorización y disponibilidad de la carga académica", () => {
  it("no consulta datos ni capacidades sin sesión", async () => {
    mocks.context.mockResolvedValue({ ...context(), session: null, contextResult: null });
    expect((await SchoolAcademicPage()).props.children).toBeNull();
    expect(mocks.api).not.toHaveBeenCalled();
    expect(mocks.capabilities).not.toHaveBeenCalled();
  });
  it("no consulta datos con un contexto institucional rechazado", async () => {
    mocks.context.mockResolvedValue({
      ...context(),
      contextResult: { ok: false, problem: { status: 403, title: "Sin acceso" } },
    });
    expect((await SchoolAcademicPage()).props.children).toBeNull();
    expect(mocks.api).not.toHaveBeenCalled();
  });
  it("exige permiso académico aunque se pueda consultar miembros", async () => {
    mocks.context.mockResolvedValue(context(["institution.members.read"]));
    const props = workspace(await SchoolAcademicPage());
    expect(mocks.api).not.toHaveBeenCalled();
    expect(props).toMatchObject({
      canReadAcademic: false,
      overviewAvailable: false,
      canManageAcademic: false,
    });
  });
  it("exige capacidad de lectura además del permiso", async () => {
    mocks.capabilities.mockResolvedValue(capabilities(false, false));
    const props = workspace(await SchoolAcademicPage());
    expect(mocks.api).not.toHaveBeenCalled();
    expect(props.canReadAcademic).toBe(false);
  });
  it("oculta lo técnico cuando el colegio no contrató el módulo y no lo oculta si no se sabe", async () => {
    expect(providerHidden(await SchoolAcademicPage())).toBe(true);
    mocks.capabilities.mockResolvedValue({
      ok: true,
      data: {
        modules: [
          { code: "academic", canRead: true, canWrite: true },
          { code: "technical", canRead: true, canWrite: true },
        ],
      },
    });
    expect(providerHidden(await SchoolAcademicPage())).toBe(false);
    mocks.capabilities.mockResolvedValue({ ok: false, problem: { title: "x", status: 500 } });
    expect(providerHidden(await SchoolAcademicPage())).toBe(false);
  });
  it("la pantalla de técnicas exige permiso de lectura y módulo, y la gestión exige ambos de escritura", async () => {
    const technical = (canWrite: boolean) => ({
      ok: true,
      data: {
        modules: [
          { code: "academic", canRead: true, canWrite: true },
          { code: "technical", canRead: true, canWrite },
        ],
      },
    });
    mocks.context.mockResolvedValue(context([...permissions, "institution.academic.grades.read"]));
    mocks.capabilities.mockResolvedValue(technical(true));
    const page = await SchoolAcademicPage({ path: ["academic", "technical-tracks"] });
    expect(workspace(page)).toMatchObject({ canRead: true, canManage: true });
    expect(mocks.api).not.toHaveBeenCalled();
    mocks.capabilities.mockResolvedValue(technical(false));
    expect(
      workspace(await SchoolAcademicPage({ path: ["academic", "technical-tracks"] })),
    ).toMatchObject({ canRead: true, canManage: false });
    mocks.capabilities.mockResolvedValue(capabilities());
    expect(
      workspace(await SchoolAcademicPage({ path: ["academic", "technical-tracks"] })),
    ).toMatchObject({ canRead: false, canManage: false });
    // El docente (solo lectura académica general) no consulta el catálogo de técnicas.
    mocks.context.mockResolvedValue(context(["institution.academic.read"]));
    mocks.capabilities.mockResolvedValue(technical(true));
    expect(
      workspace(await SchoolAcademicPage({ path: ["academic", "technical-tracks"] })),
    ).toMatchObject({ canRead: false });
  });
  it("conserva lectura histórica sin ofrecer gestión cuando canWrite es falso", async () => {
    mocks.capabilities.mockResolvedValue(capabilities(true, false));
    const props = workspace(await SchoolAcademicPage());
    expect(mocks.api).toHaveBeenCalledWith("/api/tenant/academic/overview");
    expect(props).toMatchObject({
      canReadAcademic: true,
      overviewAvailable: true,
      canManageAcademic: false,
    });
  });
  it("no consulta miembros sin su permiso ni interpreta la falta de acceso como catálogo vacío", async () => {
    mocks.context.mockResolvedValue(context(["institution.academic.read"]));
    const props = workspace(await SchoolAcademicPage());
    expect(mocks.api).not.toHaveBeenCalledWith("/api/tenant/members");
    expect(props).toMatchObject({ canReadMembers: false, membersAvailable: false });
  });
  it("preserva un error de capacidades sin consultar con autorización desconocida", async () => {
    const problem = { title: "Capacidades no disponibles", status: 503 };
    mocks.capabilities.mockResolvedValue({ ok: false, problem });
    const props = workspace(await SchoolAcademicPage());
    expect(mocks.api).not.toHaveBeenCalled();
    expect(props).toMatchObject({ initialProblem: problem, overviewAvailable: false });
  });
  it("distingue error académico de una estructura realmente vacía", async () => {
    const problem = { title: "Estructura no disponible", status: 503 };
    mocks.api.mockResolvedValue({ ok: false, problem });
    expect(workspace(await SchoolAcademicPage())).toMatchObject({
      initialProblem: problem,
      overviewAvailable: false,
    });
    mocks.api.mockResolvedValue({ ok: true, data: overview });
    const props = workspace(await SchoolAcademicPage());
    expect(props).toMatchObject({
      overviewAvailable: true,
      initialOverview: overview,
      initialProblem: null,
    });
  });
  it("conserva los códigos de rol necesarios para identificar docentes sin exponer datos de cuenta", async () => {
    const props = workspace(await SchoolAcademicPage({ path: ["academic", "assignments"] }));
    expect(props.members).toEqual([
      {
        membershipId: member.membershipId,
        displayName: member.displayName,
        status: member.status,
        roles: member.roles,
      },
    ]);
  });

  it("no consulta miembros en pantallas que no necesitan asignación docente", async () => {
    await SchoolAcademicPage({ path: ["academic", "years"] });
    expect(mocks.api).not.toHaveBeenCalledWith("/api/tenant/members");
  });

  it("no inventa ocupación cero cuando no se puede leer matrículas", async () => {
    const props = workspace(await SchoolAcademicPage({ path: ["academic", "grades"] }));
    expect(mocks.api).not.toHaveBeenCalledWith("/api/tenant/enrollments/overview");
    expect(props.initialSectionCapacities).toBeNull();
    expect(props.canReadEnrollments).toBe(false);
  });

  it("proyecta sólo capacidad y ocupación sin distribuir datos de estudiantes", async () => {
    const sectionId = randomUUID();
    mocks.context.mockResolvedValue(context([...permissions, "institution.enrollments.read"]));
    mocks.capabilities.mockResolvedValue({
      ok: true,
      data: {
        modules: [
          { code: "academic", canRead: true, canWrite: true },
          { code: "enrollments", canRead: true, canWrite: true },
        ],
      },
    });
    mocks.api.mockImplementation(async (path: string) => ({
      ok: true,
      data: path.includes("members")
        ? [member]
        : path.includes("enrollments")
          ? {
              enrollments: [{ studentFullName: "Dato personal innecesario" }],
              sectionCapacities: [
                {
                  sectionId,
                  capacity: 20,
                  activeEnrollmentsCount: 2,
                  availableSeats: 18,
                  academicYearId: randomUUID(),
                },
              ],
            }
          : overview,
    }));
    const props = workspace(await SchoolAcademicPage({ path: ["academic", "grades"] }));
    expect(props.initialSectionCapacities).toEqual([
      { sectionId, capacity: 20, activeEnrollmentsCount: 2 },
    ]);
    expect(JSON.stringify(props)).not.toContain("Dato personal innecesario");
    expect(mocks.api).toHaveBeenCalledWith("/api/tenant/members");
    expect(JSON.stringify(props.members)).not.toContain(member.email);
  });
});

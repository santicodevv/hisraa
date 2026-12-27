import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SchoolSettingsPage } from "./settings-page";

const mocks = vi.hoisted(() => ({ context: vi.fn(), capabilities: vi.fn(), api: vi.fn() }));
vi.mock("./school-context", () => ({
  getSchoolContext: mocks.context,
  getSchoolCapabilities: mocks.capabilities,
}));
vi.mock("@/lib/api/server-api", () => ({ serverApiFetch: mocks.api }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/components/school/school-page-access", () => ({
  SchoolPageAccess: ({ children }: { children: ReactNode }) =>
    createElement("main", null, children),
}));

const permissions = [
  "institution.context.read",
  "institution.academic.manage",
  "institution.members.read",
  "institution.settings.manage",
];

function context(granted = permissions, admin = true) {
  return {
    session: { user: { name: "Persona de prueba" }, csrfToken: "csrf-test" },
    contextResult: {
      ok: true,
      data: {
        tenant: { id: "tenant", name: "Colegio de prueba", slug: "colegio-a", status: "Active" },
        roles: [
          {
            id: "role",
            code: admin ? "InstitutionAdmin" : "Teacher",
            name: admin ? "Administrador" : "Docente",
          },
        ],
        permissions: granted,
      },
    },
  };
}

async function html(moodle = false, section?: string) {
  return renderToStaticMarkup(await SchoolSettingsPage({ moodle, section }));
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.context.mockResolvedValue(context());
  mocks.capabilities.mockResolvedValue({
    ok: true,
    data: { modules: [{ code: "grading", name: "Calificaciones", canRead: true, canWrite: true }] },
  });
  mocks.api.mockResolvedValue({
    ok: true,
    data: {
      name: "Colegio de prueba",
      slug: "colegio-a",
      contactEmail: "info@colegio-a.edu.do",
      phone: "809-555-0100",
      address: "Calle 1",
      version: 2,
    },
  });
});

describe("configuración del colegio", () => {
  it("carga el perfil del colegio y ofrece formulario de edición con institution.settings.manage", async () => {
    const result = await html();
    expect(result).toContain("Colegio de prueba");
    expect(result).toContain("Guardar cambios");
    expect(result).toContain("Calificación");
    expect(result).toContain('href="/settings/policies"');
    expect(result).not.toContain('href="/members"');
    expect(result).not.toContain("Permisos");
    expect(mocks.api).toHaveBeenCalledWith("/api/tenant/settings/profile");
  });

  it("oculta la pestaña Calificación si el colegio no tiene el módulo de evaluación", async () => {
    mocks.capabilities.mockResolvedValue({
      ok: true,
      data: {
        modules: [
          {
            code: "grading",
            name: "Evaluación",
            canRead: false,
            canWrite: false,
            state: "Disabled",
          },
        ],
      },
    });
    const result = await html();
    expect(result).not.toContain("Calificación");
    expect(result).not.toContain('href="/settings/policies"');
  });

  it("muestra solo lectura sin institution.settings.manage y oculta enlaces no autorizados", async () => {
    mocks.context.mockResolvedValue(context(["institution.context.read"], false));
    const result = await html();
    expect(result).toContain("Colegio de prueba");
    expect(result).not.toContain("Guardar cambios");
    expect(result).not.toContain('href="/settings/policies"');
  });

  it("mantiene un error claro si no se pueden consultar las funciones", async () => {
    mocks.capabilities.mockResolvedValue({ ok: false, problem: { status: 503 } });
    expect(await html(false, "tools")).toContain("No se pudieron consultar");
  });

  it("conserva Moodle como no disponible sin cargar perfil ni herramientas", async () => {
    const result = await html(true);
    expect(result).toContain("La conexión con Moodle todavía no está disponible");
    expect(result).not.toContain("Datos del colegio");
    expect(mocks.api).not.toHaveBeenCalled();
  });

  it("muestra el acceso personal sin consultar el perfil", async () => {
    const result = await html(false, "access");
    expect(result).toContain("Persona de prueba");
    expect(result).toContain("Administrador");
    expect(mocks.api).not.toHaveBeenCalled();
  });

  it("la pestaña Boletín usa el perfil y desaparece sin su módulo", async () => {
    mocks.capabilities.mockResolvedValue({
      ok: true,
      data: {
        modules: [{ code: "reportcards", name: "Boletines", canRead: true, canWrite: true }],
      },
    });
    const result = await html(false, "report-cards");
    expect(result).toContain("Encabezado del boletín");
    expect(result).toContain("Calle 1");
    mocks.capabilities.mockResolvedValue({ ok: true, data: { modules: [] } });
    const without = await html(false, "report-cards");
    expect(without).not.toContain("Encabezado del boletín");
    expect(without).not.toContain("section=report-cards");
    expect(without).toContain("Datos de contacto");
  });

  it("en módulos no consulta el perfil y acepta el enlace anterior", async () => {
    expect(await html(false, "tools")).toContain("Calificaciones");
    expect(mocks.capabilities).toHaveBeenCalledTimes(1);
    expect(mocks.api).not.toHaveBeenCalled();
  });

  it("una categoría desconocida o permissions vuelve al colegio", async () => {
    expect(await html(false, "permissions")).toContain("Colegio de prueba");
    expect(await html(false, "unknown")).toContain("Colegio de prueba");
  });

  it("no carga datos ni muestra configuración sin contexto institucional", async () => {
    mocks.context.mockResolvedValue({ session: null, contextResult: null });
    expect(await html()).not.toContain("Datos del colegio");
    expect(mocks.capabilities).not.toHaveBeenCalled();
    expect(mocks.api).not.toHaveBeenCalled();
  });
});

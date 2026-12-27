import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { InstitutionProfileDto, TenantContextDto } from "@/lib/api/types";
import { SettingsOverview } from "./settings-overview";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const context: TenantContextDto = {
  tenant: { id: "tenant", name: "Colegio de prueba", slug: "colegio-a", status: "Active" },
  accessType: "Member",
  membershipId: "member",
  supportAccessExpiresAt: null,
  roles: [{ id: "teacher", code: "Teacher", name: "Docente" }],
  permissions: ["institution.academic.manage", "institution.members.read"],
};

const sampleProfile: InstitutionProfileDto = {
  name: "Colegio de prueba",
  slug: "colegio-a",
  contactEmail: "info@colegio-a.edu.do",
  phone: "809-555-0100",
  address: "Av. Principal #10",
  version: 3,
};

function render(overrides: Partial<Parameters<typeof SettingsOverview>[0]> = {}) {
  return renderToStaticMarkup(
    createElement(SettingsOverview, {
      context,
      userName: "Persona de prueba",
      modules: null,
      section: "school",
      profile: sampleProfile,
      canEditProfile: false,
      ...overrides,
    }),
  );
}

describe("secciones de configuración", () => {
  it("Colegio muestra los datos de contacto sin mezclar la cuenta personal", () => {
    const html = render();
    expect(html).toContain("Datos de contacto");
    expect(html).toContain("info@colegio-a.edu.do");
    expect(html).toContain("colegio-a");
    expect(html).not.toContain("Guardar cambios");
    expect(html).not.toContain("Persona de prueba");
  });

  it("ofrece el formulario solo con permiso y oculta la barra mientras no haya cambios", () => {
    const html = render({ canEditProfile: true, csrfToken: "csrf-token" });
    expect(html).toContain("Guardar cambios");
    expect(html).toContain("No se puede modificar");
    expect(html).toContain('data-visible="false"');
    expect(html).not.toContain("Tienes cambios sin guardar");
  });

  it("avisa si no se pudo cargar el perfil editable", () => {
    const html = render({ canEditProfile: true, csrfToken: "csrf-token", profile: null });
    expect(html).toContain("No se pudieron cargar los datos editables");
    expect(html).toContain("Colegio de prueba");
  });

  it("Mi acceso presenta la identidad y los roles", () => {
    const html = render({ section: "access" });
    expect(html).toContain("Persona de prueba");
    expect(html).toContain("Roles asignados");
    expect(html).toContain("Docente");
    expect(html).not.toContain("Identificador de acceso");
  });

  it("Módulos distingue disponible, solo consulta y no contratado", () => {
    const html = render({
      section: "modules",
      modules: [
        { code: "grading", name: "Calificaciones", canRead: true, canWrite: true, reason: null },
        { code: "attendance", name: "Asistencia", canRead: true, canWrite: false, reason: null },
        { code: "moodle", name: "Moodle", canRead: false, canWrite: false, reason: null },
      ],
    });
    expect(html).toContain("Disponible");
    expect(html).toContain("Solo consulta");
    expect(html).toContain("No contratado");
    expect(html).not.toContain("Datos de contacto");
  });

  it("Módulos pagina los que no caben y avisa si no se pudieron consultar", () => {
    const modules = Array.from({ length: 9 }, (_, index) => ({
      code: `m${index}`,
      name: `Módulo ${index}`,
      canRead: true,
      canWrite: true,
      reason: null,
    }));
    const html = render({ section: "modules", modules });
    expect(html).toContain("Página 1 de 2");
    expect(html).not.toContain("Módulo 8");
    expect(render({ section: "modules" })).toContain("No se pudieron consultar los módulos");
  });

  it("Boletín enseña el encabezado real y enlaza solo lo permitido", () => {
    const html = render({ section: "report-cards" });
    expect(html).toContain("Av. Principal #10");
    expect(html).not.toContain('href="/report-cards"');
    expect(html).not.toContain("Cambiar datos");
    const allowed = render({
      section: "report-cards",
      canEditProfile: true,
      context: { ...context, permissions: ["institution.report-cards.read"] },
    });
    expect(allowed).toContain('href="/report-cards"');
    expect(allowed).toContain("Cambiar datos");
  });
});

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

describe("configuración por categorías", () => {
  it("presenta un solo lienzo de colegio sin categoría de permisos ni atajo a usuarios", () => {
    const html = render();
    expect(html).toContain('href="/settings?section=school"');
    expect(html).toMatch(
      /<a(?=[^>]*href="\/settings\?section=school")(?=[^>]*aria-current="page")[^>]*>/,
    );
    expect(html).toContain("Datos del colegio");
    expect(html).toContain("info@colegio-a.edu.do");
    expect(html).not.toContain('href="/settings?section=permissions"');
    expect(html).not.toContain('href="/members"');
    expect(html).not.toContain("Roles asignados");
    expect(html).not.toContain("Persona de prueba");
    expect(html.match(/<section /g)).toHaveLength(1);
  });

  it("muestra formulario editable en Colegio únicamente con permiso institution.settings.manage", () => {
    const editableHtml = render({ canEditProfile: true, csrfToken: "csrf-token" });
    expect(editableHtml).toContain("Guardar cambios");
    expect(editableHtml).toContain("colegio-a");
    expect(editableHtml).toContain("No se puede modificar");

    const readonlyHtml = render({ canEditProfile: false });
    expect(readonlyHtml).not.toContain("Guardar cambios");
  });

  it("mi acceso presenta la identidad y los roles sin mezclar información del colegio", () => {
    const html = render({ section: "access" });
    expect(html).toContain("Persona de prueba");
    expect(html).toContain("Roles asignados");
    expect(html).toContain("Docente");
    expect(html).not.toContain("Identificador de acceso");
    expect(html.match(/<section /g)).toHaveLength(1);
  });

  it("herramientas distingue acceso de escritura, consulta y funciones no habilitadas", () => {
    const modules = [
      { code: "grading", name: "Calificaciones", canRead: true, canWrite: true, reason: null },
      { code: "attendance", name: "Asistencia", canRead: true, canWrite: false, reason: null },
      { code: "moodle", name: "Integración Moodle", canRead: false, canWrite: false, reason: null },
    ];
    const html = render({ section: "tools", modules });
    expect(html).toContain("Herramientas del colegio");
    expect(html).toContain("Disponible");
    expect(html).toContain("Solo consulta");
    expect(html).toContain("No habilitada");
    expect(html).not.toContain("Datos del colegio");
    expect(html).not.toContain("Persona de prueba");
  });

  it("muestra errores de herramientas solamente en esa categoría", () => {
    expect(render({ section: "tools" })).toContain(
      "No se pudieron consultar las herramientas del colegio",
    );
    expect(render()).not.toContain("No se pudieron consultar las herramientas del colegio");
  });

  it("conserva el enlace de Reglas de calificación según permiso institution.academic.manage", () => {
    expect(render()).toContain('href="/settings/policies"');
    const html = render({ context: { ...context, permissions: [] } });
    expect(html).not.toContain('href="/settings/policies"');
  });
});

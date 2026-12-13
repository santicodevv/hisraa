import { randomUUID } from "node:crypto";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AdmissionsWorkspace } from "./admissions-workspace";
import type { AdmissionApplicationDto } from "../schemas/admission-schemas";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/students/admissions",
}));

function props() {
  return {
    initialAdmissions: [] as AdmissionApplicationDto[],
    requirements: [],
    academicYears: [],
    gradeLevels: [],
    initialProblem: null,
    csrfToken: randomUUID(),
    canRead: true,
    canManage: false,
    admissionsAvailable: true,
  };
}
function admission(over: Partial<AdmissionApplicationDto> = {}): AdmissionApplicationDto {
  return {
    id: randomUUID(),
    status: "Pending",
    academicYearId: randomUUID(),
    academicYearCode: "2026-2027",
    requestedGradeLevelId: randomUUID(),
    requestedGradeLevelName: "4.º de Primaria",
    firstName: "Ana",
    lastName: "Pérez",
    fullName: "Ana Pérez",
    birthDate: "2016-05-15",
    sex: "Female",
    guardianFullName: "María Pérez",
    guardianRelationship: "Madre",
    guardianPhoneNumber: "809-555-0000",
    receivedRequirementIds: [],
    createdAtUtc: "2026-12-13T00:00:00Z",
    ...over,
  };
}

describe("estados del workspace de inscripciones", () => {
  it("muestra el encabezado sin botón de alta cuando no puede gestionar", () => {
    const markup = renderToStaticMarkup(createElement(AdmissionsWorkspace, props()));
    expect(markup).toContain("Inscripciones");
    expect(markup).toContain("Al aceptarlas se crea el expediente.");
    expect(markup).not.toContain("Nueva solicitud</button>");
    expect(markup).toContain("Todavía no hay solicitudes");
    expect(markup).not.toContain("<dialog");
  });

  it("ofrece Nueva solicitud con permiso de gestión", () => {
    const markup = renderToStaticMarkup(
      createElement(AdmissionsWorkspace, { ...props(), canManage: true }),
    );
    expect(markup).toContain("Nueva solicitud");
  });

  it("distingue falta de permiso de lectura", () => {
    const markup = renderToStaticMarkup(
      createElement(AdmissionsWorkspace, { ...props(), canRead: false }),
    );
    expect(markup).toContain("Sin permiso para consultar inscripciones");
    expect(markup).not.toContain("Nueva solicitud");
  });

  it("muestra el fallo de carga con reintento", () => {
    const markup = renderToStaticMarkup(
      createElement(AdmissionsWorkspace, {
        ...props(),
        admissionsAvailable: false,
        initialProblem: { title: "Error de consulta QA", status: 503 },
      }),
    );
    expect(markup).toContain("No se pudo cargar la información");
    expect(markup).toContain("Reintentar");
    expect(markup).not.toContain("Error de consulta QA");
  });

  it("lista solicitudes en revisión con acciones solo para quien gestiona", () => {
    const rows = [
      admission(),
      admission({ status: "Accepted", fullName: "Luis Gómez", firstName: "Luis" }),
    ];
    const readOnly = renderToStaticMarkup(
      createElement(AdmissionsWorkspace, { ...props(), initialAdmissions: rows }),
    );
    expect(readOnly).toContain("Ana Pérez");
    expect(readOnly).toContain("En revisión");
    expect(readOnly).toContain("0 de 0 recibidos");
    expect(readOnly).not.toContain("Luis Gómez");
    expect(readOnly).not.toContain("Aceptar solicitud de");
    const manager = renderToStaticMarkup(
      createElement(AdmissionsWorkspace, { ...props(), initialAdmissions: rows, canManage: true }),
    );
    expect(manager).toContain("Aceptar solicitud de Ana Pérez");
    expect(manager).toContain("Rechazar solicitud de Ana Pérez");
  });
});

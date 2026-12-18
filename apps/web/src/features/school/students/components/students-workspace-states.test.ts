import { randomUUID } from "node:crypto";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { StudentsWorkspace } from "./students-workspace";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/students",
}));
function props() {
  return {
    initialDirectory: { students: [], guardians: [] },
    initialEnrollments: { enrollments: [], sectionCapacities: [] },
    initialProblem: null,
    csrfToken: randomUUID(),
    canManageStudents: false,
    canManageEnrollments: false,
    canReadStudents: true,
    canReadEnrollments: true,
    directoryAvailable: true,
    enrollmentsAvailable: true,
  };
}

describe("estados del workspace escolar", () => {
  it.each(["students", "guardians"])(
    "rechaza alta directa de %s sin permiso de gestión",
    (area) => {
      const markup = renderToStaticMarkup(
        createElement(StudentsWorkspace, { ...props(), path: [area, "new"] }),
      );
      expect(markup).toContain("Sin permiso para crear registros");
      expect(markup).toContain(`href="/${area}"`);
      expect(markup).not.toContain("<form");
      expect(markup).not.toContain("<dialog");
    },
  );

  it("no confunde un fallo del directorio con falta de permiso para crear", () => {
    const markup = renderToStaticMarkup(
      createElement(StudentsWorkspace, {
        ...props(),
        path: ["students", "new"],
        canManageStudents: true,
        directoryAvailable: false,
        initialProblem: { title: "Error de consulta QA", status: 503 },
      }),
    );
    expect(markup).toContain("El servicio no está disponible en este momento");
    expect(markup).not.toContain("Error de consulta QA");
    expect(markup).toContain("No se pudo cargar la información");
    expect(markup).toContain("Reintentar");
    expect(markup).not.toContain("Sin permiso para crear registros");
    expect(markup).not.toContain("<form");
  });

  it("distingue la ausencia de lectura de un directorio disponible vacío", () => {
    const markup = renderToStaticMarkup(
      createElement(StudentsWorkspace, {
        ...props(),
        path: ["students"],
        canReadStudents: false,
        directoryAvailable: false,
      }),
    );
    expect(markup).toContain("Sin permiso para consultar estudiantes");
    expect(markup).not.toContain("Crear primer expediente");
    expect(markup).not.toContain("Nuevo estudiante");
  });

  it("muestra el directorio de responsables en tarjetas con barra de filtros y acciones", () => {
    const guardianId = randomUUID();
    const studentId = randomUUID();
    const markup = renderToStaticMarkup(
      createElement(StudentsWorkspace, {
        ...props(),
        path: ["guardians"],
        canManageStudents: true,
        canReadDocuments: true,
        initialDirectory: {
          guardians: [
            {
              id: guardianId,
              fullName: "María Pérez",
              email: "maria@colegio.do",
              phoneNumber: "809-555-0101",
              nationalIdNumber: "001-0000001-1",
              occupation: "Contadora",
              userAccountId: null,
              linkedStudentsCount: 1,
              createdAtUtc: "2026-01-01T00:00:00Z",
            },
          ],
          students: [
            {
              id: studentId,
              studentCode: "EST-001",
              firstName: "Ana",
              lastName: "Pérez",
              fullName: "Ana Pérez",
              birthDate: "2016-05-15",
              sigerdExternalId: null,
              isActive: true,
              guardians: [
                {
                  linkId: randomUUID(),
                  guardianId,
                  fullName: "María Pérez",
                  email: "maria@colegio.do",
                  phoneNumber: "809-555-0101",
                  relationshipType: "Madre",
                  hasAcademicAccess: true,
                  hasFinancialResponsibility: true,
                  hasPickupAuthorization: true,
                },
              ],
              latestEnrollment: null,
              createdAtUtc: "2026-01-01T00:00:00Z",
            },
          ],
        },
      }),
    );
    expect(markup).toContain("Responsables");
    expect(markup).toContain("Todos (1)");
    expect(markup).toContain("Con estudiantes (1)");
    expect(markup).toContain("Sin vínculos (0)");
    expect(markup).toContain("María Pérez");
    expect(markup).toContain("1 estudiante");
    expect(markup).toContain("Ana Pérez");
    expect(markup).toContain("Editar a María Pérez");
    expect(markup).toContain("Ver documentos de María Pérez");
    expect(markup).toContain("Mostrando 1 responsable");
  });
});

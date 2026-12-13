import { randomUUID } from "node:crypto";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { EnrollmentsWorkspaceData } from "../schemas/enrollment-types";
import type {
  PlacementCandidateDto,
  PlacementOverviewDto,
  PlacementSectionDto,
} from "../schemas/placement-schemas";
import { EnrollmentsWorkspace } from "./enrollments-workspace";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const gradeId = randomUUID();
function placement(overrides: Partial<PlacementOverviewDto> = {}): PlacementOverviewDto {
  const yearId = randomUUID();
  return {
    academicYearId: yearId,
    academicYearCode: "QA-YEAR",
    isClosed: false,
    placedCount: 3,
    candidates: [candidate()],
    sections: [section()],
    ...overrides,
  };
}
function candidate(overrides: Partial<PlacementCandidateDto> = {}): PlacementCandidateDto {
  return {
    studentId: randomUUID(),
    studentCode: "QA-PERSON",
    studentFullName: "Persona por ubicar",
    source: "Reinscription",
    gradeLevelId: gradeId,
    gradeLevelName: "Primero de prueba",
    isRepeatingGrade: false,
    promotionResult: "Promoted",
    previousSchoolName: null,
    ...overrides,
  };
}
function section(overrides: Partial<PlacementSectionDto> = {}): PlacementSectionDto {
  return {
    sectionId: randomUUID(),
    sectionCode: "A",
    gradeLevelId: gradeId,
    gradeLevelName: "Primero de prueba",
    shift: "Morning",
    capacity: 20,
    activeCount: 5,
    ...overrides,
  };
}
function data(overview = placement()): EnrollmentsWorkspaceData {
  const sectionId = randomUUID();
  return {
    years: [{ id: overview.academicYearId, code: "QA-YEAR", isClosed: overview.isClosed }],
    placements: overview,
    overview: {
      enrollments: [],
      sectionCapacities: [
        {
          sectionId,
          academicYearId: overview.academicYearId,
          academicYearCode: "QA-YEAR",
          isAcademicYearClosed: overview.isClosed,
          gradeLevelName: "Primero de prueba",
          sectionCode: "A",
          shift: "Morning",
          capacity: 20,
          activeEnrollmentsCount: 0,
          availableSeats: 20,
        },
      ],
    },
    problems: [],
    canReadEnrollments: true,
    canManageEnrollments: true,
    canReadStudents: true,
    csrfToken: randomUUID(),
  };
}
function workspace(input: EnrollmentsWorkspaceData) {
  return renderToStaticMarkup(createElement(EnrollmentsWorkspace, { data: input }));
}

describe("estados de ubicación en cursos sin datos de ejemplo", () => {
  it("distingue la falta de permiso de una consulta vacía", () => {
    const input = data();
    input.canReadEnrollments = false;
    input.canManageEnrollments = false;
    input.overview = null;
    input.placements = null;
    const html = workspace(input);
    expect(html).toContain("Ubicación en cursos");
    expect(html).toContain("Sin permiso para consultar la ubicación en cursos");
    expect(html).not.toContain("Persona por ubicar");
  });
  it("preserva un error de capacidades sin llamarlo falta de permiso", () => {
    const input = data();
    input.overview = null;
    input.canReadEnrollments = false;
    input.canManageEnrollments = false;
    input.problems = [
      { source: "capabilities", problem: { title: "Capacidades no disponibles", status: 503 } },
    ];
    const html = workspace(input);
    expect(html).toContain("No se pudo cargar la información");
    expect(html).toContain("Reintentar");
    expect(html).not.toContain("Sin permiso para consultar");
  });
  it("abre en Por ubicar con resumen, cupos y candidatos agrupados por grado", () => {
    const html = workspace(data());
    expect(html).toContain("Por ubicar (1)");
    expect(html).toContain("1 por ubicar · 3 ya ubicados");
    expect(html).toContain("Primero de prueba A · 5/20 cupos");
    expect(html).toContain("Persona por ubicar");
    expect(html).toContain("QA-PERSON");
    expect(html).toContain("Reinscrito");
    expect(html).toContain("Promovido");
    expect(html).toContain("Repartir en secciones");
    expect(html).not.toContain("Matricular estudiante");
  });
  it("muestra el centro de procedencia solo de nuevos ingresos", () => {
    const html = workspace(
      data(
        placement({
          candidates: [
            candidate({
              source: "Admission",
              promotionResult: null,
              previousSchoolName: "Colegio de prueba",
            }),
          ],
        }),
      ),
    );
    expect(html).toContain("Nuevo ingreso");
    expect(html).toContain("Procede de Colegio de prueba");
    expect(html).not.toContain("Promovido");
  });
  it("sin gestión no ofrece edición masiva ni pie de guardado", () => {
    const input = data();
    input.canManageEnrollments = false;
    const html = workspace(input);
    expect(html).toContain("Persona por ubicar");
    expect(html).not.toContain("Repartir en secciones");
    expect(html).not.toContain("Seleccionar todos");
    expect(html).not.toContain("con sección elegida");
  });
  it("sin candidatos muestra el estado vacío con enlaces a inscripciones y reinscripciones", () => {
    const html = workspace(data(placement({ candidates: [] })));
    expect(html).toContain("Todos los estudiantes reinscritos e inscritos ya tienen sección.");
    expect(html).toContain('href="/students/admissions"');
    expect(html).toContain('href="/students/reinscriptions"');
    expect(html).toContain("0 por ubicar · 3 ya ubicados");
  });
  it("un año cerrado es de solo consulta", () => {
    const html = workspace(data(placement({ isClosed: true })));
    expect(html).toContain("está cerrado. La ubicación es solo de consulta.");
    expect(html).toContain("Persona por ubicar");
    expect(html).not.toContain("Repartir en secciones");
    expect(html).not.toContain("con sección elegida");
  });
  it("conserva el aviso de fallo de ubicación sin inventar candidatos", () => {
    const input = data();
    input.placements = null;
    input.problems = [{ source: "placements", problem: { title: "Ubicación caída", status: 503 } }];
    const html = workspace(input);
    expect(html).toContain("No se pudo cargar la ubicación");
    expect(html).not.toContain("Persona por ubicar");
  });
});

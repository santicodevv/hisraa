import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SchoolHomeActions } from "./school-home-actions";
import { SchoolHomeChart } from "./school-home-chart";
import { SchoolHomeMetrics } from "./school-home-metrics";

describe("estados del Inicio escolar", () => {
  it.each([
    [false, false, false, "Sin permiso para consultar matrículas"],
    [true, true, false, "Aún no hay años escolares"],
    [true, false, false, "Información no disponible"],
  ])("distingue permiso=%s, sin año=%s y disponible=%s", (allowed, noYear, available, title) => {
    const markup = renderToStaticMarkup(
      createElement(SchoolHomeChart, {
        chart: [],
        allowed,
        noYear,
        available,
        canOrganize: false,
      }),
    );
    expect(markup).toContain(title);
    expect(markup).not.toContain('role="img"');
    expect(markup).not.toContain('href="/academic/courses"');
    expect(markup).not.toContain('href="/academic/years"');
  });

  it("muestra la gráfica vacía en cero cuando hay año escolar pero aún no hay matrículas", () => {
    const markup = renderToStaticMarkup(
      createElement(SchoolHomeChart, {
        chart: [
          { key: "2026-08", label: "Ago", count: 0 },
          { key: "2026-09", label: "Sep", count: 0 },
          { key: "2026-10", label: "Oct", count: 0 },
        ],
        allowed: true,
        noYear: false,
        available: true,
        canOrganize: false,
      }),
    );
    expect(markup).toContain('aria-label="Ago: 0 matrículas acumuladas"');
    expect(markup).toContain('aria-label="Sep: 0 matrículas acumuladas"');
    expect(markup).toContain('aria-label="3 meses"');
    expect(markup).not.toContain("Matricular estudiante");
    expect(markup).not.toContain("Aún no hay matrículas");
  });

  it("presenta las cifras del gráfico en su alternativa accesible", () => {
    const markup = renderToStaticMarkup(
      createElement(SchoolHomeChart, {
        chart: [
          { key: "2026-08", label: "Ago", count: 3 },
          { key: "2026-09", label: "Sep", count: 2 },
        ],
        available: true,
        noYear: false,
        allowed: true,
        canOrganize: false,
      }),
    );
    expect(markup).toContain('aria-label="Ago: 3 matrículas acumuladas"');
    expect(markup).toContain('aria-label="Sep: 5 matrículas acumuladas"');
    expect(markup).not.toContain("Aún no hay matrículas");
  });

  it.each([
    [[], ["students"]],
    [["institution.students.read"], []],
  ])(
    "oculta tareas si falta permiso o disponibilidad comercial",
    (permissions, readableModules) => {
      const markup = renderToStaticMarkup(
        createElement(SchoolHomeActions, { permissions, readableModules }),
      );
      expect(markup).not.toContain('href="/students"');
      expect(markup).toContain("No tienes tareas disponibles");
    },
  );

  it("ofrece únicamente las tareas que cumplen ambos requisitos de lectura", () => {
    const markup = renderToStaticMarkup(
      createElement(SchoolHomeActions, {
        permissions: ["institution.students.read", "institution.attendance.read"],
        readableModules: ["students"],
      }),
    );
    expect(markup).toContain('href="/students"');
    expect(markup).not.toContain("Pasar lista");
    expect(markup).not.toContain("Registrar notas");
  });

  it("muestra sparklines solo cuando la serie tiene variación real", () => {
    const flatMarkup = renderToStaticMarkup(
      createElement(SchoolHomeMetrics, {
        students: 50,
        activeStudentsTrend: [50, 50, 50, 50, 50, 50],
        enrollments: 4,
        sections: 1,
        seats: 26,
        capacity: 30,
        yearCode: "2027-2028",
        activeEnrollmentChart: [
          { key: "2027-08", label: "Ago", count: 4 },
          { key: "2027-09", label: "Sep", count: 0 },
        ],
        canReadStudents: true,
        canReadCourses: true,
        canReadGrades: true,
      }),
    );
    expect(flatMarkup).not.toContain('viewBox="0 0 240 46"');

    const varyingMarkup = renderToStaticMarkup(
      createElement(SchoolHomeMetrics, {
        students: 50,
        activeStudentsTrend: [0, 10, 20, 35, 45, 50],
        enrollments: 4,
        sections: 1,
        seats: 26,
        capacity: 30,
        yearCode: "2027-2028",
        activeEnrollmentChart: [
          { key: "2027-08", label: "Ago", count: 1 },
          { key: "2027-09", label: "Sep", count: 3 },
        ],
        canReadStudents: true,
        canReadCourses: true,
        canReadGrades: true,
      }),
    );
    expect(varyingMarkup).toContain('viewBox="0 0 240 46"');
  });
});

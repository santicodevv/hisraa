import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { ReportCardSectionWorkspaceDto } from "../schemas/report-card-schemas";
import {
  periodStatuses,
  reportCardDocument,
  sectionWorkspace,
} from "../tests/report-card-test-data";
import { ReportCardDocument } from "./report-card-document";
import { ReportCardListWorkspace } from "./report-card-list-workspace";
import { ReportCardSectionWorkspace } from "./report-card-section-workspace";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/lib/api/bff-client", () => ({ bffFetch: vi.fn() }));

const section = (over: Partial<ReportCardSectionWorkspaceDto> = {}, requestedPeriod = "P1") =>
  renderToStaticMarkup(
    createElement(ReportCardSectionWorkspace, {
      workspace: sectionWorkspace(over),
      requestedPeriod,
      csrfToken: "c",
    }),
  );
const finalStatus = (status: "AwaitingTutor" | "Ready" | "Outdated", readyStudents = 0) => [
  ...periodStatuses().slice(0, 4),
  { periodCode: "FINAL" as const, status, readyStudents, pendingSubjects: [] },
];

describe("boletines de una sección", () => {
  it("muestra períodos, estudiantes con su estado e impresión de toda la sección", () => {
    const html = section();
    expect(html).toContain("4.º de Secundaria A");
    expect(html).toContain("Faltan 2 materias");
    expect(html).toContain("En riesgo");
    expect(html).toContain("Imprimir toda la sección");
    expect(html).toContain("/sections/s1/pdf?periodCode=P1");
    expect(html).not.toContain("Aprobar final</button>");
  });
  it("con parte de la sección lista solo ofrece imprimir los listos", () => {
    expect(section({}, "P2")).toContain("Imprimir 1 boletín listo");
  });
  it("un período sin publicar no ofrece imprimir y dice por qué", () => {
    const html = section({}, "P3");
    expect(html).not.toContain("/pdf?");
    expect(html).toContain("El boletín de P3 todavía no está listo");
  });
  it("solo el tutor aprueba la final, y no con el año cerrado", () => {
    const button = "Aprobar final</button>";
    const count = (html: string) => html.split(button).length - 1;
    const periods = finalStatus("AwaitingTutor");
    // Para el tutor el diálogo cerrado ya contiene un botón: el del encabezado es el segundo.
    expect(count(section({ periods, isTutor: true }, "FINAL"))).toBe(2);
    expect(count(section({ periods, isTutor: false }, "FINAL"))).toBe(0);
    expect(count(section({ periods, isTutor: true, yearClosed: true }, "FINAL"))).toBe(1);
    expect(count(section({ periods, isTutor: true }, "P1"))).toBe(1);
  });
  it("avisa cuando la final emitida quedó desactualizada", () => {
    expect(section({ periods: finalStatus("Outdated", 2) }, "FINAL")).toContain(
      "Hubo cambios después de aprobar la final",
    );
  });
});

describe("documento del boletín", () => {
  const html = (over = {}) =>
    renderToStaticMarkup(createElement(ReportCardDocument, { document: reportCardDocument(over) }));
  it("muestra las materias y los módulos en una sola hoja, con la observación", () => {
    const value = html();
    expect(value.match(/<table/g)).toHaveLength(1);
    expect(value).toContain("Módulos formativos — Informática");
    expect(value).toContain("Promedio de P1: 74.5");
    expect(value).toContain("Buen avance.");
    expect(value).toContain('data-recoveries="false"');
  });
  it("lleva la recuperación a las columnas de su materia", () => {
    const [subject] = reportCardDocument().subjects;
    const recovery = {
      status: "Failed",
      completive: { finalShare: 30, examScore: 61, examShare: 30.5, result: 60.5 },
      extraordinary: { finalShare: 18, examScore: 51, examShare: 35.7, result: 53.7 },
    };
    const value = html({ subjects: [{ ...subject, final: 60, recovery }] });
    for (const score of [61, 30.5, 60.5, 51, 35.7, 53.7]) expect(value).toContain(`>${score}</td>`);
    expect(value).toContain('data-recoveries="true"');
  });
  it("sin técnica no menciona nada técnico", () => {
    expect(html({ technicalTrackName: null, technicalSubjects: [] })).not.toMatch(
      /técnic|formativos/i,
    );
  });
});

describe("lista de secciones", () => {
  const list = (canRead: boolean, sections = 1) =>
    renderToStaticMarkup(
      createElement(ReportCardListWorkspace, {
        canRead,
        problem: null,
        list: canRead
          ? {
              academicYearId: "y1",
              academicYearName: "2026-2027",
              sections: Array.from({ length: sections }, (_, index) => ({
                sectionId: `s${index}`,
                sectionLabel: `Sección ${index}`,
                studentCount: 2,
                tutorName: null,
                isTutor: false,
                periods: periodStatuses(),
              })),
            }
          : null,
      }),
    );
  it("pagina de doce en doce y enlaza cada sección", () => {
    const html = list(true, 13);
    expect(html.match(/href="\/report-cards\//g)).toHaveLength(12);
    expect(html).toContain("Página 1 de 2");
    expect(html).toContain("Sin tutor asignado");
  });
  it("distingue sin secciones de sin acceso", () => {
    expect(list(true, 0)).toContain("No tienes boletines para ver");
    expect(list(false)).toContain("Sin acceso a Boletines");
  });
});

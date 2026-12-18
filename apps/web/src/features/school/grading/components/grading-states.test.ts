import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { GradingPanel } from "./grading-panel";
import { gradingData } from "../tests/grading-test-data";
import { FinalReviewWorkspace } from "../../report-cards/components/final-review-workspace";
import { finalData, finalSnapshot } from "../../report-cards/tests/final-review-test-data";
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
describe("interfaces de calificaciones y cierre final", () => {
  it("no expone una nota ni su historial de una fila con propiedad bloqueada", () => {
    const data = gradingData();
    data.workspace!.gradebookRows = [
      {
        ...data.workspace!.gradebookRows[0],
        ownershipBlocked: true,
        numericScore: 88,
        periodScores: { P1: 88 },
        finalScore: 88,
      },
    ];
    const html = renderToStaticMarkup(createElement(GradingPanel, { data }));
    expect(html).toContain("Sin acceso");
    expect(html).not.toContain('type="number"');
    expect(html).not.toContain(">88<");
  });
  it("una rectificación mantiene historial consultable sin abrir revisión actual ni aprobación", () => {
    const data = finalData();
    data.workspace!.canReview = false;
    data.workspace!.snapshots = [finalSnapshot()];
    data.workspace!.students[0].studentFullName = "Nombre nuevo restringido";
    const html = renderToStaticMarkup(createElement(FinalReviewWorkspace, { data }));
    expect(html).toContain("Boletas finales publicadas");
    expect(html).toContain("Consultar boleta");
    expect(html).toContain("Ángel Pérez");
    expect(html).not.toContain("Nombre nuevo restringido");
    expect(html).not.toContain("Revisar materias");
  });
  it("el docente captura el período en una planilla paginada de diez filas", () => {
    const html = renderToStaticMarkup(createElement(GradingPanel, { data: gradingData() }));
    expect(html).toContain("Matemáticas");
    expect(html).toContain('aria-label="Buscar estudiantes para calificar"');
    expect(html).toContain('aria-label="Planilla de calificaciones"');
    expect(html.match(/<li[^>]*role="row"/g)).toHaveLength(10);
    expect(html.match(/type="number"/g)).toHaveLength(10);
    expect(html).toContain("Calificación de P1 de Ángel Pérez");
    expect(html).toContain("1–10 de 23 estudiantes");
    expect(html).toContain("Página 1 de 3");
    expect(html).toContain("Sin nota");
    expect(html).toContain('data-open="false"');
    expect(html).not.toContain("Aprobar revisión final");
    expect(html).not.toContain('value="FINAL"');
  });
  it("publicado deja notas de sólo lectura y no ofrece corrección", () => {
    const data = gradingData();
    data.workspace!.canRecord = false;
    data.workspace!.canReopen = true;
    data.workspace!.gradebookRows.forEach((row) => {
      row.isLocked = true;
      row.numericScore = 82;
    });
    data.workspace!.periodPublications = [
      {
        periodCode: "P1",
        isPublished: true,
        publicationId: "pub",
        versionNumber: 2,
        publishedAtUtc: "2026-12-01T12:00:00Z",
      },
    ];
    const html = renderToStaticMarkup(createElement(GradingPanel, { data }));
    expect(html).toContain("publicado · v2");
    expect(html).not.toContain("Corregir");
    expect(html.match(/type="number"[^>]*disabled=""/g)).toHaveLength(10);
    expect(html).toContain("Publicada");
    expect(html).not.toContain("Guardar notas");
  });
  it("el gate impide mostrar notas nuevas aunque un payload defectuoso las incluya", () => {
    const data = finalData();
    data.workspace!.canReview = false;
    data.workspace!.canApprove = true;
    data.workspace!.canPublish = true;
    const html = renderToStaticMarkup(createElement(FinalReviewWorkspace, { data }));
    expect(html).toContain("La sección aún no está lista");
    expect(html).not.toContain("Ángel Pérez");
    expect(html).not.toContain("Revisar materias");
    expect(html).not.toContain("Aprobar revisión final");
  });
  it("la revisión final está paginada y sus acciones son diferentes", () => {
    const data = finalData();
    data.workspace!.approvedReviewId = "review";
    data.workspace!.canApprove = false;
    data.workspace!.canPublish = true;
    const html = renderToStaticMarkup(createElement(FinalReviewWorkspace, { data }));
    expect(html.match(/<li /g)).toHaveLength(10);
    expect(html).toContain("Revisión aprobada");
    expect(html).toContain("Publicar boletas finales");
    expect(html).toContain("Página 1 de 3");
    expect(html).not.toContain('type="number"');
  });
});

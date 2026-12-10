import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PendingFinalPublications } from "./pending-final-publications";
import { pendingFinalPublications } from "../tests/final-review-test-data";

describe("desglose de publicaciones pendientes", () => {
  it("agrupa los períodos por materia y conserva el motivo que devuelve el servidor", () => {
    const publications = pendingFinalPublications();
    publications[1].reasonCode = "RosterChanged";
    publications[1].reason = "La matrícula cambió desde la publicación anterior.";
    const html = renderToStaticMarkup(
      createElement(PendingFinalPublications, { publications, expanded: true }),
    );
    expect(html.match(/Matemáticas/g)).toHaveLength(1);
    expect(html).toContain("P2");
    expect(html).toContain("P4");
    expect(html).toContain(publications[1].reason);
    expect(html).toContain("<details open=");
    expect(html).not.toContain("RosterChanged");
    expect(html).not.toContain("P1");
    expect(html).not.toContain("P3");
  });
  it("no inventa pendientes cuando el servidor devuelve una lista vacía", () => {
    expect(
      renderToStaticMarkup(createElement(PendingFinalPublications, { publications: [] })),
    ).toBe("");
  });
  it("escapa los nombres y motivos sin interpretar HTML", () => {
    const publications = pendingFinalPublications();
    publications[0].subjectName = "<script>alert(1)</script>";
    publications[0].reason = "<img src=x onerror=alert(1)>";
    const html = renderToStaticMarkup(createElement(PendingFinalPublications, { publications }));
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<img");
  });
});

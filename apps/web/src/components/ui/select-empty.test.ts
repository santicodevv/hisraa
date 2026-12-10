import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Select, type SelectProps } from "./select";

function renderSelect(overrides: Partial<SelectProps<string>> = {}) {
  const html = renderToStaticMarkup(
    createElement(Select<string>, {
      "aria-label": "Responsable",
      value: "",
      options: [],
      onValueChange: () => {},
      ...overrides,
    }),
  );
  const trigger = html.match(/<button\b[^>]*>/)?.[0];
  expect(trigger).toBeDefined();
  return { html, trigger: trigger! };
}

describe("selector sin opciones", () => {
  it("conserva deshabilitado el selector vacío por defecto", () => {
    expect(renderSelect().trigger).toContain('disabled=""');
  });

  it("permite abrir el estado vacío explícito y no inventa opciones seleccionables", () => {
    const message = "Todos los responsables ya están vinculados.";
    const { trigger, html } = renderSelect({
      searchable: true,
      allowEmpty: true,
      emptyMessage: message,
    });
    expect(trigger).not.toContain('disabled=""');
    expect(html).toContain('role="status"');
    expect(html).toContain(message);
    expect(html).not.toContain('role="option"');
  });

  it("respeta el bloqueo explícito de guardado aunque permita el estado vacío", () => {
    expect(renderSelect({ allowEmpty: true, disabled: true }).trigger).toContain('disabled=""');
  });

  it("mantiene disponible la selección normal cuando existen opciones", () => {
    const { trigger, html } = renderSelect({
      options: [{ value: "guardian", label: "Responsable disponible" }],
    });
    expect(trigger).not.toContain('disabled=""');
    expect(html).toContain('role="option"');
    expect(html).toContain("Responsable disponible");
  });
});

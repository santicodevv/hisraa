import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { DatePicker } from "./date-picker";

describe("selector de fecha personalizado", () => {
  it("ofrece calendario dialog top-layer, nombre accesible y valor ISO para formularios", () => {
    const html = renderToStaticMarkup(
      createElement(DatePicker, {
        value: "1995-01-01",
        name: "birthDate",
        "aria-label": "Nacimiento",
        onValueChange: vi.fn(),
      }),
    );
    expect(html).toContain('data-ui="date-picker"');
    expect(html).toContain('popover="auto"');
    expect(html).toContain('role="grid"');
    expect(html).toContain('aria-label="Año"');
    expect(html).toContain('aria-label="Mes"');
    expect(html).toContain('type="hidden" name="birthDate" value="1995-01-01"');
    expect(html).not.toContain('type="date"');
    expect(html).not.toContain('type="datetime-local"');
  });
  it("permite fecha/hora con controles propios y aplicación explícita sin perder el string", () => {
    const html = renderToStaticMarkup(
      createElement(DatePicker, {
        type: "datetime-local",
        name: "startsAt",
        value: "2026-12-03T18:45",
        "aria-label": "Inicio",
        onValueChange: vi.fn(),
      }),
    );
    expect(html).toContain('value="2026-12-03T18:45"');
    expect(html).toContain('aria-label="Hora"');
    expect(html).toContain('aria-label="Minutos"');
    expect(html).toContain("Aplicar");
    expect(html).not.toContain('type="time"');
  });
  it("conserva deshabilitado, error y descripción del formulario", () => {
    const html = renderToStaticMarkup(
      createElement(DatePicker, {
        value: "",
        disabled: true,
        required: true,
        "aria-invalid": true,
        "aria-describedby": "fecha-error",
        "aria-label": "Fecha",
        onValueChange: vi.fn(),
      }),
    );
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain('aria-describedby="fecha-error"');
    expect(html).toContain('disabled=""');
    expect(html).not.toContain(">Limpiar<");
  });
});

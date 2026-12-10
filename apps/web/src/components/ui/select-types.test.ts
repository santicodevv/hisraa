import { describe, expect, it } from "vitest";
import { filterSelectOptions } from "./select-types";

const options = [
  { value: "one", label: "1.º de Primaria A · 2026-2027 · 12 cupos" },
  { value: "two", label: "Educación Inicial B · 2026-2027 · 4 cupos" },
  { value: "three", label: "2.º de Primaria C · 2025-2026 · 8 cupos" },
] as const;

describe("búsqueda del selector", () => {
  it("conserva opciones y orden al abrir sin búsqueda", () => {
    expect(filterSelectOptions(options, "  ")).toBe(options);
    expect(filterSelectOptions([], "Primaria")).toEqual([]);
  });

  it("ignora acentos, mayúsculas y espacios exteriores", () => {
    expect(filterSelectOptions(options, "  EDUCACION  ")).toEqual([options[1]]);
  });

  it("combina grado y año sin exigir el orden del texto de la opción", () => {
    expect(filterSelectOptions(options, "2026-2027 primaria")).toEqual([options[0]]);
  });

  it("devuelve las opciones originales para seleccionar sus valores reales", () => {
    const filtered = filterSelectOptions(options, "Inicial");
    expect(filtered[0]).toBe(options[1]);
    expect(filtered[0].value).toBe("two");
    expect(options).toHaveLength(3);
  });

  it("representa una búsqueda sin coincidencias sin inventar opciones", () => {
    expect(filterSelectOptions(options, "Secundaria")).toEqual([]);
  });
});

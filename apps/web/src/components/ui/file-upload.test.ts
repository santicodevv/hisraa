import { createElement, type ChangeEvent } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FileUpload } from "./file-upload";
import { useFileUpload } from "./hooks/use-file-upload";

afterEach(() => vi.unstubAllGlobals());
const props = {
  id: "cedula-qa",
  label: "Cédula en PDF",
  accept: ".pdf,application/pdf",
  file: null,
  onFileChange: vi.fn(),
};

describe("selector de archivo en español", () => {
  it("presenta selección vacía en español y conserva input nativo etiquetado", () => {
    const html = renderToStaticMarkup(createElement(FileUpload, props));
    expect(html).toContain("Elegir archivo");
    expect(html).toContain("Ningún archivo seleccionado");
    expect(html).toContain('type="file"');
    expect(html).toContain('aria-labelledby="cedula-qa-label"');
    expect(html).toContain('for="cedula-qa"');
    expect(html).toContain('accept=".pdf,application/pdf"');
    expect(html).not.toContain("Choose File");
    expect(html).not.toContain("No file chosen");
  });
  it("muestra nombre largo, tamaño, cambiar y quitar sin añadir un submit", () => {
    const name = "cedula_con_nombre_extenso_".repeat(6) + ".pdf";
    const file = new File([new Uint8Array(2048)], name);
    const html = renderToStaticMarkup(createElement(FileUpload, { ...props, file }));
    expect(html).toContain(name);
    expect(html).toContain("2 KB");
    expect(html).toContain("Cambiar archivo");
    expect(html).toContain('aria-label="Quitar archivo de cédula en pdf"');
    expect(html).toContain('type="button"');
    expect(html).not.toContain('type="submit"');
  });
  it("expone disabled, ayudas y error al input real", () => {
    const file = new File(["test"], "cedula.pdf");
    const html = renderToStaticMarkup(
      createElement(FileUpload, {
        ...props,
        file,
        disabled: true,
        invalid: true,
        describedBy: "ayuda error",
      }),
    );
    expect(html).toMatch(/<input[^>]*disabled=""/);
    expect(html).toMatch(/<button[^>]*disabled=""/);
    expect(html).toContain('aria-describedby="cedula-qa-selection ayuda error"');
    expect(html).toContain('aria-invalid="true"');
  });
});

describe("selección y retirada de archivo", () => {
  function handlers(change: (file: File | null) => void) {
    let result: ReturnType<typeof useFileUpload> | undefined;
    function Harness() {
      result = useFileUpload("cedula-qa", change);
      return null;
    }
    renderToStaticMarkup(createElement(Harness));
    if (!result) throw new Error("Faltan los manejadores de archivo.");
    return result;
  }
  it("cancelar el diálogo conserva la selección y elegir permite repetir el mismo archivo", () => {
    const changed = vi.fn();
    const events = handlers(changed);
    const cancelled = {
      currentTarget: { files: [], value: "" },
    } as unknown as ChangeEvent<HTMLInputElement>;
    events.change(cancelled);
    expect(changed).not.toHaveBeenCalled();
    const file = new File(["test"], "cedula.pdf");
    const selected = {
      currentTarget: { files: [file], value: "ruta-ficticia" },
    } as unknown as ChangeEvent<HTMLInputElement>;
    events.change(selected);
    expect(changed).toHaveBeenCalledWith(file);
    expect(selected.currentTarget.value).toBe("");
  });
  it("quitar limpia el archivo y devuelve el foco al selector nativo", () => {
    const changed = vi.fn();
    const focus = vi.fn();
    const lookup = vi.fn().mockReturnValue({ focus });
    vi.stubGlobal("document", { getElementById: lookup });
    handlers(changed).clear();
    expect(changed).toHaveBeenCalledWith(null);
    expect(lookup).toHaveBeenCalledWith("cedula-qa");
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
  });
});

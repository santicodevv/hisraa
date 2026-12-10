import { describe, expect, it } from "vitest";
import { MAX_GUARDIAN_FILE_BYTES, validateGuardianDocumentFiles } from "./guardian-documents";

describe("selección de documentos de responsables", () => {
  const pdf = new File(["%PDF-test"], "cedula.pdf", { type: "application/pdf" });
  const image = new File(["test"], "frente.jpg", { type: "image/jpeg" });
  it("acepta un PDF o las dos caras en JPG/PNG", () => {
    expect(validateGuardianDocumentFiles("pdf", [pdf])).toBeNull();
    expect(
      validateGuardianDocumentFiles("images", [
        image,
        new File(["test"], "reverso.png", { type: "image/png" }),
      ]),
    ).toBeNull();
  });
  it("requiere ambas caras cuando se eligen fotos", () => {
    expect(validateGuardianDocumentFiles("images", [image, null])).toContain("frente");
    expect(validateGuardianDocumentFiles("pdf", [null])).toContain("PDF");
  });
  it("rechaza formatos ajenos, archivos vacíos y extensiones incompatibles", () => {
    expect(validateGuardianDocumentFiles("pdf", [image])).toContain("PDF");
    expect(validateGuardianDocumentFiles("images", [pdf, image])).toContain("JPG");
    expect(validateGuardianDocumentFiles("pdf", [new File([], "cedula.pdf")])).toContain("vacío");
    expect(
      validateGuardianDocumentFiles("pdf", [new File(["x"], "cedula.pdf", { type: "text/html" })]),
    ).toContain("PDF");
  });
  it("limita cada archivo a 10 MB", () => {
    const large = new File([new Uint8Array(MAX_GUARDIAN_FILE_BYTES + 1)], "cedula.pdf", {
      type: "application/pdf",
    });
    expect(validateGuardianDocumentFiles("pdf", [large])).toContain("10 MB");
  });
});

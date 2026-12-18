import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { useGuardianDocuments } from "../hooks/use-guardian-documents";
import type {
  GuardianDocumentStatus,
  GuardianIdentityFileDto,
} from "../schemas/guardian-documents";
import { GuardianDocumentsPanel } from "./guardian-documents-panel";

const file: GuardianIdentityFileDto = {
  slot: "Pdf",
  id: "archivo-qa",
  originalFileName: "cedula-qa.pdf",
  contentType: "application/pdf",
  sizeBytes: 512,
  createdAtUtc: "2026-11-27T12:00:00Z",
};
function Harness({
  read = true,
  manage = false,
  status = "PendingReview",
  preview = false,
  replacing = false,
  invalid = false,
  serverError = false,
}: {
  read?: boolean;
  manage?: boolean;
  status?: GuardianDocumentStatus;
  preview?: boolean;
  replacing?: boolean;
  invalid?: boolean;
  serverError?: boolean;
}) {
  const state = useGuardianDocuments({ csrfToken: "csrf-qa", canRead: read, canManage: manage });
  return createElement(GuardianDocumentsPanel, {
    state: {
      ...state,
      isReplacing: replacing,
      fileError: invalid ? "Selecciona una foto del frente y otra del reverso." : null,
      problem: serverError
        ? {
            status: 409,
            title: "GuardianDocument.VersionConflict",
            detail: "Otra persona actualizó el documento.",
            traceId: "traza-interna",
          }
        : null,
      guardian: { id: "responsable-qa", fullName: "Responsable QA" },
      document: {
        guardianId: "responsable-qa",
        status,
        version: status === "PendingDocument" ? null : "version-qa",
        files: status === "PendingDocument" ? [] : [file],
        verifiedAtUtc: null,
        verifiedByUserId: null,
      },
      preview: preview ? { url: "blob:https://colegio-a.example.test/archivo-qa", file } : null,
    },
  });
}

describe("documentos privados del responsable", () => {
  it("oculta toda la superficie sin permiso de documentos", () => {
    expect(renderToStaticMarkup(createElement(Harness, { read: false, manage: true }))).toBe("");
  });
  it("permite consultar sin mostrar carga ni verificación a lectores", () => {
    const html = renderToStaticMarkup(createElement(Harness));
    expect(html).toContain("Ver documento");
    expect(html).toContain("Pendiente de revisión");
    expect(html).not.toContain('type="file"');
    expect(html).not.toContain("Marcar como verificado");
  });
  it("separa la revisión de los archivos del formulario de reemplazo", () => {
    const html = renderToStaticMarkup(createElement(Harness, { manage: true }));
    expect(html).toContain("Documento actual");
    expect(html).not.toContain('type="file"');
    expect(html).toContain("no verifica la identidad automáticamente");
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Marcar como verificado<\/button>/);
  });
  it("representa ausencia de documento como pendiente y solicita fotos de frente y reverso sin PDF", () => {
    const html = renderToStaticMarkup(
      createElement(Harness, { manage: true, status: "PendingDocument" }),
    );
    expect(html).toContain("Pendiente de documento");
    expect(html).toContain("Guardar documentos");
    expect(html).toContain("completar este paso después");
    expect(html).toContain("Frente de la cédula");
    expect(html).toContain("Reverso de la cédula");
    expect(html).toContain("Elegir foto del frente");
    expect(html).toContain("Elegir foto de atrás");
    expect(html).not.toContain("guardian-identity-format");
    expect(html).not.toContain("application/pdf");
    expect(html).not.toContain("Marcar como verificado");
  });
  it("abre el reemplazo explícitamente sin duplicar revisión y enlaza el error al archivo", () => {
    const html = renderToStaticMarkup(
      createElement(Harness, { manage: true, replacing: true, invalid: true }),
    );
    expect(html).toContain("Cancelar reemplazo");
    expect(html).toContain("quedarán pendientes de revisión");
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain("guardian-identity-upload-error");
    expect(html).not.toContain("Marcar como verificado");
  });
  it("muestra un error legible conservando el detalle recibido", () => {
    const html = renderToStaticMarkup(createElement(Harness, { serverError: true }));
    expect(html).toContain('role="alert"');
    expect(html).toContain("Otra persona actualizó el documento.");
    expect(html).not.toContain("GuardianDocument.VersionConflict");
    expect(html).not.toContain("Trace ID");
    expect(html).not.toContain("traza-interna");
  });
  it("ofrece consulta PDF privada con descarga alternativa sin URL pública", () => {
    const html = renderToStaticMarkup(createElement(Harness, { preview: true }));
    expect(html).toContain('src="blob:https://colegio-a.example.test/archivo-qa"');
    expect(html).toContain("Descargar documento");
    expect(html).toContain("Si tu navegador no muestra");
    expect(html).not.toContain("access_token");
  });
});

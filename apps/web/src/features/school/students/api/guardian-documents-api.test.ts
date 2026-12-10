import { afterEach, describe, expect, it, vi } from "vitest";
import {
  fetchGuardianIdentityFile,
  saveGuardianIdentityDocument,
  verifyGuardianIdentityDocument,
} from "./guardian-documents-api";

afterEach(() => vi.unstubAllGlobals());
describe("documentos privados mediante BFF", () => {
  it("envía multipart con CSRF y deja que el navegador genere el boundary", async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json({ status: "PendingReview" }));
    vi.stubGlobal("fetch", fetcher);
    const body = new FormData();
    body.set("pdf", new File(["%PDF-test"], "cedula.pdf"));
    body.set("expectedVersion", "version-previa");
    await saveGuardianIdentityDocument("responsable", body, "csrf-prueba");
    const [url, init] = fetcher.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/bff/tenant/students/guardians/responsable/identity-document");
    expect(init.method).toBe("PUT");
    expect(init.body).toBe(body);
    const headers = new Headers(init.headers);
    expect(headers.get("X-CSRF-Token")).toBe("csrf-prueba");
    expect(headers.has("Content-Type")).toBe(false);
    expect(headers.has("Authorization")).toBe(false);
    expect(headers.has("X-Tenant-Id")).toBe(false);
  });
  it("recupera bytes del endpoint dedicado sin convertirlos a JSON", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(
        new Response(new Uint8Array([0, 255, 4]), { headers: { "Content-Type": "image/png" } }),
      );
    vi.stubGlobal("fetch", fetcher);
    const result = await fetchGuardianIdentityFile("../otro?tenantId=x", "archivo/ajeno");
    expect(fetcher.mock.calls[0][0]).toContain(
      `${encodeURIComponent("../otro?tenantId=x")}/identity-document/files/${encodeURIComponent("archivo/ajeno")}`,
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.type).toBe("image/png");
      expect(new Uint8Array(await result.data.arrayBuffer())).toEqual(new Uint8Array([0, 255, 4]));
    }
  });
  it("propaga errores privados sin intentar mostrarlos como documento", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(Response.json({ title: "No autorizado", status: 403 }, { status: 403 })),
    );
    expect(await fetchGuardianIdentityFile("responsable", "archivo")).toMatchObject({
      ok: false,
      status: 403,
      problem: { title: "No autorizado" },
    });
  });
  it("verifica la versión revisada con CSRF sin cambios implícitos de identidad", async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json({ status: "Verified" }));
    vi.stubGlobal("fetch", fetcher);
    await verifyGuardianIdentityDocument("responsable", "version-revisada", "csrf-prueba");
    expect(fetcher.mock.calls[0][0]).toContain("/identity-document/verify");
    expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual({
      expectedVersion: "version-revisada",
    });
  });
});

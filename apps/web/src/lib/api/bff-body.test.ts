import { describe, expect, it } from "vitest";
import { BffBodyTooLargeError, readBoundedBody } from "./bff-body";

describe("límite de cargas multipart en el BFF", () => {
  it("rechaza el tamaño declarado antes de leer el cuerpo", async () => {
    const request = new Request("https://colegio-a.example.test/api/bff/tenant", {
      method: "PUT",
      body: "abcd",
      headers: { "Content-Length": "99" },
    });
    await expect(readBoundedBody(request, 4)).rejects.toBeInstanceOf(BffBodyTooLargeError);
    expect(request.bodyUsed).toBe(false);
  });
  it("limita el contenido real aunque falte o sea falsa la longitud declarada", async () => {
    for (const headers of [new Headers(), new Headers({ "Content-Length": "1" })]) {
      const request = new Request("https://colegio-a.example.test", {
        method: "PUT",
        body: "abcde",
        headers,
      });
      await expect(readBoundedBody(request, 4)).rejects.toBeInstanceOf(BffBodyTooLargeError);
    }
  });
  it("conserva exactamente los bytes binarios permitidos", async () => {
    const bytes = new Uint8Array([0, 255, 19, 42]);
    const request = new Request("https://colegio-a.example.test", { method: "PUT", body: bytes });
    expect(new Uint8Array(await readBoundedBody(request, 4))).toEqual(bytes);
  });
});

describe("tope de cuerpo en Vercel", () => {
  it("limita a 4 MB con mensaje en español cuando VERCEL=1", async () => {
    const { getMaxProxiedBodyBytes, bodyLimitDetail, MAX_MULTIPART_BODY_BYTES } =
      await import("./bff-body");
    expect(getMaxProxiedBodyBytes({ VERCEL: "1" })).toBe(4 * 1024 * 1024);
    expect(getMaxProxiedBodyBytes({})).toBe(MAX_MULTIPART_BODY_BYTES);
    expect(bodyLimitDetail({ VERCEL: "1" })).toContain("4 MB");
  });
  it("rechaza un cuerpo de 5 MB con el tope de Vercel", async () => {
    const { getMaxProxiedBodyBytes } = await import("./bff-body");
    const request = new Request("https://x.test/api/bff/tenant", {
      method: "POST",
      body: new Uint8Array(5 * 1024 * 1024),
    });
    await expect(
      readBoundedBody(request, getMaxProxiedBodyBytes({ VERCEL: "1" })),
    ).rejects.toBeInstanceOf(BffBodyTooLargeError);
  });
});

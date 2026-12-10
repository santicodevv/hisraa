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

import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { applyInternalApiKey, getApiBaseUrl, internalApiHeaders } from "./internal-api";

describe("cabeceras internas hacia la API", () => {
  it("agrega X-Internal-Api-Key cuando está configurada", () => {
    expect(internalApiHeaders({ INTERNAL_API_KEY: " k ".padEnd(40, "x") })).toHaveProperty(
      "X-Internal-Api-Key",
    );
  });
  it("no agrega nada sin clave (desarrollo local)", () => {
    expect(internalApiHeaders({})).toEqual({});
  });
  it("descarta la clave enviada por el cliente", () => {
    const headers = new Headers({ "x-internal-api-key": "forged" });
    expect(applyInternalApiKey(headers, {}).get("x-internal-api-key")).toBeNull();
    const real = applyInternalApiKey(new Headers({ "X-Internal-Api-Key": "forged" }), {
      INTERNAL_API_KEY: "real-key",
    });
    expect(real.get("x-internal-api-key")).toBe("real-key");
  });
  it("normaliza la URL base", () => {
    expect(getApiBaseUrl({ API_BASE_URL: "https://api.hisraa.com/" })).toBe(
      "https://api.hisraa.com",
    );
  });
});

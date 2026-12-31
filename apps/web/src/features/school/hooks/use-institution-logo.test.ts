import { describe, expect, it } from "vitest";
import { settledLogoStatus } from "./use-institution-logo";

describe("logo que termina antes de activarse la página", () => {
  it("si falló, permite mostrar el logo de Hisraa", () => {
    expect(settledLogoStatus({ complete: true, naturalWidth: 0 })).toBe("failed");
  });
  it("si cargó, deja de estar oculto", () => {
    expect(settledLogoStatus({ complete: true, naturalWidth: 512 })).toBe("loaded");
  });
  it("si sigue cargando, espera los eventos de la imagen", () => {
    expect(settledLogoStatus({ complete: false, naturalWidth: 0 })).toBe("pending");
  });
});

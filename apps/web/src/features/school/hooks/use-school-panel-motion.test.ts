import { describe, expect, it, vi } from "vitest";
import { completePanelExit } from "./use-school-panel-motion";

function deferred() {
  let resolve!: () => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<void>((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  return { promise, resolve, reject };
}

describe("salida del panel escolar", () => {
  it("libera el diálogo una sola vez cuando terminan panel y fondo", async () => {
    const panel = deferred();
    const backdrop = deferred();
    const close = vi.fn();
    const result = completePanelExit([panel.promise, backdrop.promise], () => true, close);
    backdrop.resolve();
    await Promise.resolve();
    expect(close).not.toHaveBeenCalled();
    panel.resolve();
    expect(await result).toBe(true);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it("no deja el cierre pendiente cuando el navegador cancela la animación", async () => {
    const panel = deferred();
    const close = vi.fn();
    const result = completePanelExit([panel.promise], () => true, close);
    panel.reject(new Error("Animación cancelada por movimiento reducido"));
    expect(await result).toBe(true);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it("evita cerrar o navegar tarde después de desmontarse", async () => {
    const panel = deferred();
    const close = vi.fn();
    let mounted = true;
    const result = completePanelExit([panel.promise], () => mounted, close);
    mounted = false;
    panel.reject(new Error("Panel desmontado"));
    expect(await result).toBe(false);
    expect(close).not.toHaveBeenCalled();
  });

  it("cierra sin temporizadores cuando no hay animaciones", async () => {
    const close = vi.fn();
    expect(await completePanelExit([], () => true, close)).toBe(true);
    expect(close).toHaveBeenCalledTimes(1);
  });
});

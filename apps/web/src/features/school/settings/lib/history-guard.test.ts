import { describe, expect, it, vi } from "vitest";
import { guardHistory } from "./history-guard";

/** Historial mínimo: `entries` son direcciones y Atrás avisa como lo hace el navegador. */
function setup(answer: boolean, entries = ["/members", "/settings"]) {
  let index = entries.indexOf("/settings");
  let listener: (() => void) | null = null;
  const location = { href: "/settings", pathname: "/settings", search: "" };
  const go = (delta: number) => {
    if (!entries[index + delta]) return;
    index += delta;
    location.pathname = entries[index];
    listener?.();
  };
  const history = {
    state: { tree: 1 },
    back: () => go(-1),
    forward: () => go(1),
    pushState: vi.fn((_state: unknown, _title: string, href: string) => {
      entries.splice(index + 1, entries.length, href);
      index += 1;
      location.pathname = href;
    }),
  };
  let dirty = false;
  const confirm = vi.fn(() => answer);
  const guard = guardHistory(
    {
      location,
      history,
      addEventListener: (_type: string, handler: () => void) => (listener = handler),
      removeEventListener: () => (listener = null),
    } as unknown as Parameters<typeof guardHistory>[0],
    () => !dirty || confirm(),
  );
  return {
    history,
    location,
    confirm,
    release: guard.release,
    edit: () => {
      dirty = true;
      guard.arm();
    },
    save: () => (dirty = false),
  };
}

describe("aviso al usar Atrás o Adelante", () => {
  it("se queda en la pantalla cada vez que la persona no acepta salir", () => {
    const page = setup(false);
    page.edit();
    page.history.back();
    page.history.back();
    expect(page.location.pathname).toBe("/settings");
    expect(page.confirm).toHaveBeenCalledTimes(2);
    expect(page.history.pushState).toHaveBeenLastCalledWith({ tree: 1 }, "", "/settings");
  });

  it("sale a la pantalla anterior si acepta, con una sola pregunta", () => {
    const page = setup(true);
    page.edit();
    page.history.back();
    expect(page.location.pathname).toBe("/members");
    expect(page.confirm).toHaveBeenCalledTimes(1);
  });

  it("después de guardar, Atrás sale con una sola pulsación y sin preguntar", () => {
    const page = setup(false);
    page.edit();
    page.save();
    page.history.back();
    expect(page.location.pathname).toBe("/members");
    expect(page.confirm).not.toHaveBeenCalled();
  });

  it("al editar, Adelante deja de tener destino", () => {
    const page = setup(true, ["/members", "/settings", "/roles"]);
    page.edit();
    page.history.forward();
    expect(page.location.pathname).toBe("/settings");
  });

  it("sin cambios no toca el historial", () => {
    const page = setup(false);
    page.history.back();
    expect(page.location.pathname).toBe("/members");
    expect(page.history.pushState).not.toHaveBeenCalled();
  });
});

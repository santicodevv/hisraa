import { describe, expect, it } from "vitest";
import { selectNotificationDialog } from "./notification-host";

function dialog(modal = true, open = true, connected = true): HTMLDialogElement {
  return { open, isConnected: connected, matches: () => modal } as unknown as HTMLDialogElement;
}
const focusedIn = (target: HTMLDialogElement) => ({ closest: () => target }) as unknown as Element;

describe("host de notificaciones sobre diálogos nativos", () => {
  it("usa el modal abierto más recientemente aunque no sea el último del DOM", () => {
    const a = dialog(),
      b = dialog();
    expect(selectNotificationDialog([a, b], [b, a], null)).toBe(a);
  });
  it("usa el diálogo más próximo al foco en modales anidados", () => {
    const outer = dialog(),
      inner = dialog();
    expect(selectNotificationDialog([outer, inner], [outer, inner], focusedIn(inner))).toBe(inner);
  });
  it("conserva el host durante la animación mientras open siga activo", () => {
    const closing = dialog();
    expect(selectNotificationDialog([closing], [closing], null)).toBe(closing);
  });
  it("regresa al modal anterior o a body cuando se cierra o desmonta el activo", () => {
    const a = dialog(),
      closed = dialog(true, false),
      removed = dialog(true, true, false);
    expect(selectNotificationDialog([a, closed, removed], [a, closed, removed], null)).toBe(a);
    expect(selectNotificationDialog([closed, removed], [closed, removed], null)).toBeNull();
  });
  it("no usa un diálogo no modal ni el foco de otro contexto", () => {
    const a = dialog(),
      other = dialog(false);
    expect(selectNotificationDialog([a, other], [a, other], focusedIn(other))).toBe(a);
  });
});

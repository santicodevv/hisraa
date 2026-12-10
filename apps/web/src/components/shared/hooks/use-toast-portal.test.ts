import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createToastPortalStore } from "../notification-portal-store";

class ElementStub {
  readonly nodeType = 1;
  readonly dataset: Record<string, string> = {};
  readonly style: Record<string, string> = {};
  children: ElementStub[] = [];
  parentElement: ElementStub | null = null;
  open = false;
  isConnected = true;
  constructor(readonly tagName: string) {}
  appendChild(child: ElementStub) {
    child.remove();
    this.children.push(child);
    child.parentElement = this;
  }
  remove() {
    if (this.parentElement)
      this.parentElement.children = this.parentElement.children.filter((item) => item !== this);
    this.parentElement = null;
  }
  contains(node: ElementStub): boolean {
    return node === this || this.children.some((child) => child.contains(node));
  }
  matches(selector: string) {
    return selector === ":modal"
      ? this.tagName === "DIALOG" && this.open
      : selector.includes("dialog") && this.tagName === "DIALOG";
  }
  closest(selector: string): ElementStub | null {
    return this.matches(selector) ? this : (this.parentElement?.closest(selector) ?? null);
  }
  querySelector(): null {
    return null;
  }
}

function setup() {
  const body = new ElementStub("BODY");
  const dialogs: ElementStub[] = [];
  const listeners = new Map<string, () => void>();
  let callback: MutationCallback | undefined;
  const disconnect = vi.fn();
  const observe = vi.fn();
  const documentStub = {
    body,
    activeElement: null as ElementStub | null,
    createElement: vi.fn(() => new ElementStub("DIV")),
    querySelectorAll: () => dialogs.filter((dialog) => dialog.open && dialog.isConnected),
    querySelector: () => null,
    addEventListener: (name: string, listener: () => void) => listeners.set(name, listener),
    removeEventListener: (name: string) => listeners.delete(name),
  };
  vi.stubGlobal("document", documentStub);
  vi.stubGlobal("window", { getComputedStyle: () => ({ fontFamily: "IBM Plex Sans" }) });
  vi.stubGlobal(
    "MutationObserver",
    class {
      constructor(fn: MutationCallback) {
        callback = fn;
      }
      observe = observe;
      disconnect = disconnect;
    },
  );
  const store = createToastPortalStore();
  const notify = vi.fn();
  expect(store.getServerSnapshot()).toBeNull();
  const cleanup = store.subscribe(notify);
  const root = store.getSnapshot() as unknown as ElementStub;
  const change = (target: ElementStub, type = "attributes", removedNodes: ElementStub[] = []) =>
    callback?.(
      [{ type, target, addedNodes: [], removedNodes } as unknown as MutationRecord],
      {} as MutationObserver,
    );
  const open = (parent: ElementStub = body) => {
    const dialog = new ElementStub("DIALOG");
    dialogs.push(dialog);
    parent.appendChild(dialog);
    dialog.open = true;
    change(dialog);
    return dialog;
  };
  return {
    body,
    root,
    documentStub,
    dialogs,
    listeners,
    disconnect,
    observe,
    change,
    open,
    cleanup,
    notify,
    store,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});
afterEach(() => vi.unstubAllGlobals());

describe("portal estable del toaster", () => {
  it("mueve el mismo contenedor entre body, modal y modal anidado sin recrear el toaster", () => {
    const s = setup();
    expect(s.root.parentElement).toBe(s.body);
    const outer = s.open();
    const form = new ElementStub("FORM");
    outer.appendChild(form);
    expect(s.root.parentElement).toBe(outer);
    const inner = s.open(outer);
    const input = new ElementStub("INPUT");
    inner.appendChild(input);
    s.documentStub.activeElement = input;
    s.listeners.get("focusin")?.();
    expect(s.root.parentElement).toBe(inner);
    expect(s.root.parentElement).not.toBe(form);
    // El cierre animado no elimina open: debe permanecer dentro del modal hasta su cierre nativo.
    s.change(inner);
    expect(s.root.parentElement).toBe(inner);
    inner.open = false;
    s.change(inner);
    expect(s.root.parentElement).toBe(outer);
    outer.open = false;
    s.change(outer);
    expect(s.root.parentElement).toBe(s.body);
    expect(s.documentStub.createElement).toHaveBeenCalledTimes(1);
    expect(s.notify).toHaveBeenCalledTimes(1);
    expect(s.store.getSnapshot()).toBe(s.root);
    expect(s.root.style.fontFamily).toBe("IBM Plex Sans");
    s.cleanup?.();
  });
  it("recupera el portal si el modal se desmonta sin close y limpia observadores y listeners", () => {
    const s = setup();
    const dialog = s.open();
    dialog.isConnected = false;
    dialog.remove();
    s.change(s.body, "childList", [dialog]);
    expect(s.root.parentElement).toBe(s.body);
    s.change(s.root, "childList");
    expect(s.root.parentElement).toBe(s.body);
    expect(s.observe).toHaveBeenCalledWith(
      s.body,
      expect.objectContaining({ attributeFilter: ["open"], childList: true }),
    );
    s.cleanup?.();
    expect(s.disconnect).toHaveBeenCalledOnce();
    expect(s.listeners.size).toBe(0);
    expect(s.root.parentElement).toBeNull();
    expect(s.store.getSnapshot()).toBeNull();
  });
});

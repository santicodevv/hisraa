import { createElement, type KeyboardEvent } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DatePickerProps } from "../date-picker-types";
import { useDatePicker } from "./use-date-picker";

const harness = vi.hoisted(() => ({
  states: [] as unknown[],
  refs: [] as { current: unknown }[],
  stateIndex: 0,
  refIndex: 0,
}));
vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  useState: (initial: unknown) => {
    const i = harness.stateIndex++;
    if (!(i in harness.states))
      harness.states[i] = typeof initial === "function" ? initial() : initial;
    return [
      harness.states[i],
      (next: unknown) => {
        harness.states[i] = typeof next === "function" ? next(harness.states[i]) : next;
      },
    ];
  },
  useRef: (initial: unknown) => {
    const i = harness.refIndex++;
    if (!(i in harness.refs)) harness.refs[i] = { current: initial };
    return harness.refs[i];
  },
  useEffect: () => {},
  useImperativeHandle: () => {},
}));

function render(props: DatePickerProps) {
  harness.stateIndex = 0;
  harness.refIndex = 0;
  let result: ReturnType<typeof useDatePicker> | undefined;
  function Harness() {
    result = useDatePicker(props);
    return null;
  }
  renderToStaticMarkup(createElement(Harness));
  if (!result) throw new Error("No se pudo crear el calendario de prueba.");
  return result;
}
function keyEvent(key: string, day = "2026-12-03") {
  return {
    key,
    shiftKey: false,
    currentTarget: { dataset: { day } },
    preventDefault: vi.fn(),
    stopPropagation: vi.fn(),
  } as unknown as KeyboardEvent<HTMLButtonElement>;
}
beforeEach(() => {
  harness.states.length = 0;
  harness.refs.length = 0;
  vi.stubGlobal("window", { innerWidth: 320, innerHeight: 640 });
});
afterEach(() => vi.unstubAllGlobals());

describe("interacción del calendario", () => {
  it("deshabilitado no abre el calendario ni captura Tab o el foco", () => {
    const props = {
      value: "2026-12-03",
      disabled: true,
      "aria-label": "Fecha",
      onValueChange: vi.fn(),
    };
    const state = render(props);
    const showPopover = vi.fn(),
      focus = vi.fn();
    state.triggerRef.current = { focus } as unknown as HTMLButtonElement;
    state.panelRef.current = { showPopover } as unknown as HTMLDivElement;
    state.toggle();
    const tab = keyEvent("Tab");
    state.onDayKeyDown(tab);
    state.onTriggerKeyDown(tab);
    state.onPanelKeyDown(tab as unknown as KeyboardEvent<HTMLDivElement>);
    expect(showPopover).not.toHaveBeenCalled();
    expect(tab.preventDefault).not.toHaveBeenCalled();
    expect(focus).not.toHaveBeenCalled();
  });
  it("mantiene abierto al pasar entre controles anidados y marca blur solo al salir", () => {
    class Target {}
    vi.stubGlobal("Node", Target);
    const inside = new Target(),
      outside = new Target();
    const blur = vi.fn(),
      hidePopover = vi.fn();
    const state = render({
      value: "2026-12-03",
      "aria-label": "Fecha",
      onBlur: blur,
      onValueChange: vi.fn(),
    });
    state.panelRef.current = {
      hidePopover,
      contains: (target: unknown) => target === inside,
    } as unknown as HTMLDivElement;
    state.onControlBlur({ relatedTarget: inside } as unknown as Parameters<
      typeof state.onControlBlur
    >[0]);
    expect(hidePopover).not.toHaveBeenCalled();
    expect(blur).not.toHaveBeenCalled();
    state.onControlBlur({ relatedTarget: outside } as unknown as Parameters<
      typeof state.onControlBlur
    >[0]);
    expect(hidePopover).toHaveBeenCalledOnce();
    expect(blur).toHaveBeenCalledOnce();
  });
  it("abrir/navegar/cerrar no emite fecha implícita y Escape restaura el foco", () => {
    const change = vi.fn();
    const props = { value: "", "aria-label": "Fecha", onValueChange: change };
    let s = render(props);
    const focus = vi.fn(),
      hidePopover = vi.fn(),
      showPopover = vi.fn();
    s.triggerRef.current = {
      focus,
      getBoundingClientRect: () => ({ left: 10, right: 200, top: 40, bottom: 88 }),
    } as unknown as HTMLButtonElement;
    s.panelRef.current = { showPopover, hidePopover, dataset: {} } as unknown as HTMLDivElement;
    s.toggle();
    s = render(props);
    expect(s.open).toBe(true);
    expect(change).not.toHaveBeenCalled();
    expect(s.position.width).toBeLessThanOrEqual(304);
    const event = keyEvent("Escape") as unknown as KeyboardEvent<HTMLDivElement>;
    s.onPanelKeyDown(event);
    expect(hidePopover).toHaveBeenCalled();
    expect(focus).toHaveBeenCalled();
    expect(change).not.toHaveBeenCalled();
  });
  it("selecciona una fecha válida y rechaza días fuera de límites o disabled", () => {
    const change = vi.fn();
    const props = {
      value: "2026-12-03",
      min: "2026-12-01",
      max: "2026-12-04",
      "aria-label": "Fecha",
      onValueChange: change,
    };
    render(props).choose("2026-12-05");
    expect(change).not.toHaveBeenCalled();
    render(props).choose("2026-12-04");
    expect(change).toHaveBeenCalledWith("2026-12-04");
    change.mockClear();
    render({ ...props, disabled: true }).choose("2026-12-04");
    expect(change).not.toHaveBeenCalled();
  });
  it("datetime conserva segundos, espera Aplicar y mueve el teclado desde el día enfocado", () => {
    const change = vi.fn();
    const props: DatePickerProps = {
      value: "2026-12-03T18:45:12.100",
      type: "datetime-local",
      "aria-label": "Fecha",
      onValueChange: change,
    };
    render(props).choose("2026-12-20");
    let s = render(props);
    expect(change).not.toHaveBeenCalled();
    expect(s.draftTime).toBe("18:45:12.100");
    s.onDayKeyDown(keyEvent("ArrowRight", "2026-12-20"));
    s = render(props);
    expect(s.activeDate).toBe("2026-12-21");
    s.commit();
    expect(change).toHaveBeenCalledWith("2026-12-20T18:45:12.100");
  });
  it("ajusta hora al escoger el día de un mínimo inclusivo y no altera el formulario al navegar", () => {
    const change = vi.fn();
    const props: DatePickerProps = {
      value: "",
      type: "datetime-local",
      min: "2026-12-03T14:30:00",
      max: "2026-12-03T18:00",
      "aria-label": "Fecha",
      onValueChange: change,
    };
    render(props).choose("2026-12-03");
    let s = render(props);
    expect(s.draftTime).toBe("14:30:00");
    expect(s.validDraft).toBe(true);
    s.shiftMonth(1);
    s = render(props);
    expect(change).not.toHaveBeenCalled();
    s.commit();
    expect(change).toHaveBeenCalledWith("2026-12-03T14:30:00");
  });
  it("permite saltar a un año antiguo sin limitarlo a un catálogo predefinido", () => {
    const change = vi.fn();
    const props = { value: "2026-12-03", "aria-label": "Nacimiento", onValueChange: change };
    render(props).changeYearText("1880");
    render(props).commitYear();
    expect(render(props).month).toBe("1880-12");
    expect(change).not.toHaveBeenCalled();
  });
});

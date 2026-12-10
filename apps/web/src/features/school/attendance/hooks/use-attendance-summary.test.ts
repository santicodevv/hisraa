import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAttendanceSummary } from "./use-attendance-summary";

const mocks = vi.hoisted(() => ({
  states: [] as unknown[],
  refs: [] as { current: unknown }[],
  index: 0,
  refIndex: 0,
  fetch: vi.fn(),
}));
vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  useEffect: () => {},
  useState: (initial: unknown) => {
    const index = mocks.index++;
    if (!(index in mocks.states)) mocks.states[index] = initial;
    return [
      mocks.states[index],
      (value: unknown) => {
        mocks.states[index] = value;
      },
    ];
  },
  useRef: (initial: unknown) => {
    const index = mocks.refIndex++;
    return mocks.refs[index] ?? (mocks.refs[index] = { current: initial });
  },
}));
vi.mock("../api/attendance-api", () => ({ fetchAttendanceSummary: mocks.fetch }));

function render() {
  mocks.index = 0;
  mocks.refIndex = 0;
  let state!: ReturnType<typeof useAttendanceSummary>;
  function Harness() {
    state = useAttendanceSummary("assignment", "2026-11-30");
    return null;
  }
  renderToStaticMarkup(createElement(Harness));
  return state;
}

const summary = () => ({
  teacherAssignmentId: "assignment",
  startDate: "2026-11-30",
  endDate: "2026-11-30",
  students: [],
});
beforeEach(() => {
  mocks.states.length = 0;
  mocks.refs.length = 0;
  vi.clearAllMocks();
});

describe("resumen por fechas de asistencia", () => {
  it("consulta el rango seleccionado sin inferir ausencias", async () => {
    mocks.fetch.mockResolvedValue({ ok: true, data: summary() });
    await render().load();
    expect(render().summary?.students).toEqual([]);
    expect(render().problem).toBeNull();
    expect(mocks.fetch).toHaveBeenCalledWith(
      "assignment",
      "2026-11-30",
      "2026-11-30",
      expect.any(AbortSignal),
    );
  });
  it("rechaza un rango invertido sin consultar", async () => {
    render().changeRange("start", "2026-12-01");
    await render().load();
    expect(mocks.fetch).not.toHaveBeenCalled();
    expect(render().problem?.status).toBe(400);
  });
  it("no presenta datos de otra asignación", async () => {
    mocks.fetch.mockResolvedValue({
      ok: true,
      data: { ...summary(), teacherAssignmentId: "other" },
    });
    await render().load();
    expect(render().summary).toBeNull();
    expect(render().problem?.status).toBe(409);
  });
  it("descarta una respuesta que llega después de cambiar el rango", async () => {
    let resolve!: (value: unknown) => void;
    mocks.fetch.mockReturnValue(
      new Promise((done) => {
        resolve = done;
      }),
    );
    const pending = render().load();
    render().changeRange("end", "2026-12-01");
    resolve({ ok: true, data: summary() });
    await pending;
    expect(render().summary).toBeNull();
    expect(render().loading).toBe(false);
  });
});

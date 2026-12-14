import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  useTeacherGrading,
  type TeacherGradingData,
  type TeacherGradingOptions,
} from "./use-teacher-grading";
import { gradingData, gradingWorkspace } from "../tests/grading-test-data";
const mocks = vi.hoisted(() => ({
  states: [] as unknown[],
  refs: [] as { current: unknown }[],
  stateIndex: 0,
  refIndex: 0,
  get: vi.fn(),
  save: vi.fn(),
  publish: vi.fn(),
  reopen: vi.fn(),
  confirm: vi.fn(),
}));
vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  useEffect: () => {},
  useState: (initial: unknown) => {
    const index = mocks.stateIndex++;
    if (!(index in mocks.states))
      mocks.states[index] = typeof initial === "function" ? initial() : initial;
    return [
      mocks.states[index],
      (next: unknown) => {
        mocks.states[index] = typeof next === "function" ? next(mocks.states[index]) : next;
      },
    ];
  },
  useRef: (initial: unknown) => {
    const index = mocks.refIndex++;
    if (!(index in mocks.refs)) mocks.refs[index] = { current: initial };
    return mocks.refs[index];
  },
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/features/platform/hooks/use-unsaved-changes", () => ({
  useUnsavedChanges: (dirty: boolean) => () => !dirty || mocks.confirm(),
}));
vi.mock("../../hooks/use-school-feedback", () => ({ useSchoolFeedback: () => {} }));
vi.mock("../api/grading-api", () => ({
  getTeacherGrades: mocks.get,
  saveTeacherGrades: mocks.save,
  publishGradingPeriod: mocks.publish,
  reopenGradingPeriod: mocks.reopen,
}));
function render(data: TeacherGradingData, options?: TeacherGradingOptions) {
  mocks.stateIndex = 0;
  mocks.refIndex = 0;
  let state: ReturnType<typeof useTeacherGrading> | undefined;
  function Harness() {
    state = useTeacherGrading(data, options);
    return null;
  }
  renderToStaticMarkup(createElement(Harness));
  if (!state) throw new Error("Falta el estado de calificaciones.");
  return state;
}
beforeEach(() => {
  vi.clearAllMocks();
  mocks.states.length = 0;
  mocks.refs.length = 0;
  mocks.confirm.mockReturnValue(true);
  mocks.get.mockImplementation(async (_id: string, period: string) => ({
    ok: true,
    data: { ...gradingWorkspace(), selectedPeriodCode: period },
  }));
  mocks.save.mockResolvedValue({ ok: true, data: { processedCount: 1 } });
  mocks.publish.mockResolvedValue({ ok: true, data: {} });
  mocks.reopen.mockResolvedValue({ ok: true, data: {} });
  vi.stubGlobal("window", {
    location: { pathname: "/academic/courses/s1", search: "?tab=grading&period=P1" },
    history: { replaceState: vi.fn() },
  });
});
afterEach(() => vi.unstubAllGlobals());
describe("captura docente por carga autorizada", () => {
  it("navega entre alumnos y páginas conservando borradores y una selección visible", () => {
    const data = gradingData();
    expect(render(data).student?.enrollmentId).toBe("enrollment-1");
    render(data).setScore("enrollment-1", "0");
    render(data).selectStudent("enrollment-10");
    render(data).nextStudent();
    expect(render(data).rowList.page).toBe(2);
    expect(render(data).student?.enrollmentId).toBe("enrollment-11");
    render(data).setScore("enrollment-11", "85");
    render(data).previousStudent();
    expect(render(data).student?.enrollmentId).toBe("enrollment-10");
    render(data).setQuery("Ángel");
    expect(render(data).student?.enrollmentId).toBe("enrollment-1");
    expect(render(data).student?.scoreInput).toBe("0");
    expect(render(data).dirtyCount).toBe(2);
    render(data).setQuery("inexistente");
    expect(render(data).student).toBeNull();
    expect(render(data).dirtyCount).toBe(2);
  });
  it("no muestra notas anteriores bajo un período nuevo mientras carga", async () => {
    const data = gradingData();
    let resolve!: (value: unknown) => void;
    mocks.get.mockReturnValue(
      new Promise((done) => {
        resolve = done;
      }),
    );
    const changing = render(data).changePeriod("P2");
    expect(render(data).period).toBe("P2");
    expect(render(data).contextReady).toBe(false);
    expect(render(data).rows).toEqual([]);
    expect(render(data).student).toBeNull();
    resolve({ ok: true, data: { ...gradingWorkspace(), selectedPeriodCode: "P2" } });
    await changing;
    expect(render(data).contextReady).toBe(true);
    expect(render(data).student?.enrollmentId).toBe("enrollment-1");
  });
  it("excluye filas sin propiedad de selección y navegación", () => {
    const data = gradingData();
    data.workspace!.gradebookRows[0].ownershipBlocked = true;
    expect(render(data).student?.enrollmentId).toBe("enrollment-2");
    render(data).selectStudent("enrollment-1");
    expect(render(data).student?.enrollmentId).toBe("enrollment-2");
    render(data).setQuery("Ángel");
    expect(render(data).student).toBeNull();
  });
  it("guarda todos los borradores entre páginas y búsqueda sin publicar automáticamente", async () => {
    const data = gradingData();
    render(data).setScore("enrollment-1", "0");
    render(data).setPage(2);
    expect(render(data).rowList.rows).toHaveLength(10);
    render(data).setScore("enrollment-12", "86.5");
    render(data).setQuery("inexistente");
    expect(render(data).rowList.rows).toEqual([]);
    expect(render(data).dirtyCount).toBe(2);
    await render(data).save();
    expect(mocks.save).toHaveBeenCalledWith(
      {
        teacherAssignmentId: data.assignmentId,
        sectionId: "section",
        subjectId: "subject",
        evaluationPolicyVersionId: "policy",
        periodCode: "P1",
        grades: [
          { enrollmentId: "enrollment-1", numericScore: 0 },
          { enrollmentId: "enrollment-12", numericScore: 86.5 },
        ],
      },
      data.csrfToken,
    );
    expect(mocks.publish).not.toHaveBeenCalled();
    expect(render(data).dirtyCount).toBe(0);
  });
  it("no escribe filas bloqueadas ni habilita acciones por contadores o por contexto ajeno", async () => {
    const data = gradingData();
    data.workspace!.gradebookRows[0].isLocked = true;
    data.workspace!.gradebookRows[1].ownershipBlocked = true;
    render(data).setScore("enrollment-1", "80");
    render(data).setScore("enrollment-2", "90");
    expect(render(data).dirtyCount).toBe(0);
    await render(data).publish();
    expect(mocks.publish).not.toHaveBeenCalled();
    data.workspace!.canPublish = true;
    data.workspace!.selectedTeacherAssignmentId = "foreign";
    await render(data).publish();
    expect(mocks.publish).not.toHaveBeenCalled();
  });
  it("la publicación exige borradores guardados y el permiso explícito del servidor", async () => {
    const data = gradingData();
    data.workspace!.canPublish = true;
    render(data).setScore("enrollment-1", "80");
    await render(data).publish();
    expect(mocks.publish).not.toHaveBeenCalled();
    render(data).setScore("enrollment-1", "");
    await render(data).publish();
    expect(mocks.publish).toHaveBeenCalledWith(data.assignmentId, "P1", "policy", data.csrfToken);
  });
  it("un rechazo del servidor conserva borradores y evita el doble guardado", async () => {
    const data = gradingData();
    let resolve!: (value: unknown) => void;
    mocks.save.mockReturnValue(
      new Promise((done) => {
        resolve = done;
      }),
    );
    render(data).setScore("enrollment-1", "91");
    const state = render(data);
    const pending = state.save();
    await state.save();
    expect(mocks.save).toHaveBeenCalledTimes(1);
    resolve({ ok: false, status: 409, problem: { title: "El período cambió", status: 409 } });
    await pending;
    expect(render(data).dirtyCount).toBe(1);
    expect(render(data).rows[0].scoreInput).toBe("91");
  });
  it("cancelar el descarte conserva período y cambios; cambiar contexto recarga sólo esa carga", async () => {
    const data = gradingData();
    render(data).setScore("enrollment-1", "80");
    mocks.confirm.mockReturnValue(false);
    await render(data).changePeriod("P2");
    expect(render(data).period).toBe("P1");
    expect(mocks.get).not.toHaveBeenCalled();
    mocks.confirm.mockReturnValue(true);
    await render(data).changePeriod("P2");
    expect(mocks.get).toHaveBeenCalledWith(data.assignmentId, "P2");
    expect(render(data).period).toBe("P2");
    expect(render(data).rowList.page).toBe(1);
  });
  it("al cambiar de período escribe la URL que arma quien lo usa, sin rutas fijas", async () => {
    const data = gradingData();
    const periodHref = vi.fn(
      (period: string) => `/academic/courses/s1?tab=grading&period=${period}`,
    );
    await render(data, { periodHref }).changePeriod("P2");
    expect(periodHref).toHaveBeenCalledWith("P2");
    expect(window.history.replaceState).toHaveBeenCalledWith(
      null,
      "",
      "/academic/courses/s1?tab=grading&period=P2",
    );
  });
  it("abre correcciones sólo con motivo válido y nunca publica durante la reapertura", async () => {
    const data = gradingData();
    data.workspace!.canReopen = true;
    let state = render(data);
    state.correctionForm.setValue("reason", "a");
    await state.submitCorrection();
    expect(mocks.reopen).not.toHaveBeenCalled();
    state = render(data);
    state.correctionForm.setValue("reason", "Corrección autorizada");
    await state.submitCorrection();
    expect(mocks.reopen).toHaveBeenCalledWith(
      data.assignmentId,
      "P1",
      "Corrección autorizada",
      data.csrfToken,
    );
    expect(mocks.publish).not.toHaveBeenCalled();
  });
  it("no convierte una nota borrada a cero ni permite mutaciones sin acceso", async () => {
    const data = gradingData();
    data.workspace!.gradebookRows[0].numericScore = 70;
    render(data).setScore("enrollment-1", "");
    await render(data).save();
    expect(mocks.save).not.toHaveBeenCalled();
    data.canRead = false;
    data.workspace!.canPublish = true;
    await render(data).publish();
    expect(mocks.publish).not.toHaveBeenCalled();
  });
});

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
  vi.stubGlobal("window", {
    location: { pathname: "/academic/courses/s1", search: "?tab=grading&period=P1" },
    history: { replaceState: vi.fn() },
  });
});
afterEach(() => vi.unstubAllGlobals());
describe("captura docente por carga autorizada", () => {
  it("conserva borradores entre páginas, búsqueda y filtros", () => {
    const data = gradingData();
    render(data).setScore("enrollment-1", "0");
    render(data).setPage(2);
    expect(render(data).rowList.page).toBe(2);
    render(data).setScore("enrollment-11", "85");
    render(data).setQuery("Ángel");
    expect(render(data).rowList.page).toBe(1);
    expect(render(data).rowList.rows[0].scoreInput).toBe("0");
    expect(render(data).dirtyCount).toBe(2);
    render(data).setQuery("");
    render(data).setFilter("dirty");
    expect(render(data).rowList.rows.map((row) => row.enrollmentId)).toEqual([
      "enrollment-1",
      "enrollment-11",
    ]);
    expect(render(data).summary.counts.dirty).toBe(2);
    render(data).setQuery("inexistente");
    expect(render(data).rowList.total).toBe(0);
    expect(render(data).dirtyCount).toBe(2);
  });
  it("guarda una clase técnica, que no tiene sección", async () => {
    const data = gradingData();
    data.workspace = { ...gradingWorkspace(), selectedSectionId: null };
    render(data).setScore("enrollment-1", "90");
    await render(data).save();
    expect(mocks.save).toHaveBeenCalledWith(
      expect.objectContaining({ teacherAssignmentId: data.assignmentId, sectionId: null }),
      data.csrfToken,
    );
  });
  it("descartar limpia los borradores sólo tras confirmar", () => {
    const data = gradingData();
    render(data).setScore("enrollment-1", "90");
    mocks.confirm.mockReturnValue(false);
    render(data).discard();
    expect(render(data).dirtyCount).toBe(1);
    mocks.confirm.mockReturnValue(true);
    render(data).discard();
    expect(render(data).dirtyCount).toBe(0);
  });
  it("al publicar recarga y pasa al período que el servidor habilita", async () => {
    const data = gradingData();
    data.workspace!.canPublish = true;
    mocks.get.mockResolvedValue({
      ok: true,
      data: {
        ...gradingWorkspace(),
        selectedPeriodCode: "P2",
        periodPublications: [
          {
            periodCode: "P1",
            isPublished: true,
            publicationId: "pub",
            versionNumber: 1,
            publishedAtUtc: "2026-12-01T12:00:00Z",
          },
        ],
      },
    });
    expect(render(data).period).toBe("P1");
    await render(data).publish();
    expect(mocks.publish).toHaveBeenCalledWith(data.assignmentId, "P1", "policy", data.csrfToken);
    expect(mocks.get).toHaveBeenCalledWith(data.assignmentId);
    expect(render(data).period).toBe("P2");
    expect(render(data).publishedPeriods).toEqual(["P1"]);
  });
  it("excluye filas sin propiedad de los filtros y del resumen", () => {
    const data = gradingData();
    data.workspace!.gradebookRows[0].ownershipBlocked = true;
    expect(render(data).summary.total).toBe(22);
    expect(render(data).summary.counts.pending).toBe(22);
    render(data).setScore("enrollment-1", "90");
    expect(render(data).dirtyCount).toBe(0);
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

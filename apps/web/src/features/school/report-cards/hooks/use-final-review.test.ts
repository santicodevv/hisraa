import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useFinalReview, type FinalReviewData } from "./use-final-review";
import { FinalReviewWorkspace } from "../components/final-review-workspace";
import {
  finalData,
  finalWorkspace,
  finalSnapshot,
  pendingFinalPublications,
} from "../tests/final-review-test-data";
const mocks = vi.hoisted(() => ({
  states: [] as unknown[],
  refs: [] as { current: unknown }[],
  stateIndex: 0,
  refIndex: 0,
  forms: [] as unknown[],
  formIndex: 0,
  get: vi.fn(),
  sections: vi.fn(),
  approve: vi.fn(),
  publish: vi.fn(),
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
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("react-hook-form", async (original) => {
  const actual = await original<typeof import("react-hook-form")>();
  return {
    ...actual,
    useForm: (...args: Parameters<typeof actual.useForm>) => {
      const form = actual.useForm(...args);
      const index = mocks.formIndex++;
      if (!(index in mocks.forms)) mocks.forms[index] = form;
      return mocks.forms[index];
    },
  };
});
vi.mock("@/features/platform/hooks/use-unsaved-changes", () => ({
  useUnsavedChanges: () => () => true,
}));
vi.mock("../../hooks/use-school-feedback", () => ({ useSchoolFeedback: () => {} }));
vi.mock("../api/final-review-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api/final-review-api")>()),
  getFinalReview: mocks.get,
  getTutoredSections: mocks.sections,
  approveFinalReview: mocks.approve,
  publishFinalReportCards: mocks.publish,
}));
function render(data: FinalReviewData) {
  mocks.stateIndex = 0;
  mocks.refIndex = 0;
  mocks.formIndex = 0;
  let state: ReturnType<typeof useFinalReview> | undefined;
  function Harness() {
    state = useFinalReview(data);
    return null;
  }
  renderToStaticMarkup(createElement(Harness));
  if (!state) throw new Error("Falta el estado de revisión.");
  return state;
}
beforeEach(() => {
  vi.clearAllMocks();
  mocks.states.length = 0;
  mocks.refs.length = 0;
  mocks.forms.length = 0;
  mocks.get.mockResolvedValue({ ok: true, data: finalWorkspace() });
  mocks.approve.mockResolvedValue({ ok: true, data: { id: "review" } });
  mocks.publish.mockResolvedValue({ ok: true, data: { publishedCount: 23, snapshotIds: [] } });
  vi.stubGlobal("window", {
    location: { pathname: "/report-cards/section", search: "" },
    history: { replaceState: vi.fn() },
  });
});
afterEach(() => vi.unstubAllGlobals());
describe("revisión final del docente tutor", () => {
  it("explica las materias y períodos pendientes sin mostrar estudiantes ni notas privadas", () => {
    const data = finalData();
    data.workspace!.canReview = false;
    data.workspace!.blockedReason = "Faltan publicaciones de los docentes de la sección.";
    data.workspace!.pendingPublications = pendingFinalPublications();

    const html = renderToStaticMarkup(createElement(FinalReviewWorkspace, { data }));

    expect(html).toContain("Faltan publicaciones de los docentes de la sección.");
    expect(html).toContain("Materias y períodos pendientes (2)");
    expect(html).toContain("Matemáticas");
    expect(html).toContain("P2");
    expect(html).toContain("P4");
    expect(html).toContain("El docente aún no ha publicado este período.");
    expect(html).not.toContain("Ángel Pérez");
    expect(html).not.toContain("Aprobar revisión final");
    expect(html).not.toContain("Publicar boletas finales");
    expect(html).not.toContain("Revisar materias");
    expect(html).not.toContain('aria-label="Finales de la sección"');
  });
  it("incluye el desglose en las tarjetas sin habilitar revisión por los metadatos", () => {
    const data = finalData();
    data.sectionId = null;
    data.workspace = null;
    data.sections![0].canReview = false;
    data.sections![0].missingPublicationsCount = 2;
    data.sections![0].pendingPublications = pendingFinalPublications();

    const html = renderToStaticMarkup(createElement(FinalReviewWorkspace, { data }));

    expect(html).toContain("Materias y períodos pendientes (2)");
    expect(html).toContain("Matemáticas");
    expect(html).toContain("Consultar progreso");
    expect(html).not.toContain("Revisar finales");
    expect(html).not.toContain("Lista para revisar");
  });
  it("muestra únicamente las boletas emitidas cuando la publicación vigente está completa", () => {
    const data = finalData();
    data.workspace = finalWorkspace(1);
    data.workspace.approvedReviewId = "review-issued";
    data.workspace.canApprove = false;
    data.workspace.snapshots = [finalSnapshot()];
    const html = renderToStaticMarkup(createElement(FinalReviewWorkspace, { data }));
    expect(html).toContain("Boletas finales publicadas");
    expect(html).toContain("Consultar boleta");
    expect(html).not.toContain('aria-label="Finales de la sección"');
    expect(html).not.toContain("Revisar materias");
    expect(html).not.toContain("Aprobar revisión final");
  });
  it("oculta la revisión duplicada solo tras emitir todas las boletas de la revisión vigente", () => {
    const data = finalData();
    data.workspace = finalWorkspace(1);
    data.workspace.approvedReviewId = "review-issued";
    data.workspace.snapshots = [finalSnapshot()];
    expect(render(data).isCurrentFinalPublished).toBe(true);
  });
  it.each(["other-review", null])(
    "conserva la revisión cuando las boletas corresponden a otra aprobación: %s",
    (reviewId) => {
      const data = finalData();
      data.workspace = finalWorkspace(1);
      data.workspace.approvedReviewId = reviewId;
      data.workspace.snapshots = [finalSnapshot()];
      expect(render(data).isCurrentFinalPublished).toBe(false);
    },
  );
  it("conserva la revisión si falta emitir la boleta de algún estudiante", () => {
    const data = finalData();
    data.workspace = finalWorkspace(2);
    data.workspace.approvedReviewId = "review-issued";
    data.workspace.snapshots = [finalSnapshot()];
    expect(render(data).isCurrentFinalPublished).toBe(false);
  });
  it("conserva la historia ya emitida cuando el gate actual está cerrado sin exponer nuevas notas", () => {
    const data = finalData();
    data.workspace!.canReview = false;
    data.workspace!.snapshots = [finalSnapshot()];
    let state = render(data);
    expect(state.students).toEqual([]);
    expect(state.snapshots).toEqual([finalSnapshot()]);
    data.sectionId = "other-section";
    state = render(data);
    expect(state.snapshots).toEqual([]);
  });
  it("no expone notas ni habilita acciones antes del gate de toda la sección", async () => {
    const data = finalData();
    data.workspace!.canReview = false;
    data.workspace!.canApprove = true;
    data.workspace!.canPublish = true;
    let state = render(data);
    expect(state.students).toEqual([]);
    expect(state.snapshots).toEqual([]);
    state.setStudentId("enrollment-1");
    state = render(data);
    expect(state.student).toBeNull();
    await state.approve();
    await state.submitPublication();
    expect(mocks.approve).not.toHaveBeenCalled();
    expect(mocks.publish).not.toHaveBeenCalled();
  });
  it("aprobar envía la huella del servidor y nunca publica automáticamente", async () => {
    const data = finalData();
    render(data).setPage(3);
    await render(data).approve();
    expect(mocks.approve).toHaveBeenCalledWith("section", "server-fingerprint", data.csrfToken);
    expect(mocks.publish).not.toHaveBeenCalled();
  });
  it("la publicación requiere flag del servidor aunque exista una aprobación histórica", async () => {
    const data = finalData();
    data.workspace!.approvedReviewId = "old-review";
    await render(data).submitPublication();
    expect(mocks.publish).not.toHaveBeenCalled();
    data.workspace!.canPublish = true;
    await render(data).submitPublication();
    expect(mocks.publish).toHaveBeenCalledWith(
      "section",
      "server-fingerprint",
      null,
      data.csrfToken,
    );
  });
  it("mantiene el motivo y la sección cuando el servidor rechaza una revisión obsoleta", async () => {
    const data = finalData();
    data.workspace!.canPublish = true;
    mocks.publish.mockResolvedValue({
      ok: false,
      status: 409,
      problem: { title: "La revisión cambió", status: 409 },
    });
    const state = render(data);
    await state.publicationForm.register("correctionReason").onChange({
      target: { name: "correctionReason", value: "Rectificación solicitada" },
      type: "change",
    });
    await state.submitPublication();
    expect(mocks.publish).toHaveBeenLastCalledWith(
      "section",
      "server-fingerprint",
      "Rectificación solicitada",
      data.csrfToken,
    );
    await render(data).submitPublication();
    expect(mocks.publish).toHaveBeenCalledTimes(2);
    expect(mocks.publish).toHaveBeenLastCalledWith(
      "section",
      "server-fingerprint",
      "Rectificación solicitada",
      data.csrfToken,
    );
    expect(render(data).workspace?.sourceFingerprint).toBe("server-fingerprint");
  });
  it("busca y pagina estudiantes conservando notas del servidor sin recalcularlas", () => {
    const data = finalData();
    data.workspace!.students[0].subjects[0].finalScore = 97.25;
    render(data).setPage(3);
    expect(render(data).studentList.rows).toHaveLength(3);
    render(data).setQuery("  ANGEL ");
    let state = render(data);
    expect(state.studentList.page).toBe(1);
    expect(state.studentList.total).toBe(1);
    state.setStudentId("enrollment-1");
    state = render(data);
    expect(state.student?.subjects[0].finalScore).toBe(97.25);
  });
});

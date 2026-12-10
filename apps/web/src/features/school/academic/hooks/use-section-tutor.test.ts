import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSectionTutor } from "./use-section-tutor";
import type { SchoolSectionDto } from "@/lib/api/types";
const m = vi.hoisted(() => ({
  states: [] as unknown[],
  refs: [] as { current: unknown }[],
  index: 0,
  refIndex: 0,
  effects: [] as (() => void | (() => void))[],
  get: vi.fn(),
  put: vi.fn(),
  selected: "teacher-new",
  reset: vi.fn(),
}));
vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  useState: (initial: unknown) => {
    const i = m.index++;
    if (!(i in m.states)) m.states[i] = initial;
    return [
      m.states[i],
      (next: unknown) => {
        m.states[i] = typeof next === "function" ? next(m.states[i]) : next;
      },
    ];
  },
  useRef: (initial: unknown) => {
    const i = m.refIndex++;
    if (!(i in m.refs)) m.refs[i] = { current: initial };
    return m.refs[i];
  },
  useEffect: (effect: () => void | (() => void)) => {
    m.effects.push(effect);
  },
}));
vi.mock("react-hook-form", () => ({
  useForm: () => ({
    reset: m.reset,
    formState: { isDirty: false, errors: {} },
    handleSubmit: (callback: (value: { teacherMembershipId: string }) => Promise<void>) => () =>
      callback({ teacherMembershipId: m.selected }),
  }),
}));
vi.mock("../../hooks/use-school-feedback", () => ({ useSchoolFeedback: () => {} }));
vi.mock("../../hooks/use-school-panel-motion", () => ({
  usePanelExitRegistration: () => ({ register: vi.fn(), waitForExit: async () => true }),
}));
vi.mock("../api/academic-api", () => ({ getSectionTutor: m.get, assignSectionTutor: m.put }));
const section = { id: "section", academicYearId: "year" } as SchoolSectionDto;
const persisted = {
  id: "tutor",
  sectionId: "section",
  tutorMembershipId: "teacher-new",
  tutorDisplayName: "Nombre persistido",
  tutorEmail: "teacher@example.test",
};
function render(ids = "") {
  m.index = 0;
  m.refIndex = 0;
  m.effects = [];
  let result!: ReturnType<typeof useSectionTutor>;
  function Harness() {
    result = useSectionTutor("csrf", ids);
    return null;
  }
  renderToStaticMarkup(createElement(Harness));
  return result;
}
beforeEach(() => {
  vi.clearAllMocks();
  m.states = [];
  m.refs = [];
  m.get.mockResolvedValue({ ok: true, data: null });
  m.put.mockResolvedValue({ ok: true, data: persisted });
});
afterEach(() => vi.restoreAllMocks());
describe("estado persistido del tutor por sección", () => {
  it("actualiza nombre desde PUT y conserva vínculo para abrir Guardar cambios", async () => {
    await render().open(section);
    await render().submit();
    expect(render().tutors.section).toEqual({ status: "ready", tutor: persisted });
    expect(render().currentTutor).toEqual(persisted);
    expect(render().section).toBeNull();
  });
  it("una consulta de listado anterior no sobrescribe asignación recién guardada", async () => {
    let resolve!: (value: unknown) => void;
    m.get.mockReturnValueOnce(
      new Promise((done) => {
        resolve = done;
      }),
    );
    render("section");
    m.effects[0]();
    await render("section").open(section);
    await render("section").submit();
    resolve({ ok: true, data: { ...persisted, tutorDisplayName: "Tutor anterior" } });
    await Promise.resolve();
    await Promise.resolve();
    expect(render("section").tutors.section.tutor?.tutorDisplayName).toBe("Nombre persistido");
  });
  it("desconocido o error no habilita asignar ni finge que no existe tutor", async () => {
    m.get.mockResolvedValue({ ok: false, status: 503, problem: { title: "No disponible" } });
    await render().open(section);
    expect(render().loaded).toBe(false);
    await render().submit();
    expect(m.put).not.toHaveBeenCalled();
  });
  it("ignora respuesta de otro panel tras cambiar sección", async () => {
    let resolve!: (value: unknown) => void;
    m.get.mockReturnValueOnce(
      new Promise((done) => {
        resolve = done;
      }),
    );
    const first = render().open(section);
    await render().open({ ...section, id: "other" });
    resolve({ ok: true, data: persisted });
    await first;
    expect(render().section?.id).toBe("other");
    expect(render().currentTutor).toBeNull();
    expect(render().loaded).toBe(true);
  });
  it("carga tutor persistido al entrar de nuevo al listado y diferencia error de ausencia", async () => {
    m.get.mockResolvedValue({ ok: true, data: persisted });
    render("section");
    m.effects[0]();
    await Promise.resolve();
    expect(render("section").tutors.section).toEqual({ status: "ready", tutor: persisted });
  });
});

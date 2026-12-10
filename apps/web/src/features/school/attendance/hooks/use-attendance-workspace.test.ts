import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { useAttendanceWorkspace } from "./use-attendance-workspace";
import {
  attendanceData,
  attendanceDataWithStudents,
  attendanceOverview,
  course,
} from "../tests/attendance-test-data";
import type { AttendanceWorkspaceData } from "../schemas/attendance-types";

const mocks = vi.hoisted(() => ({
  states: [] as unknown[],
  refs: [] as { current: unknown }[],
  stateIndex: 0,
  refIndex: 0,
  courses: vi.fn(),
  overview: vi.fn(),
  save: vi.fn(),
  confirm: vi.fn(),
  push: vi.fn(),
  refresh: vi.fn(),
  replaceHistory: vi.fn(),
}));
vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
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
  useEffect: () => {},
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push, refresh: mocks.refresh }),
}));
vi.mock("@/features/platform/hooks/use-unsaved-changes", () => ({
  useUnsavedChanges: (dirty: boolean) => () => !dirty || mocks.confirm(),
}));
vi.mock("../../hooks/use-school-feedback", () => ({ useSchoolFeedback: () => {} }));
vi.mock("../api/attendance-api", () => ({
  fetchAttendanceCourses: mocks.courses,
  fetchTeacherAttendance: mocks.overview,
  saveTeacherAttendance: mocks.save,
}));

function render(data: AttendanceWorkspaceData) {
  mocks.stateIndex = 0;
  mocks.refIndex = 0;
  let state: ReturnType<typeof useAttendanceWorkspace> | undefined;
  function Harness() {
    state = useAttendanceWorkspace(data);
    return null;
  }
  renderToStaticMarkup(createElement(Harness));
  if (!state) throw new Error("Falta el estado de asistencia de prueba.");
  return state;
}
function deferred<T>() {
  let resolve!: (result: T) => void;
  const promise = new Promise<T>((complete) => {
    resolve = complete;
  });
  return { promise, resolve };
}
async function flush() {
  await Promise.resolve();
  await Promise.resolve();
}
beforeEach(() => {
  vi.clearAllMocks();
  mocks.states.length = 0;
  mocks.refs.length = 0;
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-01T12:00:00Z"));
  vi.stubGlobal("window", { history: { replaceState: mocks.replaceHistory } });
  mocks.confirm.mockReturnValue(true);
  mocks.courses.mockResolvedValue({ ok: true, data: [course] });
  mocks.overview.mockImplementation(async (_: string, date: string) => ({
    ok: true,
    data: { ...attendanceOverview(), selectedDate: date },
  }));
  mocks.save.mockResolvedValue({ ok: true, status: 200, data: { processedCount: 1 } });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("registro independiente por asignación docente", () => {
  it("ignora cambios de asistencias persistidas y permite corregir borradores aún sin guardar", () => {
    const data = attendanceData();
    render(data).setStudentStatus("enrollment-b", "Present");
    render(data).setStudentNote("enrollment-b", "Intento de modificar");
    let state = render(data);
    expect(state.roster[1]).toMatchObject({
      isSaved: true,
      effectiveStatus: "Absent",
      effectiveJustificationNote: "Nota guardada",
      isDirty: false,
    });
    expect(state.dirtyCount).toBe(0);
    state.setStudentStatus("enrollment-a", "Present");
    render(data).setStudentStatus("enrollment-a", "Late");
    render(data).setStudentNote("enrollment-a", "Transporte");
    state = render(data);
    expect(state.roster[0]).toMatchObject({
      isSaved: false,
      effectiveStatus: "Late",
      effectiveJustificationNote: "Transporte",
      isDirty: true,
    });
  });

  it("bloquea inmediatamente lo guardado sin IDs falsos y permite completar otros alumnos en otra página", async () => {
    const data = attendanceDataWithStudents();
    render(data).setStudentStatus("enrollment-01", "Present");
    await render(data).save();
    let state = render(data);
    expect(state.summaryVersion).toBe(1);
    expect(state.roster[0]).toMatchObject({
      isSaved: true,
      status: "Present",
      attendanceRecordId: null,
      isDirty: false,
    });
    expect(state.pendingCount).toBe(22);
    state.setStudentStatus("enrollment-01", "Absent");
    render(data).setStudentNote("enrollment-01", "Intento posterior");
    state = render(data);
    expect(state.dirtyCount).toBe(0);
    expect(state.roster[0]).toMatchObject({
      effectiveStatus: "Present",
      effectiveJustificationNote: "",
    });
    state.setRosterPage(2);
    render(data).setStudentStatus("enrollment-12", "Late");
    await render(data).save();
    state = render(data);
    expect(state.roster[11]).toMatchObject({ isSaved: true, status: "Late" });
    expect(state.summaryVersion).toBe(2);
    expect(state.pendingCount).toBe(21);
    expect(mocks.save.mock.calls[1][0].entries).toEqual([
      { enrollmentId: "enrollment-12", status: "Late", justificationNote: null },
    ]);
    await state.save();
    expect(mocks.save).toHaveBeenCalledTimes(2);
    state.setStudentStatus("enrollment-13", "Present");
    expect(render(data).dirtyCount).toBe(1);
  });
  it("pagina diez estudiantes y recorre la lista completa sin perder ni duplicar matrículas", () => {
    const data = attendanceDataWithStudents();
    const ids: string[] = [];
    for (const page of [1, 2, 3]) {
      render(data).setRosterPage(page);
      const state = render(data);
      expect(state.rosterPagination.rows).toHaveLength(page === 3 ? 3 : 10);
      expect(state.rosterStartIndex).toBe((page - 1) * 10);
      ids.push(...state.rosterPagination.rows.map((row) => row.enrollmentId));
    }
    expect(ids).toEqual(data.overview!.roster.map((row) => row.enrollmentId));
    expect(mocks.overview).not.toHaveBeenCalled();
  });

  it("guarda cambios de páginas distintas aunque la búsqueda oculte a todos los estudiantes", async () => {
    const data = attendanceDataWithStudents();
    render(data).setStudentStatus("enrollment-01", "Late");
    render(data).setStudentNote("enrollment-01", "Transporte");
    render(data).setRosterPage(2);
    expect(render(data).rosterPagination.rows[0].enrollmentId).toBe("enrollment-11");
    render(data).setStudentStatus("enrollment-12", "Present");
    render(data).setRosterSearchQuery("sin coincidencia");
    let state = render(data);
    expect(state.rosterPagination.rows).toEqual([]);
    expect(state.rosterPagination.page).toBe(1);
    expect(state.dirtyCount).toBe(2);
    expect(state.pendingCount).toBe(21);
    await state.save();
    expect(mocks.save).toHaveBeenCalledWith(
      {
        teacherAssignmentId: course.teacherAssignmentId,
        sectionId: course.sectionId,
        attendanceDate: data.attendanceDate,
        entries: [
          { enrollmentId: "enrollment-01", status: "Late", justificationNote: "Transporte" },
          { enrollmentId: "enrollment-12", status: "Present", justificationNote: null },
        ],
      },
      data.csrfToken,
    );
    state = render(data);
    expect(state.dirtyCount).toBe(0);
    state.setRosterSearchQuery("");
    state = render(data);
    expect(state.roster[0]).toMatchObject({ status: "Late", justificationNote: "Transporte" });
    expect(state.roster[11].status).toBe("Present");
  });

  it("completar pendientes abarca todo el curso aunque solo sea visible una coincidencia", () => {
    const data = attendanceDataWithStudents();
    data.overview!.roster[22].status = "Absent";
    data.overview!.roster[22].justificationNote = "Registro previo";
    render(data).setStudentStatus("enrollment-01", "Late");
    render(data).setStudentNote("enrollment-01", "Transporte");
    render(data).setRosterSearchQuery("QA-002");
    expect(render(data).rosterPagination.total).toBe(1);
    render(data).completePending();
    const state = render(data);
    expect(state.pendingCount).toBe(0);
    expect(state.dirtyCount).toBe(22);
    expect(state.roster.filter((row) => row.effectiveStatus === "Present")).toHaveLength(21);
    expect(state.roster[0]).toMatchObject({
      effectiveStatus: "Late",
      effectiveJustificationNote: "Transporte",
    });
    expect(state.roster[22]).toMatchObject({
      effectiveStatus: "Absent",
      effectiveJustificationNote: "Registro previo",
      isDirty: false,
    });
  });

  it("buscar reinicia la página y conserva fecha y curso; cambiar fecha vuelve a la primera página", async () => {
    const data = attendanceDataWithStudents();
    render(data).setRosterPage(3);
    render(data).setRosterSearchQuery("estudiante");
    let state = render(data);
    expect(state.rosterPagination.page).toBe(1);
    expect(state.selectedDate).toBe(data.attendanceDate);
    expect(state.selectedCourse?.teacherAssignmentId).toBe(data.teacherAssignmentId);
    state.setRosterSearchQuery("");
    render(data).setRosterPage(3);
    render(data).changeDate("2026-11-29");
    await flush();
    state = render(data);
    expect(state.rosterPagination.page).toBe(1);
    expect(state.selectedDate).toBe("2026-11-29");
    expect(state.selectedCourse?.teacherAssignmentId).toBe(data.teacherAssignmentId);
  });

  it("ajusta una página fuera de rango sin presentar una lista vacía", () => {
    const data = attendanceDataWithStudents(13);
    render(data).setRosterPage(9);
    const state = render(data);
    expect(state.rosterPagination.page).toBe(2);
    expect(state.rosterPagination.rows).toHaveLength(3);
  });
  it("filtra cursos localmente, conserva la búsqueda al cambiar fecha y permite limpiarla", async () => {
    const data = attendanceData();
    data.teacherAssignmentId = null;
    data.overview = null;
    data.courses!.push({
      ...course,
      teacherAssignmentId: "language",
      subjectName: "Lengua Española",
    });
    mocks.courses.mockResolvedValue({ ok: true, data: data.courses });
    render(data).setCourseSearchQuery("  MATEMATICAS ");
    let state = render(data);
    expect(state.filteredCourses.map((item) => item.teacherAssignmentId)).toEqual([
      course.teacherAssignmentId,
    ]);
    expect(mocks.courses).not.toHaveBeenCalled();
    expect(mocks.overview).not.toHaveBeenCalled();
    state.changeDate("2026-11-29");
    await flush();
    state = render(data);
    expect(state.selectedDate).toBe("2026-11-29");
    expect(state.courseSearchQuery).toBe("  MATEMATICAS ");
    expect(state.filteredCourses).toHaveLength(1);
    state.setCourseSearchQuery("");
    state = render(data);
    expect(state.filteredCourses).toEqual(data.courses);
    expect(state.selectedDate).toBe("2026-11-29");
  });
  it("usa hoy recibido del servidor sin consultar el reloj durante el render", () => {
    const data = attendanceData();
    data.today = "2026-12-01";
    vi.setSystemTime(new Date("2030-01-01T12:00:00Z"));
    expect(render(data).today).toBe("2026-12-01");
  });
  it("conserva compatibilidad con datos sin hoy explícito usando la fecha inicial", () => {
    const data = attendanceData();
    delete data.today;
    expect(render(data).today).toBe(data.attendanceDate);
  });
  it.each(["", "   "])(
    "exige motivo para Excusa y conserva el borrador con valor %j",
    async (note) => {
      const data = attendanceData();
      render(data).setStudentStatus("enrollment-a", "Excused");
      render(data).setStudentNote("enrollment-a", note);
      const s = render(data);
      expect(s.roster[0].excuseReasonMissing).toBe(true);
      await s.save();
      expect(mocks.save).not.toHaveBeenCalled();
      expect(render(data).feedback).toMatchObject({
        tone: "error",
        title: "El motivo de la excusa es obligatorio",
      });
      expect(render(data).roster[0]).toMatchObject({
        effectiveStatus: "Excused",
        effectiveJustificationNote: note,
        isDirty: true,
      });
    },
  );
  it("guarda la excusa cuando se completa el motivo y lo normaliza", async () => {
    const data = attendanceData();
    render(data).setStudentStatus("enrollment-a", "Excused");
    render(data).setStudentNote("enrollment-a", "  Cita médica  ");
    expect(render(data).roster[0].excuseReasonMissing).toBe(false);
    await render(data).save();
    expect(mocks.save).toHaveBeenCalledWith(
      expect.objectContaining({
        entries: [
          { enrollmentId: "enrollment-a", status: "Excused", justificationNote: "Cita médica" },
        ],
      }),
      "csrf-qa",
    );
    expect(render(data).dirtyCount).toBe(0);
  });
  it.each(["Present", "Absent", "Late"] as const)(
    "permite %s con observación opcional",
    async (status) => {
      const data = attendanceData();
      render(data).setStudentStatus("enrollment-a", status);
      expect(render(data).roster[0].excuseReasonMissing).toBe(false);
      await render(data).save();
      expect(mocks.save).toHaveBeenCalledWith(
        expect.objectContaining({
          entries: [{ enrollmentId: "enrollment-a", status, justificationNote: null }],
        }),
        "csrf-qa",
      );
    },
  );
  it("la nota no marca presente y exige elegir estado antes de guardar", async () => {
    const data = attendanceData();
    render(data).setStudentNote("enrollment-a", "Llegará más tarde");
    const s = render(data);
    expect(s.roster[0].effectiveStatus).toBeNull();
    await s.save();
    expect(mocks.save).not.toHaveBeenCalled();
    expect(render(data).feedback?.tone).toBe("error");
  });
  it("completa pendientes sin reemplazar una ausencia ni su observación", () => {
    const data = attendanceData();
    render(data).completePending();
    const s = render(data);
    expect(s.roster[0].effectiveStatus).toBe("Present");
    expect(s.roster[1]).toMatchObject({
      effectiveStatus: "Absent",
      effectiveJustificationNote: "Nota guardada",
      isDirty: false,
    });
  });
  it("envía solo cambios y bloquea un doble guardado simultáneo", async () => {
    const data = attendanceData();
    const pending = deferred<{ ok: true; data: { processedCount: number } }>();
    mocks.save.mockReturnValue(pending.promise);
    render(data).setStudentStatus("enrollment-a", "Late");
    const s = render(data);
    const saving = s.save();
    await s.save();
    expect(mocks.save).toHaveBeenCalledTimes(1);
    expect(mocks.save).toHaveBeenCalledWith(
      {
        teacherAssignmentId: course.teacherAssignmentId,
        sectionId: course.sectionId,
        attendanceDate: data.attendanceDate,
        entries: [{ enrollmentId: "enrollment-a", status: "Late", justificationNote: null }],
      },
      "csrf-qa",
    );
    pending.resolve({ ok: true, data: { processedCount: 1 } });
    await saving;
    expect(render(data).dirtyCount).toBe(0);
    expect(render(data).roster[0].status).toBe("Late");
  });
  it("conserva cambios cuando la API rechaza el guardado", async () => {
    const data = attendanceData();
    mocks.save.mockResolvedValue({
      ok: false,
      status: 409,
      problem: { title: "Año cerrado", status: 409 },
    });
    render(data).setStudentStatus("enrollment-a", "Present");
    await render(data).save();
    expect(render(data).dirtyCount).toBe(1);
    expect(render(data).feedback).toMatchObject({
      tone: "error",
      title: "Año cerrado",
      status: 409,
    });
  });
  it("cancelar el descarte conserva fecha, curso y cambios", () => {
    const data = attendanceData();
    render(data).setStudentStatus("enrollment-a", "Present");
    mocks.confirm.mockReturnValue(false);
    const s = render(data);
    s.changeDate("2026-11-29");
    s.backToCourses();
    s.refresh();
    expect(render(data).selectedDate).toBe(data.attendanceDate);
    expect(render(data).dirtyCount).toBe(1);
    expect(mocks.courses).not.toHaveBeenCalled();
    expect(mocks.push).not.toHaveBeenCalled();
  });
  it("la respuesta anterior no reemplaza la fecha y la lista más recientes", async () => {
    const data = attendanceData();
    const first = deferred<{ ok: true; data: ReturnType<typeof attendanceOverview> }>();
    mocks.overview.mockImplementationOnce(() => first.promise);
    render(data).changeDate("2026-11-29");
    const firstSignal = mocks.overview.mock.calls[0][2] as AbortSignal;
    render(data).changeDate("2026-11-28");
    await flush();
    expect(firstSignal.aborted).toBe(true);
    first.resolve({ ok: true, data: { ...attendanceOverview(), selectedDate: "2026-11-29" } });
    await flush();
    expect(render(data).selectedDate).toBe("2026-11-28");
    expect(render(data).overview?.selectedDate).toBe("2026-11-28");
    expect(render(data).loading).toBe(false);
  });
  it("un error de otra fecha elimina la lista anterior", async () => {
    const data = attendanceData();
    mocks.overview.mockResolvedValue({
      ok: false,
      status: 503,
      problem: { title: "No disponible", status: 503 },
    });
    render(data).changeDate("2026-11-29");
    await flush();
    expect(render(data).overview).toBeNull();
    expect(render(data).canEdit).toBe(false);
    expect(render(data).problem?.status).toBe(503);
  });
  it("rechaza una lista recibida para otra materia", async () => {
    const data = attendanceData();
    mocks.overview.mockResolvedValue({
      ok: true,
      data: { ...attendanceOverview(), selectedTeacherAssignmentId: "other-assignment" },
    });
    render(data).changeDate("2026-11-29");
    await flush();
    expect(render(data).overview).toBeNull();
    expect(render(data).problem?.status).toBe(409);
  });
  it.each(["year", "permission", "future"])(
    "mantiene consulta sin escritura por %s",
    async (mode) => {
      const data = attendanceData();
      if (mode === "year") data.courses![0].isAcademicYearClosed = true;
      if (mode === "permission") data.canRecord = false;
      if (mode === "future") data.attendanceDate = "2026-12-02";
      const s = render(data);
      expect(s.canEdit).toBe(false);
      expect(s.readonlyReason).toBeTruthy();
      s.completePending();
      s.setStudentStatus("enrollment-a", "Present");
      await s.save();
      expect(mocks.save).not.toHaveBeenCalled();
      expect(render(data).dirtyCount).toBe(0);
    },
  );
});

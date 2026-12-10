import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AttendanceWorkspace } from "./attendance-workspace";
import { AttendanceCourses } from "./attendance-courses";
import { AttendanceStudentRow } from "./attendance-student-row";
import { useAttendanceWorkspace } from "../hooks/use-attendance-workspace";
import { attendanceData, attendanceDataWithStudents, course } from "../tests/attendance-test-data";
import type { AttendanceWorkspaceData } from "../schemas/attendance-types";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
function render(data: AttendanceWorkspaceData) {
  return renderToStaticMarkup(createElement(AttendanceWorkspace, { data }));
}

function renderExcuseDraft(note: string | null) {
  function Harness() {
    const state = useAttendanceWorkspace(attendanceData());
    return createElement(AttendanceStudentRow, {
      state,
      index: 0,
      student: {
        ...state.roster[0],
        effectiveStatus: "Excused",
        effectiveJustificationNote: note ?? "",
        isDirty: true,
        excuseReasonMissing: !note?.trim(),
      },
    });
  }
  return renderToStaticMarkup(createElement(Harness));
}
describe("estados de Asistencia del portal", () => {
  it("el pase de lista muestra diez filas, búsqueda accesible y acciones de alcance global", () => {
    const html = render(attendanceDataWithStudents());
    expect(html.match(/<li /g)).toHaveLength(10);
    expect(html.match(/type="radio"/g)).toHaveLength(40);
    expect(html).toContain('aria-label="Buscar estudiantes"');
    expect(html).toContain('aria-controls="attendance-roster-results"');
    expect(html).toContain("Mostrando 1–10 de 23 estudiantes");
    expect(html).toContain("Página 1 de 3");
    expect(html).toContain("Guardar todos los cambios");
    expect(html).toContain("Los cambios de todas las páginas se guardan juntos");
    expect(html).toContain("Completar todos los pendientes");
    expect(html).toContain("Se marcan como presentes en todo el curso, incluidas otras páginas");
    expect(html).toContain("Sin marcar");
    expect(html).not.toContain("QA-011");
  });
  it("distingue búsqueda sin resultados de no tener cursos y ofrece limpiar", () => {
    const html = renderToStaticMarkup(
      createElement(AttendanceCourses, {
        courses: [],
        total: 3,
        query: "química",
        onQueryChange: vi.fn(),
        date: "2026-11-29",
        canRecord: true,
      }),
    );
    expect(html).toContain('aria-label="Buscar cursos"');
    expect(html).toContain('value="química"');
    expect(html).toContain("0 de 3 cursos");
    expect(html).toContain("Sin cursos coincidentes");
    expect(html).toContain("Limpiar búsqueda");
    expect(html).not.toContain("Aún no tienes cursos asignados");
  });
  it("la lista filtrada conserva la fecha y el acceso de consulta del curso", () => {
    const html = renderToStaticMarkup(
      createElement(AttendanceCourses, {
        courses: [course],
        total: 3,
        query: "matemáticas",
        onQueryChange: vi.fn(),
        date: "2026-11-29",
        canRecord: false,
      }),
    );
    expect(html).toContain("1 de 3 cursos");
    expect(html).toContain(`/attendance/${course.teacherAssignmentId}?date=2026-11-29`);
    expect(html).toContain("Consultar");
    expect(html).not.toContain("Pasar lista");
  });
  it.each([null, "   "])(
    "muestra el motivo obligatorio de Excusa sin ocultarlo en un desplegable (%j)",
    (note) => {
      const html = renderExcuseDraft(note);
      const field = html.match(/<input[^>]*id="attendance-note-enrollment-a"[^>]*>/)?.[0];
      expect(field).toContain('required=""');
      expect(field).toContain('aria-required="true"');
      expect(field).toContain('aria-invalid="true"');
      expect(field).toContain('maxLength="300"');
      expect(html).toContain("Motivo de la excusa (obligatorio)");
      expect(html).toContain("Indica el motivo de la excusa.");
      expect(html).not.toContain("<details");
    },
  );
  it("el motivo completo de Excusa permanece visible sin error", () => {
    const html = renderExcuseDraft("Cita médica");
    const field = html.match(/<input[^>]*id="attendance-note-enrollment-a"[^>]*>/)?.[0];
    expect(field).toContain('value="Cita médica"');
    expect(field).not.toContain('aria-invalid="true"');
    expect(html).not.toContain("Indica el motivo de la excusa.");
  });
  it("muestra una tarjeta por materia asignada y conserva fecha en sus enlaces", () => {
    const data = attendanceData();
    data.teacherAssignmentId = null;
    data.overview = null;
    data.courses!.push({
      ...course,
      teacherAssignmentId: "other-assignment",
      subjectName: "Lengua de prueba",
      recordedCount: 0,
    });
    const html = render(data);
    expect(html).toContain("Mis cursos");
    expect(html).toContain('aria-label="Buscar cursos"');
    expect(html).toContain(course.subjectName);
    expect(html).toContain("Lengua de prueba");
    expect(html).toContain(`/attendance/${course.teacherAssignmentId}?date=2026-11-30`);
    expect(html).toContain("Parcial");
    expect(html).toContain("Pendiente");
    expect(html).not.toContain("Estudiante de prueba A");
  });
  it("el pase de lista usa estados radio explícitos y observaciones etiquetadas", () => {
    const html = render(attendanceData());
    expect(html).toContain("Estudiante de prueba A");
    expect(html).toContain("Asistencia de Estudiante de prueba A");
    expect(html.match(/type="radio"/g)).toHaveLength(4);
    expect(html).not.toContain('checked=""');
    expect(html).toContain("Guardado");
    expect(html).toContain("Nota guardada");
    expect(html).not.toContain('name="attendance-enrollment-b"');
    expect(html).not.toContain('id="attendance-note-enrollment-b"');
    expect(html).toContain("1 sin marcar");
    expect(html).toContain("Completar todos los pendientes");
    expect(html).toContain('maxLength="300"');
    expect(html).toContain("Escribir una observación no marca la asistencia");
    expect(html).not.toContain("Asistencia Acumulada");
    expect(html).not.toContain("student-a");
  });
  it("un año cerrado conserva la lista y desactiva las escrituras", () => {
    const data = attendanceData();
    data.courses![0].isAcademicYearClosed = true;
    const html = render(data);
    expect(html).toContain("Este año escolar está cerrado");
    expect(html).toContain("Estudiante de prueba A");
    expect(html.match(/<fieldset[^>]*disabled=""/g)).toHaveLength(1);
  });
  it("con solo lectura presenta estados sin acciones de escritura", () => {
    const data = attendanceData();
    data.canRecord = false;
    const html = render(data);
    expect(html).toContain("Ausente");
    expect(html).toContain("Sin marcar");
    expect(html).not.toContain("Guardar asistencia");
    expect(html).not.toContain('type="radio"');
  });
  it("diferencia cursos no asignados, curso sin matrículas y falta de permiso", () => {
    const empty = attendanceData();
    empty.teacherAssignmentId = null;
    empty.courses = [];
    expect(render(empty)).toContain("Aún no tienes cursos asignados");
    const noStudents = attendanceData();
    noStudents.overview!.roster = [];
    expect(render(noStudents)).toContain("Este curso aún no tiene estudiantes");
    const denied = attendanceData();
    denied.canRead = false;
    denied.canRecord = false;
    denied.courses = null;
    denied.overview = null;
    const html = render(denied);
    expect(html).toContain("Sin permiso para consultar asistencia");
    expect(html).not.toContain("Aún no tienes cursos asignados");
    expect(html).not.toContain("Estudiante de prueba");
  });
  it("un fallo de carga mantiene reintento y no se presenta como un curso vacío", () => {
    const data = attendanceData();
    data.courses = null;
    data.overview = null;
    data.initialProblem = { title: "Cursos no disponibles", status: 503 };
    const html = render(data);
    expect(html).toContain("Reintentar");
    expect(html).not.toContain("Aún no tienes cursos asignados");
  });
});

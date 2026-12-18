import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AttendanceNoteDialog } from "./attendance-note-dialog";
import { AttendancePanel } from "./attendance-panel";
import { AttendanceStudentRow } from "./attendance-student-row";
import { useAttendanceWorkspace } from "../hooks/use-attendance-workspace";
import { attendanceData, attendanceDataWithStudents } from "../tests/attendance-test-data";
import type { AttendanceWorkspaceData } from "../schemas/attendance-types";

function render(data: AttendanceWorkspaceData) {
  return renderToStaticMarkup(createElement(AttendancePanel, { data }));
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
  it.each([null, "   "])(
    "muestra aviso visible en la fila cuando falta el motivo obligatorio de Excusa (%j)",
    (note) => {
      const html = renderExcuseDraft(note);
      expect(html).toContain("Indica el motivo de la excusa.");
      expect(html).toContain("Agregar motivo");
      expect(html).not.toContain("<details");
    },
  );
  it("el motivo completo de Excusa se muestra debajo del nombre sin error", () => {
    const html = renderExcuseDraft("Cita médica");
    expect(html).toContain("Excusa:");
    expect(html).toContain("Cita médica");
    expect(html).toContain("Editar motivo");
    expect(html).not.toContain("Indica el motivo de la excusa.");
  });
  it("el modal de observación y excusa respeta obligatoriedad y límite de 300 caracteres", () => {
    const base = {
      ...attendanceData().overview!.roster[0],
      isSaved: false,
      effectiveStatus: "Excused" as const,
      effectiveJustificationNote: "",
      isDirty: true,
    };
    const excuseHtml = renderToStaticMarkup(
      createElement(AttendanceNoteDialog, {
        student: base,
        onSave: () => {},
        onClose: () => {},
      }),
    );
    expect(excuseHtml).toContain("Motivo de la excusa (obligatorio)");
    expect(excuseHtml).toContain('required=""');
    expect(excuseHtml).toContain('aria-required="true"');
    expect(excuseHtml).toContain('maxLength="300"');

    const noteHtml = renderToStaticMarkup(
      createElement(AttendanceNoteDialog, {
        student: { ...base, effectiveStatus: null },
        onSave: () => {},
        onClose: () => {},
      }),
    );
    expect(noteHtml).toContain("Observación de asistencia");
    expect(noteHtml).toContain("Escribir una observación no marca la asistencia");
    expect(noteHtml).not.toContain('required=""');
  });
  it("el pase de lista usa estados radio explícitos y observaciones etiquetadas", () => {
    const html = render(attendanceData());
    expect(html).toContain("Estudiante de prueba A");
    expect(html).toContain("Asistencia de Estudiante de prueba A");
    expect(html.match(/type="radio"/g)).toHaveLength(4);
    expect(html).toContain("Guardado");
    expect(html).toContain("Nota guardada");
    expect(html).not.toContain('name="attendance-enrollment-b"');
    expect(html).not.toContain('id="attendance-note-enrollment-b"');
    expect(html).toContain("1 sin marcar");
    expect(html).toContain("Completar todos los pendientes");
    expect(html).toContain("Añadir observación");
    expect(html).not.toContain("Asistencia Acumulada");
    expect(html).not.toContain("student-a");
  });
  it("un año cerrado conserva la lista y desactiva las escrituras", () => {
    const data = attendanceData();
    data.course.isAcademicYearClosed = true;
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
    expect(html).not.toContain("attendance-enrollment");
  });
  it("diferencia curso sin matrículas, falta de permiso y fallo de carga", () => {
    const noStudents = attendanceData();
    noStudents.overview!.roster = [];
    expect(render(noStudents)).toContain("Este curso aún no tiene estudiantes");
    const denied = attendanceData();
    denied.canRead = false;
    denied.canRecord = false;
    denied.overview = null;
    const html = render(denied);
    expect(html).toContain("Sin permiso para consultar asistencia");
    expect(html).not.toContain("Estudiante de prueba");
  });
  it("solo pasa lista: sin vista de resumen ni encabezado propio", () => {
    const html = render(attendanceData());
    expect(html).not.toContain("Vista de asistencia");
    expect(html).not.toContain("Resumen");
    expect(html).not.toContain("<h1");
  });
});

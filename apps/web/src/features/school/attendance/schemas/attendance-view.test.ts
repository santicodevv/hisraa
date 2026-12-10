import { describe, expect, it } from "vitest";
import {
  attendanceEntries,
  attendanceHref,
  attendanceRoster,
  courseAttendanceState,
  filterAttendanceCourses,
  filterAttendanceRoster,
  getDominicanToday,
  isAttendanceDate,
  reconcileSavedAttendance,
} from "./attendance-view";
import {
  attendanceDataWithStudents,
  attendanceOverview,
  course,
} from "../tests/attendance-test-data";

describe("asistencia por materia y día", () => {
  it("busca estudiantes por nombre, código o identificador nacional sin cambiar el orden ni los registros", () => {
    const rows = attendanceRoster(attendanceDataWithStudents().overview!, {});
    expect(filterAttendanceRoster(rows, "  ANGEL   PEREZ qa-001 ")).toEqual([rows[0]]);
    expect(filterAttendanceRoster(rows, "nacional-003")).toEqual([rows[2]]);
    expect(filterAttendanceRoster(rows, "qa-023")).toEqual([rows[22]]);
    expect(filterAttendanceRoster(rows, "Ángel QA-003")).toEqual([]);
    expect(filterAttendanceRoster(rows, "inexistente")).toEqual([]);
    expect(filterAttendanceRoster(rows, "   ")).toBe(rows);
    expect(rows).toHaveLength(23);
  });
  it("busca materias, grado y sección y año sin distinguir tildes, mayúsculas ni espacios", () => {
    const math = { ...course, sectionLabel: "Sexto B · Matutina" };
    const language = {
      ...course,
      teacherAssignmentId: "language",
      subjectName: "Lengua Española",
      sectionLabel: "Primero A · Vespertina",
    };
    const courses = [math, language];
    expect(filterAttendanceCourses(courses, "  MATEMATICAS   sexto B 2026-2027  ")).toEqual([math]);
    expect(filterAttendanceCourses(courses, "espanola vespertina")).toEqual([language]);
    expect(filterAttendanceCourses(courses, "2026-2027")).toEqual(courses);
    expect(filterAttendanceCourses(courses, "primero matematicas")).toEqual([]);
    expect(filterAttendanceCourses(courses, "otra materia")).toEqual([]);
    expect(filterAttendanceCourses(courses, "   ")).toBe(courses);
    expect(filterAttendanceCourses([], "matemáticas")).toEqual([]);
    expect(courses).toEqual([math, language]);
  });
  it("calcula hoy en República Dominicana antes y después de medianoche UTC", () => {
    expect(getDominicanToday(new Date("2026-12-01T02:00:00Z"))).toBe("2026-11-30");
    expect(getDominicanToday(new Date("2026-12-01T05:00:00Z"))).toBe("2026-12-01");
  });
  it.each(["", "2026-02-30", "2026-13-01", "12/01/2026", "2026-1-01", "2026-12-01T00:00:00Z"])(
    "rechaza fecha inválida %s",
    (value) => expect(isAttendanceDate(value)).toBe(false),
  );
  it("acepta una fecha de calendario y conserva curso y fecha en la navegación", () => {
    expect(isAttendanceDate("2028-02-29")).toBe(true);
    expect(attendanceHref(course.teacherAssignmentId, "2026-11-30")).toBe(
      `/attendance/${course.teacherAssignmentId}?date=2026-11-30`,
    );
    expect(attendanceHref(null, "2026-11-30")).toBe("/attendance?date=2026-11-30");
  });
  it.each([
    [0, 0, "Sin estudiantes"],
    [2, 0, "Pendiente"],
    [2, 1, "Parcial"],
    [2, 2, "Registrada"],
  ])(
    "calcula estado de curso con %s estudiantes y %s registros",
    (activeStudentCount, recordedCount, label) => {
      expect(courseAttendanceState({ ...course, activeStudentCount, recordedCount }).label).toBe(
        label,
      );
    },
  );
  it("una observación no asigna presencia y no se envía sin elegir un estado", () => {
    const rows = attendanceRoster(attendanceOverview(), {
      "enrollment-a": { status: null, justificationNote: "Llegará más tarde" },
    });
    expect(rows[0]).toMatchObject({ effectiveStatus: null, isDirty: true });
    expect(attendanceEntries(rows)).toEqual([]);
  });
  it("solo envía cambios explícitos y conserva los registros de otros alumnos", () => {
    const overview = attendanceOverview();
    const rows = attendanceRoster(overview, {
      "enrollment-a": { status: "Late", justificationNote: " Transporte " },
    });
    expect(attendanceEntries(rows)).toEqual([
      { enrollmentId: "enrollment-a", status: "Late", justificationNote: "Transporte" },
    ]);
    const saved = reconcileSavedAttendance(overview, rows);
    expect(saved.roster[0]).toMatchObject({ status: "Late", justificationNote: "Transporte" });
    expect(saved.roster[1]).toEqual(overview.roster[1]);
    expect(attendanceRoster(saved, {}).some((row) => row.isDirty)).toBe(false);
  });
  it("revertir el estado y la nota elimina el cambio pendiente", () => {
    const rows = attendanceRoster(attendanceOverview(), {
      "enrollment-b": { status: "Absent", justificationNote: " Nota guardada " },
    });
    expect(rows[1].isDirty).toBe(false);
    expect(attendanceEntries(rows)).toEqual([]);
  });
});

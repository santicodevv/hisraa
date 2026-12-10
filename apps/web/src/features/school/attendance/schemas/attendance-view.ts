import type { AttendanceStatus } from "@/lib/api/types";
import type {
  AttendanceDraft,
  AttendanceRosterRow,
  TeacherAttendanceCourseDto,
  TeacherAttendanceOverviewDto,
} from "./attendance-types";

export const ATTENDANCE_NOTE_MAX_LENGTH = 300;
export const ATTENDANCE_ROSTER_PAGE_SIZE = 10;
export const ATTENDANCE_OPTIONS: readonly {
  value: AttendanceStatus;
  label: string;
}[] = [
  { value: "Present", label: "Presente" },
  { value: "Absent", label: "Ausente" },
  { value: "Late", label: "Tardanza" },
  { value: "Excused", label: "Excusa" },
];

export function getDominicanToday(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: "America/Santo_Domingo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function isAttendanceDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T12:00:00Z");
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function attendanceHref(assignmentId: string | null, date: string) {
  return `/attendance${assignmentId ? "/" + encodeURIComponent(assignmentId) : ""}?date=${encodeURIComponent(date)}`;
}

const normalizeAttendanceSearch = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("es");

export function filterAttendanceRoster<T extends AttendanceRosterRow>(
  roster: readonly T[],
  query: string,
) {
  const terms = normalizeAttendanceSearch(query).trim().split(/\s+/).filter(Boolean);
  if (!terms.length) return roster;
  return roster.filter((student) => {
    const text = normalizeAttendanceSearch(
      `${student.studentFullName} ${student.studentCode} ${student.nationalStudentId ?? ""}`,
    );
    return terms.every((term) => text.includes(term));
  });
}

export function filterAttendanceCourses(
  courses: readonly TeacherAttendanceCourseDto[],
  query: string,
) {
  const terms = normalizeAttendanceSearch(query).trim().split(/\s+/).filter(Boolean);
  if (!terms.length) return courses;
  return courses.filter((course) => {
    const text = normalizeAttendanceSearch(
      `${course.subjectName} ${course.sectionLabel} ${course.academicYearName}`,
    );
    return terms.every((term) => text.includes(term));
  });
}

export function courseAttendanceState(course: TeacherAttendanceCourseDto) {
  if (!course.activeStudentCount) return { label: "Sin estudiantes", tone: "secondary" as const };
  if (!course.recordedCount) return { label: "Pendiente", tone: "secondary" as const };
  if (course.recordedCount < course.activeStudentCount)
    return { label: "Parcial", tone: "warning" as const };
  return { label: "Registrada", tone: "success" as const };
}

export function attendanceRoster(
  overview: TeacherAttendanceOverviewDto | null,
  drafts: Record<string, AttendanceDraft>,
): AttendanceRosterRow[] {
  return (overview?.roster ?? []).map((row) => {
    const isSaved = row.attendanceRecordId !== null || row.status !== null;
    const draft = isSaved ? undefined : drafts[row.enrollmentId];
    const effectiveStatus = draft ? draft.status : row.status;
    const effectiveJustificationNote = draft
      ? draft.justificationNote
      : (row.justificationNote ?? "");
    return {
      ...row,
      isSaved,
      effectiveStatus,
      effectiveJustificationNote,
      isDirty:
        effectiveStatus !== row.status ||
        effectiveJustificationNote.trim() !== (row.justificationNote ?? "").trim(),
    };
  });
}

export function attendanceEntries(rows: readonly AttendanceRosterRow[]) {
  return rows
    .filter((row) => !row.isSaved && row.isDirty && row.effectiveStatus !== null)
    .map((row) => ({
      enrollmentId: row.enrollmentId,
      status: row.effectiveStatus as AttendanceStatus,
      justificationNote: row.effectiveJustificationNote.trim() || null,
    }));
}

export function reconcileSavedAttendance(
  overview: TeacherAttendanceOverviewDto,
  rows: readonly AttendanceRosterRow[],
): TeacherAttendanceOverviewDto {
  const byEnrollment = new Map(
    rows
      .filter((row) => !row.isSaved && row.isDirty && row.effectiveStatus !== null)
      .map((row) => [row.enrollmentId, row]),
  );
  return {
    ...overview,
    roster: overview.roster.map((row) => {
      const saved = byEnrollment.get(row.enrollmentId);
      return saved
        ? {
            ...row,
            status: saved.effectiveStatus,
            justificationNote: saved.effectiveJustificationNote.trim() || null,
          }
        : row;
    }),
  };
}

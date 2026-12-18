import type { AttendanceStatus } from "@/lib/api/types";
import type {
  AttendanceDraft,
  AttendanceRosterRow,
  TeacherAttendanceOverviewDto,
} from "./attendance-types";

export const ATTENDANCE_NOTE_MAX_LENGTH = 300;
export const ATTENDANCE_ROSTER_PAGE_SIZE = 10;
export type AttendanceListFilter = "all" | "pending" | "marked";
export const ATTENDANCE_OPTIONS: readonly {
  value: AttendanceStatus;
  label: string;
}[] = [
  { value: "Present", label: "Presente" },
  { value: "Absent", label: "Ausente" },
  { value: "Late", label: "Tardanza" },
  { value: "Excused", label: "Excusa" },
];

export interface AttendanceStatusCounts {
  total: number;
  pending: number;
  marked: number;
  Present: number;
  Absent: number;
  Late: number;
  Excused: number;
}

export function attendanceStatusCounts(
  rows: readonly AttendanceRosterRow[],
): AttendanceStatusCounts {
  const counts: AttendanceStatusCounts = {
    total: rows.length,
    pending: 0,
    marked: 0,
    Present: 0,
    Absent: 0,
    Late: 0,
    Excused: 0,
  };
  for (const row of rows) {
    if (!row.isSaved && row.effectiveStatus === null) {
      counts.pending += 1;
      continue;
    }
    counts.marked += 1;
    if (row.effectiveStatus) counts[row.effectiveStatus] += 1;
  }
  return counts;
}

export function shiftAttendanceDate(date: string, deltaDays: number): string | null {
  if (!isAttendanceDate(date)) return null;
  const parsed = new Date(`${date}T12:00:00Z`);
  parsed.setUTCDate(parsed.getUTCDate() + deltaDays);
  return parsed.toISOString().slice(0, 10);
}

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

const normalizeAttendanceSearch = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("es");

export function filterAttendanceRoster<T extends AttendanceRosterRow>(
  roster: readonly T[],
  query: string,
  filter: AttendanceListFilter = "all",
) {
  const terms = normalizeAttendanceSearch(query).trim().split(/\s+/).filter(Boolean);
  if (!terms.length && filter === "all") return roster;
  return roster.filter((student) => {
    if (filter === "pending" && (student.isSaved || student.effectiveStatus !== null)) return false;
    if (filter === "marked" && !student.isSaved && student.effectiveStatus === null) return false;
    if (!terms.length) return true;
    const text = normalizeAttendanceSearch(
      `${student.studentFullName} ${student.studentCode} ${student.nationalStudentId ?? ""}`,
    );
    return terms.every((term) => text.includes(term));
  });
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

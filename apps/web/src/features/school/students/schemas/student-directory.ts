import { lacksTechnicalTrack } from "../../technical-tracks/schemas/technical-enrollment-schemas";
import type { GuardianDto, StudentDto, StudentGuardianSummaryDto } from "@/lib/api/types";

export type StudentStatusFilter = "all" | "active" | "inactive" | "unassigned" | "no-track";

export interface StudentDirectoryCounts {
  all: number;
  active: number;
  enrolled: number;
  unassigned: number;
  inactive: number;
  /** Matrícula vigente de un grado técnico sin técnica registrada. */
  withoutTrack: number;
}

export function summarizeStudentDirectory(students: readonly StudentDto[]): StudentDirectoryCounts {
  let active = 0;
  let enrolled = 0;
  let unassigned = 0;
  let inactive = 0;
  let withoutTrack = 0;
  for (const student of students) {
    if (student.isActive) active += 1;
    else inactive += 1;
    if (student.latestEnrollment?.status === "Active") enrolled += 1;
    else unassigned += 1;
    if (lacksTechnicalTrack(student.latestEnrollment)) withoutTrack += 1;
  }
  return { all: students.length, active, enrolled, unassigned, inactive, withoutTrack };
}
const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("es")
    .trim();
export function filterStudents(
  students: readonly StudentDto[],
  query: string,
  status: StudentStatusFilter,
) {
  const search = normalize(query);
  return students.filter((student) => {
    if (status === "active" && !student.isActive) return false;
    if (status === "inactive" && student.isActive) return false;
    if (status === "unassigned" && student.latestEnrollment?.status === "Active") return false;
    if (status === "no-track" && !lacksTechnicalTrack(student.latestEnrollment)) return false;
    return (
      !search ||
      [student.fullName, student.studentCode, student.sigerdExternalId ?? ""].some((value) =>
        normalize(value).includes(search),
      )
    );
  });
}
export type GuardianLinkFilter = "all" | "linked" | "unlinked";

export interface GuardianDirectoryCounts {
  all: number;
  linked: number;
  unlinked: number;
}

function hasLinkedStudents(guardian: GuardianDto, students: readonly StudentDto[]) {
  return students.length > 0
    ? linkedGuardianStudents(students, guardian.id).length > 0
    : guardian.linkedStudentsCount > 0;
}

export function summarizeGuardianDirectory(
  guardians: readonly GuardianDto[],
  students: readonly StudentDto[],
): GuardianDirectoryCounts {
  let linked = 0;
  let unlinked = 0;
  for (const guardian of guardians) {
    if (hasLinkedStudents(guardian, students)) linked += 1;
    else unlinked += 1;
  }
  return { all: guardians.length, linked, unlinked };
}

export function filterGuardians(
  guardians: readonly GuardianDto[],
  query: string,
  linkFilter: GuardianLinkFilter = "all",
  students: readonly StudentDto[] = [],
) {
  const search = normalize(query);
  return guardians.filter((guardian) => {
    if (linkFilter === "linked" && !hasLinkedStudents(guardian, students)) return false;
    if (linkFilter === "unlinked" && hasLinkedStudents(guardian, students)) return false;
    return (
      !search ||
      [
        guardian.fullName,
        guardian.email ?? "",
        guardian.nationalIdNumber ?? "",
        guardian.phoneNumber ?? "",
        guardian.secondaryPhoneNumber ?? "",
        guardian.occupation ?? "",
      ].some((value) => normalize(value).includes(search))
    );
  });
}
export function linkedGuardianStudents(students: readonly StudentDto[], guardianId: string) {
  return students.filter((student) =>
    student.guardians.some((link) => link.guardianId === guardianId),
  );
}
export function summarizeStudentGuardians(
  guardians: readonly Pick<StudentGuardianSummaryDto, "fullName">[],
) {
  return {
    displayName: guardians[0]?.fullName ?? null,
    additionalCount: Math.max(0, guardians.length - 1),
    additionalNames: guardians.slice(1).map((guardian) => guardian.fullName),
  };
}
export function paginateRecords<T>(rows: readonly T[], page: number, size = 10) {
  const safeSize = Number.isFinite(size) ? Math.max(1, Math.floor(size)) : 10;
  const pages = Math.max(1, Math.ceil(rows.length / safeSize));
  const current = Number.isFinite(page) ? Math.max(1, Math.min(pages, Math.floor(page))) : 1;
  return {
    rows: rows.slice((current - 1) * safeSize, current * safeSize),
    page: current,
    pages,
    total: rows.length,
  };
}

export function studentInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}
export function formatStudentDate(value: string) {
  return new Date(value + "T12:00:00Z").toLocaleDateString("es-DO", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function formatStudentShortDate(isoValue: string) {
  const date = new Date(isoValue);
  if (!Number.isFinite(date.getTime())) return "";
  return date
    .toLocaleDateString("es-DO", {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    })
    .replace(/\.$/, "");
}

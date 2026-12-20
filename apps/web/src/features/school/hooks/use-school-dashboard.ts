"use client";
import { workingYearCookie } from "../schemas/working-year";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type {
  SchoolDashboardData,
  SchoolDashboardMonth,
  SchoolDashboardSection,
} from "../schemas/school-dashboard-types";
import { canReadModule, canWriteModule, type SchoolModuleCode } from "../modules/module-access";
export type {
  SchoolDashboardData,
  SchoolDashboardProblem,
} from "../schemas/school-dashboard-types";

const MONTH_LABELS = [
  "Ene",
  "Feb",
  "Mar",
  "Abr",
  "May",
  "Jun",
  "Jul",
  "Ago",
  "Sep",
  "Oct",
  "Nov",
  "Dic",
] as const;

export function getEnrollmentTrend(months: readonly SchoolDashboardMonth[], range: number) {
  let total = 0;
  const trend = months.map((month) => {
    total += month.count;
    return { ...month, total };
  });
  const effectiveRange = Math.min(range, trend.length);
  const end =
    range === 12
      ? trend.length
      : Math.max(effectiveRange, months.findLastIndex((month) => month.count > 0) + 1);
  return trend.slice(Math.max(0, end - effectiveRange), end);
}

export function useEnrollmentRange() {
  return useState<3 | 6 | 12>(6);
}

export type SectionOccupancySegment = "occupied" | "available";

export function useDashboardSection(sections: readonly SchoolDashboardSection[]) {
  const [sectionId, setSectionId] = useState("");
  const [hoveredSegment, setHoveredSegment] = useState<SectionOccupancySegment | null>(null);
  const section = sections.find((item) => item.sectionId === sectionId) ?? sections[0];
  return { section, setSectionId, hoveredSegment, setHoveredSegment };
}
function deriveActiveStudentsTrend(
  students: readonly { isActive: boolean; createdAtUtc: string }[],
): number[] {
  const activeMonths = students
    .filter((student) => student.isActive && /^\d{4}-\d{2}/.test(student.createdAtUtc))
    .map((student) => student.createdAtUtc.slice(0, 7))
    .sort();
  if (activeMonths.length === 0) return [];
  const latest = activeMonths[activeMonths.length - 1];
  const [latestYear, latestMonth] = latest.split("-").map(Number);
  const windowKeys = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(Date.UTC(latestYear, latestMonth - 1 - (5 - index), 1));
    return date.getUTCFullYear() + "-" + String(date.getUTCMonth() + 1).padStart(2, "0");
  });
  return windowKeys.map((key) => activeMonths.filter((month) => month <= key).length);
}

export function deriveSchoolDashboard(data: SchoolDashboardData, year: string) {
  const yearData = data.academic?.academicYears.find((item) => item.id === year);
  const sections = yearData
    ? (data.enrollments?.sectionCapacities.filter((item) => item.academicYearId === year) ?? [])
    : [];
  const enrollments = yearData
    ? (data.enrollments?.enrollments.filter((item) => item.academicYearId === year) ?? [])
    : [];
  const active = enrollments.filter((item) => item.status === "Active");
  const unassigned =
    data.directory?.students.filter(
      (student) => student.isActive && !active.some((item) => item.studentId === student.id),
    ) ?? [];
  const start = yearData ? new Date(yearData.startDate + "T12:00:00Z") : null;
  const chart =
    start && Number.isFinite(start.getTime())
      ? (() => {
          const startKey =
            start.getUTCFullYear() + "-" + String(start.getUTCMonth() + 1).padStart(2, "0");
          const earliestEnrollmentKey = enrollments
            .map((item) => item.enrolledAtUtc.slice(0, 7))
            .filter((key) => /^\d{4}-\d{2}$/.test(key))
            .sort()[0];

          let windowStartYear = start.getUTCFullYear();
          let windowStartMonth = start.getUTCMonth();
          if (earliestEnrollmentKey && earliestEnrollmentKey < startKey) {
            const [earlyYear, earlyMonth] = earliestEnrollmentKey.split("-").map(Number);
            const prevMonthDate = new Date(Date.UTC(earlyYear, earlyMonth - 2, 1));
            windowStartYear = prevMonthDate.getUTCFullYear();
            windowStartMonth = prevMonthDate.getUTCMonth();
          }

          const buckets = Array.from({ length: 12 }, (_, index) => {
            const date = new Date(Date.UTC(windowStartYear, windowStartMonth + index, 1));
            const key =
              date.getUTCFullYear() + "-" + String(date.getUTCMonth() + 1).padStart(2, "0");
            return {
              key,
              label: MONTH_LABELS[date.getUTCMonth()],
              count: 0,
              activeCount: 0,
            };
          });
          const firstKey = buckets[0].key;
          const lastKey = buckets[buckets.length - 1].key;
          for (const item of enrollments) {
            const monthKey = item.enrolledAtUtc.slice(0, 7);
            const targetIndex =
              monthKey <= firstKey
                ? 0
                : monthKey >= lastKey
                  ? buckets.length - 1
                  : buckets.findIndex((bucket) => bucket.key === monthKey);
            if (targetIndex >= 0) {
              buckets[targetIndex].count += 1;
              if (item.status === "Active") buckets[targetIndex].activeCount += 1;
            }
          }
          return buckets;
        })()
      : [];
  const canRead = (module: SchoolModuleCode) =>
    !!data.capabilities && canReadModule(data.capabilities.modules, module);
  const canWrite = (module: SchoolModuleCode) =>
    !!data.capabilities && canWriteModule(data.capabilities.modules, module);
  const hasPermission = (permission: string) => data.permissions.includes(permission);
  const enrollmentSummaryAvailable = data.enrollments !== null && yearData !== undefined;
  return {
    yearData,
    sections,
    active,
    unassigned,
    chart,
    activeEnrollmentChart: chart.map(({ key, label, activeCount }) => ({
      key,
      label,
      count: activeCount,
    })),
    hasEnrollments: chart.some((item) => item.count > 0),
    atCapacityCount: sections.filter(
      (item) => item.capacity > 0 && item.activeEnrollmentsCount / item.capacity > 0.95,
    ).length,
    enrollmentSummaryAvailable,
    activeStudentsCount: data.directory
      ? data.directory.students.filter((item) => item.isActive).length
      : null,
    activeStudentsTrend: data.directory ? deriveActiveStudentsTrend(data.directory.students) : [],
    activeEnrollmentsCount: enrollmentSummaryAvailable ? active.length : null,
    enabledSectionsCount: enrollmentSummaryAvailable ? sections.length : null,
    availableSeatsCount: enrollmentSummaryAvailable
      ? sections.reduce((total, section) => total + section.availableSeats, 0)
      : null,
    canRead,
    canWrite,
    hasPermission,
    canEnroll: hasPermission("institution.enrollments.manage") && canWrite("enrollments"),
    canOrganize: hasPermission("institution.academic.manage") && canWrite("academic"),
    canReviewStudents: data.directory !== null && enrollmentSummaryAvailable,
  };
}
export function useSchoolDashboard(data: SchoolDashboardData) {
  const router = useRouter();
  const [refreshing, startTransition] = useTransition();
  const fallback =
    data.academic?.academicYears.find((item) => !item.isClosed)?.id ??
    data.academic?.academicYears[0]?.id ??
    "";
  const year =
    data.academic?.academicYears.find((item) => item.id === data.workingYearId)?.id ?? fallback;
  /** Cambiar el año aquí cambia el año de trabajo de todo el portal. */
  function setYear(value: string) {
    if (value === year) return;
    document.cookie = workingYearCookie(value);
    startTransition(() => router.refresh());
  }
  function refresh() {
    startTransition(() => router.refresh());
  }
  return { year, setYear, refreshing, refresh, ...deriveSchoolDashboard(data, year) };
}

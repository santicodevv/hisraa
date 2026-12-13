"use client";
import { useId, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useSchoolFeedback } from "../../hooks/use-school-feedback";
import { changeEnrollmentStatus } from "@/features/school/students/api/students-api";
import {
  changeEnrollmentStatusSchema,
  type ChangeEnrollmentStatusFormValues,
} from "@/features/school/students/schemas/students-schemas";
import { paginateRecords } from "@/features/school/students/schemas/student-directory";
import type { ProblemDetails } from "@/lib/api/types";
import type { EnrollmentRecord, EnrollmentsWorkspaceData } from "../schemas/enrollment-types";
import { usePanelExitRegistration } from "../../hooks/use-school-panel-motion";
import {
  deriveEnrollmentYears,
  selectEnrollmentSections,
  selectSectionEnrollments,
} from "../schemas/enrollment-selectors";
import { usePlacements } from "./use-placements";

export type EnrollmentsView = "pending" | "sections";

export function useEnrollmentsWorkspace(data: EnrollmentsWorkspaceData) {
  const router = useRouter();
  const search = useSearchParams();
  const id = useId();
  const { register: registerStatusPanelExit, waitForExit: animateStatusPanelExit } =
    usePanelExitRegistration();
  const [refreshing, startRefresh] = useTransition();
  const years = deriveEnrollmentYears(data.years, data.overview?.sectionCapacities ?? []);
  const [yearId, setYearId] = useState(
    () =>
      years.find((year) => year.id === search.get("year"))?.id ??
      years.find((year) => year.id === data.placements?.academicYearId)?.id ??
      years.find((year) => !year.isClosed)?.id ??
      years[0]?.id ??
      "",
  );
  const [view, setView] = useState<EnrollmentsView>(() =>
    search.get("view") === "sections" ? "sections" : "pending",
  );
  const sections = selectEnrollmentSections(data.overview?.sectionCapacities ?? [], yearId);
  const [sectionId, setSectionId] = useState(search.get("section") ?? "");
  const selectedSection =
    sections.find((section) => section.sectionId === sectionId) ?? sections[0];
  const selectedYear = years.find((year) => year.id === yearId);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [statusTarget, setStatusTarget] = useState<EnrollmentRecord | null>(null);
  const [formProblem, setFormProblem] = useState<ProblemDetails | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  useSchoolFeedback(
    formProblem
      ? { tone: "error", ...formProblem }
      : successMessage
        ? { tone: "success", title: successMessage }
        : null,
  );
  const canChangeStatus =
    data.canManageEnrollments && data.overview !== null && !!selectedYear && !selectedYear.isClosed;
  const rows = selectSectionEnrollments(
    data.overview?.enrollments ?? [],
    selectedSection?.sectionId ?? "",
    query,
    true,
  );
  const pagination = paginateRecords(rows, page);
  const statusForm = useForm<ChangeEnrollmentStatusFormValues>({
    resolver: zodResolver(changeEnrollmentStatusSchema),
    defaultValues: { targetStatus: "Active", reason: "" },
  });

  function refresh() {
    startRefresh(() => router.refresh());
  }
  const placement = usePlacements({
    initial: data.placements,
    yearId,
    csrfToken: data.csrfToken,
    canManage: data.canManageEnrollments,
    onSaved: refresh,
  });
  const busy = statusForm.formState.isSubmitting || refreshing || placement.isPending;

  function selection(year: string, section: string, nextView: EnrollmentsView) {
    const params = new URLSearchParams(window.location.search);
    if (year) params.set("year", year);
    else params.delete("year");
    if (section) params.set("section", section);
    else params.delete("section");
    if (nextView === "sections") params.set("view", nextView);
    else params.delete("view");
    window.history.replaceState(null, "", "/enrollments" + (params.size ? "?" + params : ""));
  }
  function changeYear(value: string) {
    setYearId(value);
    setSectionId("");
    setPage(1);
    setQuery("");
    selection(value, "", view);
    placement.changeYear(value);
  }
  function changeSection(value: string) {
    setSectionId(value);
    setPage(1);
    setQuery("");
    selection(yearId, value, view);
  }
  function changeView(value: EnrollmentsView) {
    setView(value);
    selection(yearId, sectionId, value);
  }
  function openStatusPanel(record: EnrollmentRecord) {
    if (!canChangeStatus || busy) return;
    setFormProblem(null);
    setSuccessMessage(null);
    setStatusTarget(record);
    statusForm.reset({
      targetStatus: record.status,
      reason: record.statusReason ?? "",
    });
  }
  function closeStatusPanel() {
    if (!busy) setStatusTarget(null);
  }
  const submitStatusChange = statusForm.handleSubmit(async (values) => {
    if (!statusTarget || !canChangeStatus) return;
    setFormProblem(null);
    setSuccessMessage(null);
    const result = await changeEnrollmentStatus(
      statusTarget.id,
      {
        targetStatus: values.targetStatus,
        reason: values.reason?.trim() || null,
      },
      data.csrfToken,
    );
    if (!result.ok) {
      setFormProblem({ ...result.problem, status: result.status });
      return;
    }
    if (!(await animateStatusPanelExit())) return;
    setStatusTarget(null);
    setSuccessMessage("Estado de matrícula actualizado");
    refresh();
  });

  const statusTargetValue = useWatch({ control: statusForm.control, name: "targetStatus" });
  return {
    id,
    data,
    years,
    yearId,
    selectedYear,
    view,
    changeView,
    placement,
    sections,
    selectedSection,
    availableSeats: sections.reduce((sum, section) => sum + section.availableSeats, 0),
    changeYear,
    changeSection,
    query,
    setQuery: (value: string) => {
      setQuery(value);
      setPage(1);
    },
    pagination,
    setPage,
    statusTarget,
    openStatusPanel,
    closeStatusPanel,
    registerStatusPanelExit,
    statusForm,
    statusTargetValue,
    submitStatusChange,
    canChangeStatus,
    busy,
    refreshing,
    refresh,
  };
}
export type EnrollmentsWorkspaceState = ReturnType<typeof useEnrollmentsWorkspace>;

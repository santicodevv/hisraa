"use client";
import { useEffect, useRef, useState, type BaseSyntheticEvent } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useUnsavedChanges } from "@/features/platform/hooks/use-unsaved-changes";
import { useSchoolFeedback } from "../../hooks/use-school-feedback";
import { paginateRecords } from "../../students/schemas/student-directory";
import type { ProblemDetails } from "@/lib/api/types";
import {
  getTeacherGrades,
  publishGradingPeriod,
  reopenGradingPeriod,
  saveTeacherGrades,
} from "../api/grading-api";
import {
  gradingPeriod,
  matchesGradingQuery,
  periodCorrectionSchema,
  projectGradeDrafts,
  type PeriodCorrectionValues,
} from "../schemas/grading-view";
import type { TeacherGradingWorkspaceDto } from "../schemas/grading-types";

export interface TeacherGradingData {
  assignmentId: string;
  period: string;
  page?: number;
  /** Null cuando el cuaderno aún debe cargarse desde el navegador. */
  workspace: TeacherGradingWorkspaceDto | null;
  initialProblem: ProblemDetails | null;
  canRead: boolean;
  csrfToken: string;
}
export interface TeacherGradingOptions {
  /** Dirección que se escribe en la URL al cambiar de período. */
  periodHref?: (period: string) => string;
  onDirtyChange?: (dirty: boolean) => void;
}
type Feedback = { tone: "success" | "error"; title: string; detail?: string; status?: number };
export function useTeacherGrading(
  data: TeacherGradingData,
  { periodHref, onDirtyChange }: TeacherGradingOptions = {},
) {
  const router = useRouter();
  const [workspace, setWorkspace] = useState(data.workspace);
  const [period, setPeriod] = useState(gradingPeriod(data.period));
  const [query, updateQuery] = useState("");
  const [page, updatePage] = useState(data.page ?? 1);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState(data.initialProblem);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [busy, setBusy] = useState(data.canRead && !data.workspace && !data.initialProblem);
  const [action, setAction] = useState<"publish" | "reopen" | null>(null);
  const [studentId, setStudentId] = useState<string | null>(null);
  const inFlight = useRef(false);
  const loadVersion = useRef(0);
  const mounted = useRef(true);
  const loadOnMount = useRef(busy);
  const correctionForm = useForm<PeriodCorrectionValues>({
    resolver: zodResolver(periodCorrectionSchema),
    defaultValues: { reason: "" },
  });
  useSchoolFeedback(feedback);
  const validContext =
    workspace?.selectedTeacherAssignmentId === data.assignmentId &&
    workspace?.selectedPeriodCode === period;
  const contextReady = data.canRead && validContext;
  const rows = projectGradeDrafts(contextReady ? (workspace?.gradebookRows ?? []) : [], drafts);
  const dirtyRows = rows.filter((row) => row.isDirty);
  const dirty = dirtyRows.length > 0 || (action === "reopen" && correctionForm.formState.isDirty);
  const confirmLeave = useUnsavedChanges(dirty);
  useEffect(() => {
    onDirtyChange?.(dirty);
    return () => onDirtyChange?.(false);
  }, [dirty, onDirtyChange]);
  const canEdit = data.canRead && Boolean(validContext && workspace?.canRecord) && !busy;
  const filteredRows = rows.filter((row) =>
    matchesGradingQuery(`${row.studentFullName} ${row.studentCode}`, query),
  );
  const rowList = paginateRecords(filteredRows, page);
  const student =
    rowList.rows.find((row) => row.enrollmentId === studentId && !row.ownershipBlocked) ??
    rowList.rows.find((row) => !row.ownershipBlocked) ??
    null;
  const selectableRows = filteredRows.filter((row) => !row.ownershipBlocked);
  const studentIndex = selectableRows.findIndex(
    (row) => row.enrollmentId === student?.enrollmentId,
  );
  function setPage(value: number) {
    setStudentId(null);
    updatePage(value);
  }
  function setQuery(value: string) {
    updateQuery(value);
    setPage(1);
  }
  function moveStudent(offset: number) {
    const target = selectableRows[studentIndex + offset];
    if (!target) return;
    const index = filteredRows.findIndex((row) => row.enrollmentId === target.enrollmentId);
    setPage(Math.floor(index / 10) + 1);
    setStudentId(target.enrollmentId);
  }
  function setScore(enrollmentId: string, value: string) {
    if (
      !canEdit ||
      !rows.some(
        (row) => row.enrollmentId === enrollmentId && !row.isLocked && !row.ownershipBlocked,
      )
    )
      return;
    setDrafts((previous) => ({ ...previous, [enrollmentId]: value }));
  }
  async function load(nextPeriod = period) {
    const version = ++loadVersion.current;
    setProblem(null);
    const result = await getTeacherGrades(data.assignmentId, nextPeriod);
    if (!mounted.current || version !== loadVersion.current) return false;
    if (!result.ok) {
      setProblem({ ...result.problem, status: result.status });
      setWorkspace(null);
      return false;
    }
    setWorkspace(result.data);
    return true;
  }
  useEffect(() => {
    mounted.current = true;
    if (loadOnMount.current)
      void load().finally(() => {
        if (mounted.current) setBusy(false);
      });
    return () => {
      mounted.current = false;
    };
    // Carga inicial única: la materia cambia remontando el panel con otra key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  async function refresh() {
    if (!data.canRead) {
      router.refresh();
      return;
    }
    if (inFlight.current || !confirmLeave()) return;
    inFlight.current = true;
    setBusy(true);
    try {
      if (await load()) setDrafts({});
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  async function changePeriod(value: string) {
    const next = gradingPeriod(value);
    if (!data.canRead || next === period || inFlight.current || !confirmLeave()) return;
    inFlight.current = true;
    setBusy(true);
    setPeriod(next);
    setDrafts({});
    updateQuery("");
    updatePage(1);
    setStudentId(null);
    if (periodHref) window.history.replaceState(null, "", periodHref(next));
    try {
      await load(next);
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  async function save() {
    if (
      !canEdit ||
      !workspace?.activePolicy ||
      !workspace.selectedSectionId ||
      !workspace.selectedSubjectId ||
      !dirtyRows.length ||
      inFlight.current
    )
      return;
    if (
      dirtyRows.some(
        (row) =>
          !row.scoreInput.trim() ||
          !Number.isFinite(Number(row.scoreInput)) ||
          Number(row.scoreInput) < 0 ||
          Number(row.scoreInput) > 100,
      )
    ) {
      setFeedback({
        tone: "error",
        title: "Revisa las calificaciones",
        detail: "Indica una nota válida entre 0 y 100 para cada estudiante modificado.",
      });
      return;
    }
    inFlight.current = true;
    setBusy(true);
    setFeedback(null);
    try {
      const result = await saveTeacherGrades(
        {
          teacherAssignmentId: data.assignmentId,
          sectionId: workspace.selectedSectionId,
          subjectId: workspace.selectedSubjectId,
          evaluationPolicyVersionId: workspace.activePolicy.id,
          periodCode: period,
          grades: dirtyRows.map((row) => ({
            enrollmentId: row.enrollmentId,
            numericScore: Number(row.scoreInput),
          })),
        },
        data.csrfToken,
      );
      if (!mounted.current) return;
      if (!result.ok) {
        setFeedback({ tone: "error", ...result.problem, status: result.status });
        return;
      }
      setDrafts({});
      await load();
      setFeedback({
        tone: "success",
        title: "Calificaciones guardadas",
        detail: "El período continúa sin publicar.",
      });
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  async function publish() {
    if (
      !data.canRead ||
      !validContext ||
      !workspace?.canPublish ||
      !workspace.activePolicy ||
      dirtyRows.length ||
      inFlight.current
    )
      return;
    inFlight.current = true;
    setBusy(true);
    setFeedback(null);
    try {
      const result = await publishGradingPeriod(
        data.assignmentId,
        period,
        workspace.activePolicy.id,
        data.csrfToken,
      );
      if (!mounted.current) return;
      if (!result.ok) {
        setFeedback({ tone: "error", ...result.problem, status: result.status });
        return;
      }
      setAction(null);
      await load();
      setFeedback({
        tone: "success",
        title: `${period} publicado`,
        detail: "La nota final requiere la revisión del docente tutor.",
      });
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  const submitCorrection = (event?: BaseSyntheticEvent) =>
    correctionForm.handleSubmit(async ({ reason }) => {
      if (!data.canRead || !validContext || !workspace?.canReopen || inFlight.current) return;
      inFlight.current = true;
      setBusy(true);
      setFeedback(null);
      try {
        const result = await reopenGradingPeriod(data.assignmentId, period, reason, data.csrfToken);
        if (!mounted.current) return;
        if (!result.ok) {
          setFeedback({ tone: "error", ...result.problem, status: result.status });
          return;
        }
        setAction(null);
        correctionForm.reset();
        await load();
        setFeedback({
          tone: "success",
          title: "Período abierto para corrección",
          detail:
            "Publica la nueva versión al terminar. La revisión final anterior debe actualizarse.",
        });
      } finally {
        inFlight.current = false;
        if (mounted.current) setBusy(false);
      }
    })(event);
  return {
    data,
    workspace,
    period,
    query,
    setQuery,
    rowList,
    setPage,
    rows,
    dirtyCount: dirtyRows.length,
    canEdit,
    contextReady,
    busy,
    problem,
    refresh,
    changePeriod,
    save,
    action,
    correctionForm,
    submitCorrection,
    publish,
    openPublish: () => {
      if (data.canRead && validContext && workspace?.canPublish && !dirtyRows.length && !busy)
        setAction("publish");
    },
    openCorrection: () => {
      if (data.canRead && validContext && workspace?.canReopen && !busy) {
        correctionForm.reset({ reason: "" });
        setAction("reopen");
      }
    },
    closeAction: () => {
      if (!busy) setAction(null);
    },
    setScore,
    student,
    studentPosition: studentIndex + 1,
    studentTotal: selectableRows.length,
    canPreviousStudent: studentIndex > 0,
    canNextStudent: studentIndex >= 0 && studentIndex < selectableRows.length - 1,
    previousStudent: () => moveStudent(-1),
    nextStudent: () => moveStudent(1),
    selectStudent: (id: string) => {
      if (rowList.rows.some((row) => row.enrollmentId === id && !row.ownershipBlocked))
        setStudentId(id);
    },
  };
}
export type TeacherGradingState = ReturnType<typeof useTeacherGrading>;

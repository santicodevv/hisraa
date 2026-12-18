"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useUnsavedChanges } from "@/features/platform/hooks/use-unsaved-changes";
import { useSchoolFeedback } from "../../hooks/use-school-feedback";
import { paginateRecords } from "../../students/schemas/student-directory";
import type { ProblemDetails } from "@/lib/api/types";
import { getTeacherGrades, publishGradingPeriod, saveTeacherGrades } from "../api/grading-api";
import {
  gradingPeriod,
  matchesGradingFilter,
  matchesGradingQuery,
  parseGradeInput,
  projectGradeDrafts,
  summarizeGradeRows,
  type GradingFilter,
} from "../schemas/grading-view";
import { GRADING_PERIODS, type TeacherGradingWorkspaceDto } from "../schemas/grading-types";

/** El período no se elige: el servidor abre el primero de P1–P4 que aún no está publicado. */
export interface TeacherGradingData {
  assignmentId: string;
  page?: number;
  /** Null cuando el cuaderno aún debe cargarse desde el navegador. */
  workspace: TeacherGradingWorkspaceDto | null;
  initialProblem: ProblemDetails | null;
  canRead: boolean;
  csrfToken: string;
}
export interface TeacherGradingOptions {
  onDirtyChange?: (dirty: boolean) => void;
}
type Feedback = { tone: "success" | "error"; title: string; detail?: string; status?: number };
export function useTeacherGrading(
  data: TeacherGradingData,
  { onDirtyChange }: TeacherGradingOptions = {},
) {
  const router = useRouter();
  const [workspace, setWorkspace] = useState(data.workspace);
  const [query, updateQuery] = useState("");
  const [filter, updateFilter] = useState<GradingFilter>("all");
  const [page, updatePage] = useState(data.page ?? 1);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState(data.initialProblem);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [busy, setBusy] = useState(data.canRead && !data.workspace && !data.initialProblem);
  const [action, setAction] = useState<"publish" | null>(null);
  const inFlight = useRef(false);
  const loadVersion = useRef(0);
  const mounted = useRef(true);
  const loadOnMount = useRef(busy);
  useSchoolFeedback(feedback);
  const validContext = workspace?.selectedTeacherAssignmentId === data.assignmentId;
  const period = gradingPeriod(workspace?.selectedPeriodCode);
  const publishedPeriods = GRADING_PERIODS.filter((code) =>
    workspace?.periodPublications.some((item) => item.periodCode === code && item.isPublished),
  );
  const contextReady = data.canRead && validContext;
  const rows = projectGradeDrafts(contextReady ? (workspace?.gradebookRows ?? []) : [], drafts);
  const dirtyRows = rows.filter((row) => row.isDirty);
  const dirty = dirtyRows.length > 0;
  const confirmLeave = useUnsavedChanges(dirty);
  useEffect(() => {
    onDirtyChange?.(dirty);
    return () => onDirtyChange?.(false);
  }, [dirty, onDirtyChange]);
  const canEdit = data.canRead && Boolean(validContext && workspace?.canRecord) && !busy;
  const minPassing = workspace?.activePolicy?.minPassingScore;
  const summary = summarizeGradeRows(rows, minPassing);
  const filteredRows = rows.filter(
    (row) =>
      matchesGradingFilter(row, filter, minPassing) &&
      matchesGradingQuery(`${row.studentFullName} ${row.studentCode}`, query),
  );
  const rowList = paginateRecords(filteredRows, page);
  const setPage = updatePage;
  function setQuery(value: string) {
    updateQuery(value);
    updatePage(1);
  }
  function setFilter(value: GradingFilter) {
    updateFilter(value);
    updatePage(1);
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
  async function load() {
    const version = ++loadVersion.current;
    setProblem(null);
    const result = await getTeacherGrades(data.assignmentId);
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
    if (dirtyRows.some((row) => parseGradeInput(row.scoreInput) === null)) {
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
      const published = period;
      const next = GRADING_PERIODS[GRADING_PERIODS.indexOf(published) + 1];
      setAction(null);
      updateQuery("");
      updateFilter("all");
      updatePage(1);
      await load();
      setFeedback({
        tone: "success",
        title: `${published} publicado`,
        detail: next
          ? `${next} quedó habilitado para calificar.`
          : "Los cuatro períodos están publicados. La final requiere la revisión del docente tutor.",
      });
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  }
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
    save,
    publishedPeriods,
    action,
    publish,
    openPublish: () => {
      if (data.canRead && validContext && workspace?.canPublish && !dirtyRows.length && !busy)
        setAction("publish");
    },
    closeAction: () => {
      if (!busy) setAction(null);
    },
    setScore,
    filter,
    setFilter,
    summary,
    minPassing,
    discard: () => {
      if (!busy && confirmLeave()) setDrafts({});
    },
  };
}
export type TeacherGradingState = ReturnType<typeof useTeacherGrading>;

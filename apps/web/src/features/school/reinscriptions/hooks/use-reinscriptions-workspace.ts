"use client";
import { useCallback, useMemo, useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useSchoolFeedback } from "../../hooks/use-school-feedback";
import { usePanelExitRegistration } from "../../hooks/use-school-panel-motion";
import {
  fetchReinscriptionOverview,
  saveReinscriptions,
  savePendingExam,
  saveSubjectRecovery,
  updateReinscriptionRule,
} from "../api/reinscriptions-api";
import {
  REINSCRIPTION_MAX_ITEMS,
  buildReinscriptionItems,
  buildPendingExamRequest,
  buildSubjectRecoveryRequest,
  filterPendingExamRows,
  listPendingExamRows,
  pendingExamDraftKey,
  recoveryDraftKey,
  describeBlockers,
  filterReinscriptionRows,
  paginateReinscriptionRows,
  listReinscriptionSections,
  localizeReinscriptionProblem,
  pickDefaultYears,
  reinscriptionRuleSchema,
  resolveReinscriptionRow,
  ruleToFormValues,
  selectReinscriptionRequirements,
  summarizeReinscriptions,
  toSaveReinscriptionsRequest,
  type PendingExamDrafts,
  type PendingExamFilter,
  type RecoveryDraft,
  type RecoveryDrafts,
  type ReinscriptionDecisionFilter,
  type ReinscriptionDraft,
  type ReinscriptionDrafts,
  type ReinscriptionOverviewDto,
  type ReinscriptionResultFilter,
  type ReinscriptionRowDto,
  type ReinscriptionRuleFormValues,
  type ReinscriptionStatus,
} from "../schemas/reinscription-schemas";
import type { DocumentRequirementDto } from "../../admissions/schemas/admission-schemas";
import type { AcademicYearDto, GradeLevelDto, ProblemDetails } from "@/lib/api/types";

export interface UseReinscriptionsWorkspaceParams {
  initialOverview: ReinscriptionOverviewDto | null;
  requirements: DocumentRequirementDto[];
  academicYears: AcademicYearDto[];
  gradeLevels: GradeLevelDto[];
  initialProblem: ProblemDetails | null;
  csrfToken: string;
  canManage: boolean;
  reinscriptionsAvailable: boolean;
}

function toProblem(result: { problem: ProblemDetails; status: number }): ProblemDetails {
  return localizeReinscriptionProblem({ ...result.problem, status: result.status });
}

export type WorkspaceView = "endOfYear" | "pending";

export function useReinscriptionsWorkspace({
  initialOverview,
  requirements: allRequirements,
  academicYears,
  gradeLevels,
  initialProblem,
  csrfToken,
  canManage,
  reinscriptionsAvailable,
}: UseReinscriptionsWorkspaceParams) {
  const defaults = useMemo(() => pickDefaultYears(academicYears), [academicYears]);
  const [available, setAvailable] = useState(reinscriptionsAvailable);
  const [overview, setOverview] = useState(initialOverview);
  const [sourceYearId, setSourceYearId] = useState(
    initialOverview?.sourceAcademicYearId ?? defaults.sourceId,
  );
  const [targetYearId, setTargetYearId] = useState(
    initialOverview?.targetAcademicYearId ?? defaults.targetId,
  );
  const [resultFilter, setResultFilter] = useState<ReinscriptionResultFilter>("all");
  const [decisionFilter, setDecisionFilter] = useState<ReinscriptionDecisionFilter>("all");
  const [sectionFilter, setSectionFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [drafts, setDrafts] = useState<ReinscriptionDrafts>({});
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const [panelRowId, setPanelRowId] = useState<string | null>(null);
  const [recoveryRowId, setRecoveryRowId] = useState<string | null>(null);
  const [recoveryDrafts, setRecoveryDrafts] = useState<RecoveryDrafts>({});
  const [view, setView] = useState<WorkspaceView>("endOfYear");
  const [pendingFilter, setPendingFilter] = useState<PendingExamFilter>("all");
  const [pendingQuery, setPendingQuery] = useState("");
  const [pendingPage, setPendingPageState] = useState({ key: "", page: 1 });
  const [pendingDrafts, setPendingDrafts] = useState<PendingExamDrafts>({});
  const [ruleEditing, setRuleEditing] = useState(false);
  const [problem, setProblem] = useState<ProblemDetails | null>(initialProblem);
  const [formProblem, setFormProblem] = useState<ProblemDetails | null>(null);
  const [blockMessage, setBlockMessage] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: "success"; title: string } | null>(null);
  const [isPending, startTransition] = useTransition();
  const panelExit = usePanelExitRegistration();

  useSchoolFeedback(feedback);

  const requirements = useMemo(
    () => selectReinscriptionRequirements(allRequirements),
    [allRequirements],
  );
  const requirementIds = useMemo(
    () => new Set(requirements.map((item) => item.id)),
    [requirements],
  );
  const gradeOptions = useMemo(
    () => gradeLevels.map((grade) => ({ value: grade.id, label: grade.displayName })),
    [gradeLevels],
  );
  const gradeNames = useMemo(
    () => new Map(gradeLevels.map((grade) => [grade.id, grade.displayName])),
    [gradeLevels],
  );
  const yearOptions = useMemo(
    () => academicYears.map((year) => ({ value: year.id, label: `${year.code} · ${year.name}` })),
    [academicYears],
  );

  const rows = useMemo(() => overview?.rows ?? [], [overview]);
  const summary = useMemo(() => summarizeReinscriptions(rows), [rows]);
  const sectionOptions = useMemo(() => listReinscriptionSections(rows), [rows]);
  const filtered = useMemo(
    () =>
      filterReinscriptionRows(rows, {
        result: resultFilter,
        decision: decisionFilter,
        sectionId: sectionFilter,
        query,
      }),
    [rows, resultFilter, decisionFilter, sectionFilter, query],
  );
  const filterKey = `${resultFilter}|${decisionFilter}|${sectionFilter}|${query}|${overview?.sourceAcademicYearId ?? ""}`;
  const [pageState, setPageState] = useState({ key: filterKey, page: 1 });
  const paged = useMemo(
    () => paginateReinscriptionRows(filtered, pageState.key === filterKey ? pageState.page : 1),
    [filtered, pageState, filterKey],
  );
  const setPage = useCallback(
    (page: number) => setPageState({ key: filterKey, page }),
    [filterKey],
  );
  const pendingRows = useMemo(() => listPendingExamRows(rows), [rows]);
  const pendingFiltered = useMemo(
    () => filterPendingExamRows(rows, { status: pendingFilter, query: pendingQuery }),
    [rows, pendingFilter, pendingQuery],
  );
  const pendingKey = `${pendingFilter}|${pendingQuery}|${overview?.sourceAcademicYearId ?? ""}`;
  const pendingPaged = useMemo(
    () =>
      paginateReinscriptionRows(
        pendingFiltered,
        pendingPage.key === pendingKey ? pendingPage.page : 1,
      ),
    [pendingFiltered, pendingPage, pendingKey],
  );
  const setPendingPage = useCallback(
    (page: number) => setPendingPageState({ key: pendingKey, page }),
    [pendingKey],
  );
  const panelRow = useMemo(
    () => rows.find((row) => row.sourceEnrollmentId === panelRowId) ?? null,
    [rows, panelRowId],
  );
  const recoveryRow = useMemo(
    () => rows.find((row) => row.sourceEnrollmentId === recoveryRowId) ?? null,
    [rows, recoveryRowId],
  );
  const resolve = useCallback(
    (row: ReinscriptionRowDto) => resolveReinscriptionRow(row, drafts[row.sourceEnrollmentId]),
    [drafts],
  );
  const selectedRows = useMemo(
    () => rows.filter((row) => selected.has(row.sourceEnrollmentId)),
    [rows, selected],
  );
  const allVisibleSelected =
    filtered.length > 0 && filtered.every((row) => selected.has(row.sourceEnrollmentId));

  const ruleForm = useForm<ReinscriptionRuleFormValues>({
    resolver: zodResolver(reinscriptionRuleSchema),
    defaultValues: ruleToFormValues(initialOverview?.rule),
  });

  const resetWorkingState = () => {
    setDrafts({});
    setSelected(new Set());
    setExpanded(new Set());
    setPanelRowId(null);
    setRecoveryRowId(null);
    setRecoveryDrafts({});
    setPendingDrafts({});
    setBlockMessage(null);
  };

  const loadOverview = useCallback((sourceId: string, targetId: string, keepWork = false) => {
    if (!sourceId || !targetId) return;
    startTransition(async () => {
      const result = await fetchReinscriptionOverview(sourceId, targetId);
      if (result.ok) {
        setOverview(result.data);
        setAvailable(true);
        setProblem(null);
        ruleForm.reset(ruleToFormValues(result.data.rule));
      } else {
        setProblem(toProblem(result));
        if (!keepWork) setOverview(null);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const changeYears = (sourceId: string, targetId: string) => {
    setSourceYearId(sourceId);
    setTargetYearId(targetId);
    setOverview(null);
    setResultFilter("all");
    setDecisionFilter("all");
    setSectionFilter("all");
    setQuery("");
    setPendingFilter("all");
    setPendingQuery("");
    setFormProblem(null);
    resetWorkingState();
    loadOverview(sourceId, targetId);
  };
  const changeSourceYear = (id: string) => changeYears(id, targetYearId);
  const changeTargetYear = (id: string) => changeYears(sourceYearId, id);
  const handleRefresh = () => {
    setProblem(null);
    loadOverview(sourceYearId, targetYearId, true);
  };

  const updateDraft = (id: string, patch: ReinscriptionDraft) => {
    setBlockMessage(null);
    setDrafts((current) => ({ ...current, [id]: { ...current[id], ...patch } }));
  };
  const toggleSelected = (id: string) =>
    setSelected((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const toggleAllVisible = () =>
    setSelected((current) => {
      const next = new Set(current);
      if (allVisibleSelected) filtered.forEach((row) => next.delete(row.sourceEnrollmentId));
      else filtered.forEach((row) => next.add(row.sourceEnrollmentId));
      return next;
    });
  const clearSelection = () => setSelected(new Set());
  const toggleExpanded = (id: string) =>
    setExpanded((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const openPanel = (row: ReinscriptionRowDto) => {
    if (!canManage) return;
    setFormProblem(null);
    setPanelRowId(row.sourceEnrollmentId);
  };
  const closePanel = () => {
    setPanelRowId(null);
    setFormProblem(null);
  };

  const openRecovery = (row: ReinscriptionRowDto) => {
    if (!canManage) return;
    setFormProblem(null);
    setPanelRowId(null);
    setRecoveryRowId(row.sourceEnrollmentId);
  };
  const closeRecovery = () => {
    setRecoveryRowId(null);
    setFormProblem(null);
  };
  const updateRecoveryDraft = (enrollmentId: string, subjectId: string, patch: RecoveryDraft) => {
    setFormProblem(null);
    const key = recoveryDraftKey(enrollmentId, subjectId);
    setRecoveryDrafts((current) => ({ ...current, [key]: { ...current[key], ...patch } }));
  };
  /** Un PUT por materia; luego recarga la vista general para recalcular el resultado. */
  const saveRecovery = (subjectId: string) => {
    if (!canManage || !recoveryRow) return;
    const subject = recoveryRow.subjects.find((item) => item.subjectId === subjectId);
    if (!subject) return;
    const enrollmentId = recoveryRow.sourceEnrollmentId;
    const key = recoveryDraftKey(enrollmentId, subjectId);
    const build = buildSubjectRecoveryRequest(
      sourceYearId,
      enrollmentId,
      subject,
      recoveryDrafts[key],
    );
    if (!build.ok) {
      setFormProblem({ title: "Nota inválida", detail: build.message, status: 400 });
      return;
    }
    setFormProblem(null);
    startTransition(async () => {
      const result = await saveSubjectRecovery(build.request, csrfToken);
      if (!result.ok) {
        setFormProblem(toProblem(result));
        return;
      }
      setRecoveryDrafts((current) =>
        Object.fromEntries(Object.entries(current).filter(([item]) => item !== key)),
      );
      const refreshed = await fetchReinscriptionOverview(sourceYearId, targetYearId);
      if (refreshed.ok) setOverview(refreshed.data);
      else setProblem(toProblem(refreshed));
      setFeedback({ tone: "success", title: `Recuperación de ${subject.subjectName} guardada` });
    });
  };

  const updatePendingDraft = (enrollmentId: string, subjectId: string, value: string) => {
    setFormProblem(null);
    const key = pendingExamDraftKey(enrollmentId, subjectId);
    setPendingDrafts((current) => ({ ...current, [key]: value }));
  };
  /** Guarda el examen de una asignatura pendiente y recarga la vista general. */
  const savePendingScore = (enrollmentId: string, subjectId: string) => {
    if (!canManage) return;
    const subject = rows
      .find((row) => row.sourceEnrollmentId === enrollmentId)
      ?.carriedSubjects.find((item) => item.subjectId === subjectId);
    if (!subject) return;
    const key = pendingExamDraftKey(enrollmentId, subjectId);
    const build = buildPendingExamRequest(subject, pendingDrafts[key]);
    if (!build.ok) {
      setProblem({ title: "Nota inválida", detail: build.message, status: 400 });
      return;
    }
    setProblem(null);
    startTransition(async () => {
      const result = await savePendingExam(build.request, csrfToken);
      if (!result.ok) {
        setProblem(toProblem(result));
        return;
      }
      setPendingDrafts((current) =>
        Object.fromEntries(Object.entries(current).filter(([item]) => item !== key)),
      );
      const refreshed = await fetchReinscriptionOverview(sourceYearId, targetYearId);
      if (refreshed.ok) setOverview(refreshed.data);
      else setProblem(toProblem(refreshed));
      setFeedback({ tone: "success", title: `Examen de ${subject.subjectName} guardado` });
    });
  };

  const submit = (targets: readonly ReinscriptionRowDto[], status: ReinscriptionStatus) => {
    if (!canManage || !overview || !targets.length) return;
    setBlockMessage(null);
    setFormProblem(null);
    if (targets.length > REINSCRIPTION_MAX_ITEMS) {
      setBlockMessage(`Selecciona máximo ${REINSCRIPTION_MAX_ITEMS} estudiantes por operación.`);
      return;
    }
    const { items, blockers } = buildReinscriptionItems(targets, drafts, status, requirementIds);
    if (blockers.length) {
      setBlockMessage(describeBlockers(blockers));
      return;
    }
    const payload = toSaveReinscriptionsRequest(sourceYearId, targetYearId, items);
    const hadPanel = panelRowId !== null;
    startTransition(async () => {
      const result = await saveReinscriptions(payload, csrfToken);
      if (!result.ok) {
        const mapped = toProblem(result);
        if (hadPanel) setFormProblem(mapped);
        else setProblem(mapped);
        return;
      }
      const savedIds = new Set(items.map((item) => item.sourceEnrollmentId));
      setOverview(result.data.overview);
      setProblem(null);
      setDrafts((current) =>
        Object.fromEntries(Object.entries(current).filter(([id]) => !savedIds.has(id))),
      );
      setSelected((current) => new Set([...current].filter((id) => !savedIds.has(id))));
      const count = result.data.savedCount;
      setFeedback({
        tone: "success",
        title:
          status === "Reinscribed"
            ? `${count} ${count === 1 ? "estudiante reinscrito" : "estudiantes reinscritos"}`
            : `${count} ${count === 1 ? "estudiante marcado" : "estudiantes marcados"} como no regresa`,
      });
      if (hadPanel) {
        await panelExit.waitForExit();
        closePanel();
      }
    });
  };

  const reinscribeSelected = () => submit(selectedRows, "Reinscribed");
  const markSelectedNotReturning = () => submit(selectedRows, "NotReturning");
  const decidePanelRow = (status: ReinscriptionStatus) => {
    if (panelRow) submit([panelRow], status);
  };

  const openRuleEditor = () => {
    if (!canManage || !overview) return;
    ruleForm.reset(ruleToFormValues(overview.rule));
    setFormProblem(null);
    setRuleEditing(true);
  };
  const closeRuleEditor = () => {
    setRuleEditing(false);
    setFormProblem(null);
  };
  const ruleAllowsPending = useWatch({ control: ruleForm.control, name: "allowPendingSubjects" });
  const submitRule = ruleForm.handleSubmit((values) => {
    if (!canManage) return;
    setFormProblem(null);
    startTransition(async () => {
      const result = await updateReinscriptionRule(values, csrfToken);
      if (!result.ok) {
        setFormProblem(toProblem(result));
        return;
      }
      setOverview((current) => (current ? { ...current, rule: result.data } : current));
      setRuleEditing(false);
      setFeedback({ tone: "success", title: "Regla de promoción actualizada" });
      loadOverview(sourceYearId, targetYearId, true);
    });
  });

  return {
    overview,
    rows,
    filtered,
    paged,
    setPage,
    view,
    setView,
    pendingRows,
    pendingFiltered,
    pendingPaged,
    setPendingPage,
    pendingFilter,
    setPendingFilter,
    pendingQuery,
    setPendingQuery,
    pendingDrafts,
    updatePendingDraft,
    savePendingScore,
    summary,
    requirements,
    academicYears,
    yearOptions,
    gradeOptions,
    gradeNames,
    sectionOptions,
    sourceYearId,
    targetYearId,
    changeSourceYear,
    changeTargetYear,
    resultFilter,
    setResultFilter,
    decisionFilter,
    setDecisionFilter,
    sectionFilter,
    setSectionFilter,
    query,
    setQuery,
    problem,
    formProblem,
    blockMessage,
    isPending,
    canManage,
    available,
    resolve,
    updateDraft,
    selected,
    allVisibleSelected,
    toggleSelected,
    toggleAllVisible,
    clearSelection,
    expanded,
    toggleExpanded,
    panelRow,
    openPanel,
    closePanel,
    decidePanelRow,
    registerPanelExit: panelExit.register,
    recoveryRow,
    recoveryDrafts,
    openRecovery,
    closeRecovery,
    updateRecoveryDraft,
    saveRecovery,
    reinscribeSelected,
    markSelectedNotReturning,
    ruleEditing,
    ruleForm,
    ruleAllowsPending,
    openRuleEditor,
    closeRuleEditor,
    submitRule,
    handleRefresh,
  };
}

export type ReinscriptionsWorkspaceState = ReturnType<typeof useReinscriptionsWorkspace>;

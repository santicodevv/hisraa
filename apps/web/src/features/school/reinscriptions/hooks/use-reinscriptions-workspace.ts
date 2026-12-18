"use client";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import toast from "react-hot-toast";
import { useSchoolFeedback } from "../../hooks/use-school-feedback";
import { usePanelExitRegistration } from "../../hooks/use-school-panel-motion";
import { fetchReinscriptionOverview, saveReinscriptions } from "../api/reinscriptions-api";
import {
  REINSCRIPTION_MAX_ITEMS,
  buildReinscriptionItems,
  listPendingExamRows,
  countReinscriptionDecisions,
  describeBlockers,
  describePromotionSettings,
  filterReinscriptionRows,
  paginateReinscriptionRows,
  listReinscriptionSections,
  localizeReinscriptionProblem,
  pickDefaultYears,
  resolveReinscriptionRow,
  selectReinscriptionRequirements,
  summarizeReinscriptions,
  toSaveReinscriptionsRequest,
  type ReinscriptionDecisionFilter,
  type ReinscriptionDraft,
  type ReinscriptionDrafts,
  type ReinscriptionOverviewDto,
  type ReinscriptionResultFilter,
  type ReinscriptionRowDto,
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
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const [panelRowId, setPanelRowId] = useState<string | null>(null);
  const [problem, setProblem] = useState<ProblemDetails | null>(initialProblem);
  const [formProblem, setFormProblem] = useState<ProblemDetails | null>(null);
  const [blockMessage, setBlockMessage] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: "success"; title: string } | null>(null);
  const [isPending, startTransition] = useTransition();
  const panelExit = usePanelExitRegistration();
  const notifiedDefaultRule = useRef(false);

  useSchoolFeedback(feedback);

  useEffect(() => {
    if (!overview?.rule.isDefault || notifiedDefaultRule.current) return;
    notifiedDefaultRule.current = true;
    const summaryLine = describePromotionSettings(overview.rule)[0] ?? "";
    toast(
      `Usando regla de promoción por defecto (${summaryLine} Mínima: ${overview.minPassingScore}).`,
      { id: "reinscription-default-rule", duration: 5000 },
    );
  }, [overview]);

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
    () => academicYears.map((year) => ({ value: year.id, label: year.code })),
    [academicYears],
  );

  const rows = useMemo(() => overview?.rows ?? [], [overview]);
  const summary = useMemo(() => summarizeReinscriptions(rows), [rows]);
  const decisionCounts = useMemo(
    () => countReinscriptionDecisions(summary, rows.length),
    [summary, rows.length],
  );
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
  const panelRow = useMemo(
    () => rows.find((row) => row.sourceEnrollmentId === panelRowId) ?? null,
    [rows, panelRowId],
  );
  const resolve = useCallback(
    (row: ReinscriptionRowDto) => resolveReinscriptionRow(row, drafts[row.sourceEnrollmentId]),
    [drafts],
  );

  const resetWorkingState = () => {
    setDrafts({});
    setExpanded(new Set());
    setPanelRowId(null);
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
      } else {
        setProblem(toProblem(result));
        if (!keepWork) setOverview(null);
      }
    });
  }, []);

  const changeYears = (sourceId: string, targetId: string) => {
    setSourceYearId(sourceId);
    setTargetYearId(targetId);
    setOverview(null);
    setResultFilter("all");
    setDecisionFilter("all");
    setSectionFilter("all");
    setQuery("");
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
      const message = describeBlockers(blockers);
      setBlockMessage(message);
      toast.error(message, { id: "reinscription-blocker" });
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

  const decidePanelRow = (status: ReinscriptionStatus) => {
    if (panelRow) submit([panelRow], status);
  };
  /** Decisión directa desde la tarjeta: usa el resultado y grado sugeridos o ajustados. */
  const decideRow = (row: ReinscriptionRowDto, status: ReinscriptionStatus) =>
    submit([row], status);

  return {
    overview,
    rows,
    filtered,
    paged,
    setPage,
    pendingRows,
    summary,
    decisionCounts,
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
    expanded,
    toggleExpanded,
    panelRow,
    openPanel,
    closePanel,
    decidePanelRow,
    decideRow,
    registerPanelExit: panelExit.register,
    handleRefresh,
  };
}

export type ReinscriptionsWorkspaceState = ReturnType<typeof useReinscriptionsWorkspace>;

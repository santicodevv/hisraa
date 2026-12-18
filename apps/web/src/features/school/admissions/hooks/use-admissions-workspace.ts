"use client";
import { useCallback, useMemo, useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useSchoolFeedback } from "../../hooks/use-school-feedback";
import { usePanelExitRegistration } from "../../hooks/use-school-panel-motion";
import {
  acceptAdmission,
  createAdmission,
  fetchAdmissions,
  rejectAdmission,
  updateAdmission,
} from "../api/admissions-api";
import { paginateRecords } from "../../students/schemas/student-directory";
import {
  acceptAdmissionSchema,
  admissionSchema,
  admissionToFormValues,
  emptyAdmissionValues,
  filterAdmissions,
  getAdmissionDocumentProgress,
  rejectAdmissionSchema,
  selectAdmissionRequirements,
  summarizeAdmissions,
  toUpsertAdmissionRequest,
  type AcceptAdmissionFormValues,
  type AdmissionApplicationDto,
  type AdmissionFormValues,
  type AdmissionStatusFilter,
  type DocumentRequirementDto,
  type RejectAdmissionFormValues,
} from "../schemas/admission-schemas";
import type { AcademicYearDto, GradeLevelDto, ProblemDetails } from "@/lib/api/types";

export interface UseAdmissionsWorkspaceParams {
  initialAdmissions: AdmissionApplicationDto[];
  requirements: DocumentRequirementDto[];
  academicYears: AcademicYearDto[];
  gradeLevels: GradeLevelDto[];
  initialProblem: ProblemDetails | null;
  csrfToken: string;
  canManage: boolean;
  admissionsAvailable: boolean;
}

type PanelState = { mode: "create" } | { mode: "edit"; admission: AdmissionApplicationDto } | null;

export interface AdmissionAcceptedNotice {
  admissionId: string;
  fullName: string;
  studentId: string | null;
  studentCode: string;
}

function toProblem(result: { problem: ProblemDetails; status: number }): ProblemDetails {
  return { ...result.problem, status: result.status };
}

export function useAdmissionsWorkspace({
  initialAdmissions,
  requirements: allRequirements,
  academicYears,
  gradeLevels,
  initialProblem,
  csrfToken,
  canManage,
  admissionsAvailable,
}: UseAdmissionsWorkspaceParams) {
  const [available, setAvailable] = useState(admissionsAvailable);
  const [admissions, setAdmissions] = useState(initialAdmissions);
  const [statusFilter, setStatusFilterRaw] = useState<AdmissionStatusFilter>("Pending");
  const [query, setQueryRaw] = useState("");
  const [page, setPage] = useState(1);

  const setStatusFilter = useCallback((next: AdmissionStatusFilter) => {
    setStatusFilterRaw(next);
    setPage(1);
  }, []);

  const setQuery = useCallback((next: string) => {
    setQueryRaw(next);
    setPage(1);
  }, []);
  const [problem, setProblem] = useState<ProblemDetails | null>(initialProblem);
  const [formProblem, setFormProblem] = useState<ProblemDetails | null>(null);
  const [panel, setPanel] = useState<PanelState>(null);
  const [acceptTarget, setAcceptTarget] = useState<AdmissionApplicationDto | null>(null);
  const [rejectTarget, setRejectTarget] = useState<AdmissionApplicationDto | null>(null);
  const [accepted, setAccepted] = useState<AdmissionAcceptedNotice | null>(null);
  const [feedback, setFeedback] = useState<{ tone: "success"; title: string } | null>(null);
  const [isPending, startTransition] = useTransition();
  const panelExit = usePanelExitRegistration();
  const acceptExit = usePanelExitRegistration();
  const rejectExit = usePanelExitRegistration();

  useSchoolFeedback(feedback);

  const requirements = useMemo(
    () => selectAdmissionRequirements(allRequirements),
    [allRequirements],
  );
  const openYears = useMemo(() => academicYears.filter((year) => !year.isClosed), [academicYears]);
  const defaultYearId = openYears[0]?.id ?? "";

  const admissionForm = useForm<AdmissionFormValues>({
    resolver: zodResolver(admissionSchema),
    defaultValues: emptyAdmissionValues(defaultYearId),
  });
  const acceptForm = useForm<AcceptAdmissionFormValues>({
    resolver: zodResolver(acceptAdmissionSchema),
    defaultValues: { studentCode: "" },
  });
  const rejectForm = useForm<RejectAdmissionFormValues>({
    resolver: zodResolver(rejectAdmissionSchema),
    defaultValues: { reason: "" },
  });

  const counts = useMemo(() => summarizeAdmissions(admissions), [admissions]);
  const filtered = useMemo(
    () => filterAdmissions(admissions, query, statusFilter),
    [admissions, query, statusFilter],
  );
  const paged = useMemo(() => paginateRecords(filtered, page, 10), [filtered, page]);
  const progressFor = useCallback(
    (admission: AdmissionApplicationDto) =>
      getAdmissionDocumentProgress(admission.receivedRequirementIds, requirements),
    [requirements],
  );

  const upsertLocal = useCallback((dto: AdmissionApplicationDto) => {
    setAdmissions((current) =>
      current.some((item) => item.id === dto.id)
        ? current.map((item) => (item.id === dto.id ? dto : item))
        : [dto, ...current],
    );
  }, []);

  const handleRefresh = useCallback(() => {
    startTransition(async () => {
      const result = await fetchAdmissions();
      if (result.ok) {
        setAdmissions(result.data);
        setAvailable(true);
        setProblem(null);
      } else setProblem(toProblem(result));
    });
  }, []);

  const openCreate = () => {
    if (!canManage) return;
    admissionForm.reset(emptyAdmissionValues(defaultYearId));
    setFormProblem(null);
    setPanel({ mode: "create" });
  };
  const openEdit = (admission: AdmissionApplicationDto) => {
    if (!canManage || admission.status !== "Pending") return;
    admissionForm.reset(admissionToFormValues(admission));
    setFormProblem(null);
    setPanel({ mode: "edit", admission });
  };
  const closePanel = () => {
    setPanel(null);
    setFormProblem(null);
  };
  const openAccept = (admission: AdmissionApplicationDto) => {
    if (!canManage || admission.status !== "Pending") return;
    acceptForm.reset({ studentCode: "" });
    setFormProblem(null);
    setAcceptTarget(admission);
  };
  const closeAccept = () => {
    setAcceptTarget(null);
    setFormProblem(null);
  };
  const openReject = (admission: AdmissionApplicationDto) => {
    if (!canManage || admission.status !== "Pending") return;
    rejectForm.reset({ reason: "" });
    setFormProblem(null);
    setRejectTarget(admission);
  };
  const closeReject = () => {
    setRejectTarget(null);
    setFormProblem(null);
  };

  const submitAdmission = admissionForm.handleSubmit((values) => {
    if (!canManage || !panel) return;
    const payload = toUpsertAdmissionRequest(values);
    setFormProblem(null);
    startTransition(async () => {
      const result =
        panel.mode === "edit"
          ? await updateAdmission(panel.admission.id, payload, csrfToken)
          : await createAdmission(payload, csrfToken);
      if (!result.ok) {
        setFormProblem(toProblem(result));
        return;
      }
      upsertLocal(result.data);
      setFeedback({
        tone: "success",
        title: panel.mode === "edit" ? "Solicitud actualizada" : "Solicitud registrada",
      });
      await panelExit.waitForExit();
      closePanel();
    });
  });

  const submitAccept = acceptForm.handleSubmit((values) => {
    if (!canManage || !acceptTarget) return;
    const target = acceptTarget;
    setFormProblem(null);
    startTransition(async () => {
      const result = await acceptAdmission(target.id, values.studentCode.trim(), csrfToken);
      if (!result.ok) {
        setFormProblem(toProblem(result));
        return;
      }
      upsertLocal(result.data);
      setAccepted({
        admissionId: target.id,
        fullName: result.data.fullName,
        studentId: result.data.studentId ?? null,
        studentCode: result.data.studentCode ?? values.studentCode.trim(),
      });
      await acceptExit.waitForExit();
      closeAccept();
    });
  });

  const submitReject = rejectForm.handleSubmit((values) => {
    if (!canManage || !rejectTarget) return;
    const target = rejectTarget;
    setFormProblem(null);
    startTransition(async () => {
      const result = await rejectAdmission(target.id, values.reason.trim(), csrfToken);
      if (!result.ok) {
        setFormProblem(toProblem(result));
        return;
      }
      upsertLocal(result.data);
      setFeedback({ tone: "success", title: "Solicitud rechazada" });
      await rejectExit.waitForExit();
      closeReject();
    });
  });

  return {
    admissions,
    counts,
    filtered,
    paged,
    setPage,
    requirements,
    openYears,
    academicYears,
    gradeLevels,
    statusFilter,
    setStatusFilter,
    query,
    setQuery,
    problem,
    formProblem,
    isPending,
    canManage,
    available,
    panel,
    acceptTarget,
    rejectTarget,
    accepted,
    dismissAccepted: () => setAccepted(null),
    admissionForm,
    acceptForm,
    rejectForm,
    progressFor,
    handleRefresh,
    openCreate,
    openEdit,
    closePanel,
    openAccept,
    closeAccept,
    openReject,
    closeReject,
    submitAdmission,
    submitAccept,
    submitReject,
    registerPanelExit: panelExit.register,
    registerAcceptExit: acceptExit.register,
    registerRejectExit: rejectExit.register,
  };
}

export type AdmissionsWorkspaceState = ReturnType<typeof useAdmissionsWorkspace>;

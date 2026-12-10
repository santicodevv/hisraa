"use client";
import { useEffect, useRef, useState, type BaseSyntheticEvent } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useUnsavedChanges } from "@/features/platform/hooks/use-unsaved-changes";
import { useSchoolFeedback } from "../../hooks/use-school-feedback";
import { paginateRecords } from "../../students/schemas/student-directory";
import { matchesGradingQuery } from "../../grading/schemas/grading-view";
import {
  finalPublicationSchema,
  type FinalPublicationValues,
} from "../schemas/final-review-schemas";
import {
  approveFinalReview,
  getFinalReview,
  getTutoredSections,
  publishFinalReportCards,
} from "../api/final-review-api";
import type { FinalReviewWorkspaceDto, TutoredSectionDto } from "../schemas/final-review-types";
import type { ProblemDetails } from "@/lib/api/types";

export interface FinalReviewData {
  sectionId: string | null;
  page?: number;
  sections: TutoredSectionDto[] | null;
  workspace: FinalReviewWorkspaceDto | null;
  initialProblem: ProblemDetails | null;
  canRead: boolean;
  csrfToken: string;
}
type Feedback = { tone: "success" | "error"; title: string; detail?: string; status?: number };
export function useFinalReview(data: FinalReviewData) {
  const router = useRouter();
  const [sections, setSections] = useState(data.sections);
  const [workspace, setWorkspace] = useState(data.workspace);
  const [query, updateQuery] = useState("");
  const [page, updatePage] = useState(data.page ?? 1);
  const [studentId, setStudentId] = useState<string | null>(null);
  const [periodPdfCode, setPeriodPdfCode] = useState<string>("P1");
  const [action, setAction] = useState<"approve" | "publish" | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(data.initialProblem);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const inFlight = useRef(false),
    mounted = useRef(true);
  const publicationForm = useForm<FinalPublicationValues>({
    resolver: zodResolver(finalPublicationSchema),
    defaultValues: { isRectification: false, correctionReason: "" },
  });
  useSchoolFeedback(feedback);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const confirmLeave = useUnsavedChanges(action === "publish" && publicationForm.formState.isDirty);
  const canReview = Boolean(
    data.canRead && workspace?.canReview && workspace.sectionId === data.sectionId,
  );
  const students = canReview ? workspace!.students : [];
  const snapshots =
    data.canRead && workspace?.sectionId === data.sectionId ? workspace.snapshots : [];
  const isCurrentFinalPublished = Boolean(
    canReview &&
    workspace?.approvedReviewId &&
    students.length > 0 &&
    students.every((student) =>
      snapshots.some(
        (snapshot) =>
          snapshot.enrollmentId === student.enrollmentId &&
          snapshot.finalReviewId === workspace.approvedReviewId,
      ),
    ),
  );
  const sectionList = paginateRecords(
    (sections ?? []).filter((section) =>
      matchesGradingQuery(`${section.sectionLabel} ${section.academicYearName}`, query),
    ),
    page,
  );
  const studentList = paginateRecords(
    students.filter((student) =>
      matchesGradingQuery(`${student.studentFullName} ${student.studentCode}`, query),
    ),
    page,
  );
  const student = students.find((item) => item.enrollmentId === studentId) ?? null;
  function setPage(value: number) {
    updatePage(value);
    const params = new URLSearchParams(window.location.search);
    params.set("page", String(value));
    window.history.replaceState(null, "", window.location.pathname + "?" + params);
  }
  function setQuery(value: string) {
    updateQuery(value);
    setPage(1);
  }
  async function load() {
    if (data.sectionId) {
      const result = await getFinalReview(data.sectionId);
      if (!mounted.current) return;
      if (result.ok) {
        setWorkspace(result.data);
        setProblem(null);
      } else {
        setWorkspace(null);
        setProblem({ ...result.problem, status: result.status });
      }
    } else {
      const result = await getTutoredSections();
      if (!mounted.current) return;
      if (result.ok) {
        setSections(result.data);
        setProblem(null);
      } else {
        setSections(null);
        setProblem({ ...result.problem, status: result.status });
      }
    }
  }
  async function refresh() {
    if (!data.canRead) {
      router.refresh();
      return;
    }
    if (inFlight.current || !confirmLeave()) return;
    inFlight.current = true;
    setBusy(true);
    try {
      await load();
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  async function approve() {
    if (
      !canReview ||
      !workspace?.canApprove ||
      !workspace.sourceFingerprint ||
      !data.sectionId ||
      inFlight.current
    )
      return;
    inFlight.current = true;
    setBusy(true);
    setFeedback(null);
    try {
      const result = await approveFinalReview(
        data.sectionId,
        workspace.sourceFingerprint,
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
        title: "Revisión final aprobada",
        detail: "La aprobación todavía no publica las boletas.",
      });
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  const submitPublication = (event?: BaseSyntheticEvent) =>
    publicationForm.handleSubmit(async ({ correctionReason }) => {
      if (
        !canReview ||
        !workspace?.canPublish ||
        !workspace.sourceFingerprint ||
        !data.sectionId ||
        inFlight.current
      )
        return;
      inFlight.current = true;
      setBusy(true);
      setFeedback(null);
      try {
        const result = await publishFinalReportCards(
          data.sectionId,
          workspace.sourceFingerprint,
          correctionReason || null,
          data.csrfToken,
        );
        if (!mounted.current) return;
        if (!result.ok) {
          setFeedback({ tone: "error", ...result.problem, status: result.status });
          return;
        }
        setAction(null);
        publicationForm.reset();
        await load();
        setFeedback({
          tone: "success",
          title: "Boletas finales publicadas",
          detail: `${result.data.publishedCount} boletas de la sección.`,
        });
      } finally {
        inFlight.current = false;
        if (mounted.current) setBusy(false);
      }
    })(event);
  return {
    data,
    workspace,
    sections,
    canReview,
    isCurrentFinalPublished,
    students,
    snapshots,
    sectionList,
    studentList,
    query,
    setQuery,
    setPage,
    student,
    setStudentId,
    periodPdfCode,
    setPeriodPdfCode,
    busy,
    problem,
    refresh,
    action,
    approve,
    submitPublication,
    publicationForm,
    openApprove: () => {
      if (canReview && workspace?.canApprove && !busy) setAction("approve");
    },
    openPublish: () => {
      if (canReview && workspace?.canPublish && !busy) {
        publicationForm.reset({ isRectification: snapshots.length > 0, correctionReason: "" });
        setAction("publish");
      }
    },
    closeAction: () => {
      if (!busy) setAction(null);
    },
    back: () => {
      if (!busy && confirmLeave()) router.push("/report-cards");
    },
  };
}
export type FinalReviewState = ReturnType<typeof useFinalReview>;

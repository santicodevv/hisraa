"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import type { ProblemDetails } from "@/lib/api/types";
import { paginateRoster } from "../../courses/schemas/course-schemas";
import {
  approveFinalReview,
  getFinalReview,
  publishFinalReportCards,
} from "../api/final-review-api";
import { canCompleteFinal, finalApprovalRows, isRectification } from "../schemas/final-approval";
import { finalPublicationSchema } from "../schemas/final-review-schemas";
import type { FinalReviewWorkspaceDto } from "../schemas/final-review-types";

const PAGE_SIZE = 8;

/** Aprobación del tutor: revisa la sección completa y, en un solo paso, aprueba y emite los boletines finales. */
export function useFinalApproval(sectionId: string, csrfToken: string) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [workspace, setWorkspace] = useState<FinalReviewWorkspaceDto | null>(null);
  const [problem, setProblem] = useState<ProblemDetails | null>(null);
  const [busy, setBusy] = useState<"loading" | "saving" | null>(null);
  const [query, updateQuery] = useState("");
  const [page, setPage] = useState(1);
  const [reason, setReason] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const rows = useMemo(
    () => (workspace ? finalApprovalRows(workspace, query) : []),
    [workspace, query],
  );
  const rectification = !!workspace && isRectification(workspace);
  const parsed = finalPublicationSchema.safeParse({
    isRectification: rectification,
    correctionReason: reason,
  });

  async function load() {
    setBusy("loading");
    const result = await getFinalReview(sectionId);
    setBusy(null);
    setWorkspace(result.ok ? result.data : null);
    setProblem(result.ok ? null : { ...result.problem, status: result.status });
    return result.ok ? result.data : null;
  }

  return {
    open,
    workspace,
    problem,
    busy,
    query,
    setQuery: (value: string) => {
      updateQuery(value);
      setPage(1);
    },
    list: paginateRoster(rows, page, PAGE_SIZE),
    setPage,
    failedCount: workspace
      ? workspace.students.filter((item) => item.subjects.some((score) => !score.isPassing)).length
      : 0,
    rectification,
    reason,
    setReason,
    reasonError: submitted && !parsed.success ? parsed.error.issues[0].message : null,
    canComplete: canCompleteFinal(workspace),
    start: () => {
      setOpen(true);
      setSubmitted(false);
      setReason("");
      void load();
    },
    close: () => {
      if (busy !== "saving") setOpen(false);
    },
    complete: async () => {
      setSubmitted(true);
      if (!parsed.success || busy || !workspace?.sourceFingerprint || !canCompleteFinal(workspace))
        return;
      const fingerprint = workspace.sourceFingerprint;
      setBusy("saving");
      setProblem(null);
      // La huella garantiza que se emite lo mismo que el tutor tiene delante.
      const approved = workspace.canApprove
        ? await approveFinalReview(sectionId, fingerprint, csrfToken)
        : null;
      const result =
        approved && !approved.ok
          ? approved
          : await publishFinalReportCards(
              sectionId,
              fingerprint,
              parsed.data.correctionReason || null,
              csrfToken,
            );
      if (!result.ok) {
        // Se vuelve a leer para continuar desde donde quedó: pudo aprobarse sin llegar a emitirse.
        await load();
        setProblem({ ...result.problem, status: result.status });
        return;
      }
      setBusy(null);
      setOpen(false);
      toast.success(rectification ? "Boletines finales actualizados" : "Boletines finales listos");
      router.refresh();
    },
  };
}
export type FinalApprovalState = ReturnType<typeof useFinalApproval>;

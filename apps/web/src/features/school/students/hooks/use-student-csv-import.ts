"use client";

import { useCallback, useRef, useState } from "react";
import { useSchoolFeedback } from "@/features/school/hooks/use-school-feedback";
import type {
  BulkStudentImportResultDto,
  BulkStudentImportRow,
  ProblemDetails,
  SectionCapacitySnapshotDto,
} from "@/lib/api/types";
import { importStudentsCsv } from "../api/students-api";
import { buildStudentCsvTemplate, parseStudentCsvText } from "../schemas/student-csv";

interface UseStudentCsvImportParams {
  csrfToken: string;
  availableSections: SectionCapacitySnapshotDto[];
  onImported: () => void;
}

type Feedback = { tone: "success" | "error"; title: string; detail?: string; status?: number };

export function useStudentCsvImport({
  csrfToken,
  availableSections,
  onImported,
}: UseStudentCsvImportParams) {
  const [open, setOpen] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [rows, setRows] = useState<BulkStudentImportRow[]>([]);
  const [parseError, setParseError] = useState<string | null>(null);
  const [sectionId, setSectionId] = useState<string>("");
  const [preview, setPreview] = useState<BulkStudentImportResultDto | null>(null);
  const [validating, setValidating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [problem, setProblem] = useState<ProblemDetails | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const requestSeq = useRef(0);

  useSchoolFeedback(feedback);

  const resetState = useCallback(() => {
    requestSeq.current += 1;
    setFileName(null);
    setRows([]);
    setParseError(null);
    setSectionId("");
    setPreview(null);
    setValidating(false);
    setSubmitting(false);
    setProblem(null);
  }, []);

  const openPanel = useCallback(() => {
    resetState();
    setFeedback(null);
    setOpen(true);
  }, [resetState]);

  const closePanel = useCallback(() => {
    if (submitting) return;
    setOpen(false);
    resetState();
  }, [resetState, submitting]);

  const runDryRun = useCallback(
    async (targetRows: BulkStudentImportRow[], targetSectionId: string) => {
      if (targetRows.length === 0) {
        setPreview(null);
        return;
      }

      const seq = ++requestSeq.current;
      setValidating(true);
      setProblem(null);

      const result = await importStudentsCsv(
        {
          dryRun: true,
          sectionId: targetSectionId || null,
          rows: targetRows,
        },
        csrfToken,
      );

      if (seq !== requestSeq.current) return;
      setValidating(false);

      if (result.ok) {
        setPreview(result.data);
      } else {
        setPreview(null);
        setProblem(result.problem);
      }
    },
    [csrfToken],
  );

  const handleFileChange = useCallback(
    async (file: File | null) => {
      setProblem(null);
      setParseError(null);
      setPreview(null);

      if (!file) {
        setFileName(null);
        setRows([]);
        return;
      }

      setFileName(file.name);
      try {
        const text = await file.text();
        const parsed = parseStudentCsvText(text);
        if (parsed.error) {
          setRows([]);
          setParseError(parsed.error);
          return;
        }
        setRows(parsed.rows);
        await runDryRun(parsed.rows, sectionId);
      } catch {
        setRows([]);
        setParseError("No se pudo leer el archivo seleccionado.");
      }
    },
    [runDryRun, sectionId],
  );

  const handleSectionChange = useCallback(
    (nextSectionId: string) => {
      setSectionId(nextSectionId);
      if (rows.length > 0) {
        void runDryRun(rows, nextSectionId);
      }
    },
    [rows, runDryRun],
  );

  const downloadTemplate = useCallback(() => {
    const content = buildStudentCsvTemplate();
    const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "plantilla-estudiantes.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }, []);

  const handleImport = useCallback(async () => {
    if (submitting || validating || !preview || preview.validCount === 0 || rows.length === 0) {
      return;
    }

    setSubmitting(true);
    setProblem(null);
    setFeedback(null);

    const result = await importStudentsCsv(
      {
        dryRun: false,
        sectionId: sectionId || null,
        rows,
      },
      csrfToken,
    );

    setSubmitting(false);

    if (!result.ok) {
      setProblem(result.problem);
      setFeedback({ tone: "error", ...result.problem, status: result.status });
      return;
    }

    const summary = result.data;
    const detail =
      summary.enrolledCount > 0
        ? `Se importaron ${summary.importedCount} estudiantes y se matricularon ${summary.enrolledCount} en la sección seleccionada.`
        : `Se importaron ${summary.importedCount} estudiantes al directorio del colegio.`;

    setFeedback({
      tone: "success",
      title: "Importación CSV completada",
      detail,
    });
    setOpen(false);
    resetState();
    onImported();
  }, [csrfToken, onImported, preview, resetState, rows, sectionId, submitting, validating]);

  return {
    open,
    openPanel,
    closePanel,
    fileName,
    rows,
    parseError,
    sectionId,
    availableSections,
    preview,
    validating,
    submitting,
    busy: validating || submitting,
    problem,
    downloadTemplate,
    handleFileChange,
    handleSectionChange,
    handleImport,
  };
}

export type StudentCsvImportState = ReturnType<typeof useStudentCsvImport>;

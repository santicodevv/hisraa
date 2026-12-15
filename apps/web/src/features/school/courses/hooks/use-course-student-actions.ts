"use client";
import { useId, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useSchoolFeedback } from "../../hooks/use-school-feedback";
import { usePanelExitRegistration } from "../../hooks/use-school-panel-motion";
import {
  changeEnrollmentStatus,
  transferStudentSection,
} from "@/features/school/students/api/students-api";
import {
  changeEnrollmentStatusSchema,
  transferStudentSectionSchema,
  type ChangeEnrollmentStatusFormValues,
} from "@/features/school/students/schemas/students-schemas";
import type { ProblemDetails } from "@/lib/api/types";
import type { CourseDetailDto, CourseStudentDto } from "../schemas/course-schemas";

/** Traslado de sección y cambio de estado/retiro de un estudiante del curso. */
export function useCourseStudentActions(
  detail: CourseDetailDto | null,
  csrfToken: string,
  refresh: () => void,
) {
  const id = useId();
  const transferExit = usePanelExitRegistration();
  const statusExit = usePanelExitRegistration();
  const [transferTarget, setTransferTarget] = useState<CourseStudentDto | null>(null);
  const [targetSectionId, setTargetSectionId] = useState("");
  const [targetError, setTargetError] = useState<string | undefined>();
  const [statusTarget, setStatusTarget] = useState<CourseStudentDto | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<ProblemDetails | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  useSchoolFeedback(
    problem ? { tone: "error", ...problem } : success ? { tone: "success", title: success } : null,
  );
  const statusForm = useForm<ChangeEnrollmentStatusFormValues>({
    resolver: zodResolver(changeEnrollmentStatusSchema),
    defaultValues: { targetStatus: "Active", reason: "" },
  });
  const statusValue = useWatch({ control: statusForm.control, name: "targetStatus" });
  const canManage = !!detail?.canManageStudents && detail.course.isClosed === false;

  function clearFeedback() {
    setProblem(null);
    setSuccess(null);
  }
  function openTransfer(student: CourseStudentDto) {
    if (!canManage || busy) return;
    clearFeedback();
    setTargetSectionId("");
    setTargetError(undefined);
    setTransferTarget(student);
  }
  function closeTransfer() {
    if (!busy) setTransferTarget(null);
  }
  async function submitTransfer() {
    if (!transferTarget || !canManage) return;
    const parsed = transferStudentSectionSchema.safeParse({ targetSectionId });
    if (!parsed.success) {
      setTargetError(parsed.error.issues[0]?.message);
      return;
    }
    clearFeedback();
    setBusy(true);
    const result = await transferStudentSection(
      transferTarget.enrollmentId,
      { targetSectionId: parsed.data.targetSectionId },
      csrfToken,
    );
    setBusy(false);
    if (!result.ok) {
      setProblem({ ...result.problem, status: result.status });
      return;
    }
    if (!(await transferExit.waitForExit())) return;
    setTransferTarget(null);
    setSuccess("Estudiante trasladado");
    refresh();
  }

  function openStatus(student: CourseStudentDto, preset?: "Withdrawn") {
    if (!canManage || busy) return;
    clearFeedback();
    statusForm.reset({ targetStatus: preset ?? student.status, reason: "" });
    setStatusTarget(student);
  }
  function closeStatus() {
    if (!busy) setStatusTarget(null);
  }
  const submitStatus = statusForm.handleSubmit(async (values) => {
    if (!statusTarget || !canManage) return;
    clearFeedback();
    setBusy(true);
    const result = await changeEnrollmentStatus(
      statusTarget.enrollmentId,
      { targetStatus: values.targetStatus, reason: values.reason?.trim() || null },
      csrfToken,
    );
    setBusy(false);
    if (!result.ok) {
      setProblem({ ...result.problem, status: result.status });
      return;
    }
    if (!(await statusExit.waitForExit())) return;
    setStatusTarget(null);
    setSuccess("Estado de matrícula actualizado");
    refresh();
  });

  return {
    id,
    canManage,
    busy,
    transferTarget,
    targetSectionId,
    targetError,
    setTargetSectionId: (value: string) => {
      setTargetSectionId(value);
      setTargetError(undefined);
    },
    openTransfer,
    closeTransfer,
    submitTransfer,
    registerTransferExit: transferExit.register,
    statusTarget,
    statusForm,
    statusValue,
    openStatus,
    closeStatus,
    submitStatus,
    registerStatusExit: statusExit.register,
  };
}
export type CourseStudentActionsState = ReturnType<typeof useCourseStudentActions>;

import type { FinalReviewWorkspaceDto } from "./final-review-types";
import { normalizeSearch } from "../../courses/schemas/course-schemas";

export interface FinalApprovalRow {
  enrollmentId: string;
  studentFullName: string;
  studentCode: string;
  failed: { subjectName: string; finalScore: number }[];
}

/** Lo que el tutor revisa antes de aprobar: cada estudiante y las materias que reprobó, primero quienes reprobaron. */
export function finalApprovalRows(
  workspace: Pick<FinalReviewWorkspaceDto, "students" | "subjects">,
  query = "",
): FinalApprovalRow[] {
  const names = new Map(workspace.subjects.map((item) => [item.subjectId, item.subjectName]));
  const search = normalizeSearch(query);
  return workspace.students
    .filter((student) =>
      normalizeSearch(`${student.studentFullName} ${student.studentCode}`).includes(search),
    )
    .map((student) => ({
      enrollmentId: student.enrollmentId,
      studentFullName: student.studentFullName,
      studentCode: student.studentCode,
      failed: student.subjects
        .filter((item) => !item.isPassing)
        .map((item) => ({
          subjectName: names.get(item.subjectId) ?? "Materia",
          finalScore: item.finalScore,
        })),
    }))
    .sort((a, b) => Number(b.failed.length > 0) - Number(a.failed.length > 0));
}

/** Ya hubo una final publicada: aprobar de nuevo es una rectificación y exige explicar el motivo. */
export const isRectification = (workspace: Pick<FinalReviewWorkspaceDto, "snapshots">) =>
  workspace.snapshots.length > 0;

export const canCompleteFinal = (workspace: FinalReviewWorkspaceDto | null) =>
  Boolean(
    workspace?.canReview &&
    workspace.sourceFingerprint &&
    (workspace.canApprove || workspace.canPublish),
  );

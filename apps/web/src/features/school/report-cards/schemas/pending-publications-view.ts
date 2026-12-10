import type { PendingFinalPublicationDto } from "./final-review-types";

export function groupPendingPublications(publications: PendingFinalPublicationDto[]) {
  const subjects = new Map<
    string,
    {
      teacherAssignmentId: string;
      subjectCode: string;
      subjectName: string;
      periods: PendingFinalPublicationDto[];
    }
  >();
  for (const publication of publications) {
    const group = subjects.get(publication.teacherAssignmentId);
    if (group) group.periods.push(publication);
    else
      subjects.set(publication.teacherAssignmentId, {
        teacherAssignmentId: publication.teacherAssignmentId,
        subjectCode: publication.subjectCode,
        subjectName: publication.subjectName,
        periods: [publication],
      });
  }
  return [...subjects.values()];
}

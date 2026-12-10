import { Badge } from "@/components/ui/badge";
import type { PendingFinalPublicationDto } from "../schemas/final-review-types";
import { groupPendingPublications } from "../schemas/pending-publications-view";

export function PendingFinalPublications({
  publications,
  expanded = false,
}: {
  publications: PendingFinalPublicationDto[];
  expanded?: boolean;
}) {
  if (!publications.length) return null;
  return (
    <details open={expanded} className="text-school-small min-w-0">
      <summary className="text-school-ink cursor-pointer rounded-sm py-2 font-medium focus-visible:outline-2 focus-visible:outline-offset-4">
        Materias y períodos pendientes ({publications.length})
      </summary>
      <p className="text-school-secondary mt-2">
        Cada docente debe publicar los períodos indicados para continuar la revisión final.
      </p>
      <ul aria-label="Publicaciones pendientes por materia" className="mt-4 space-y-4">
        {groupPendingPublications(publications).map((subject) => (
          <li key={subject.teacherAssignmentId}>
            <p className="text-school-ink font-medium break-words">
              {subject.subjectName}{" "}
              <span className="text-school-secondary">({subject.subjectCode})</span>
            </p>
            <ul className="mt-2 space-y-2">
              {subject.periods.map((period) => (
                <li key={period.periodCode} className="flex items-start gap-2">
                  <Badge variant="secondary">{period.periodCode}</Badge>
                  <span className="text-school-secondary min-w-0 break-words">{period.reason}</span>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </details>
  );
}

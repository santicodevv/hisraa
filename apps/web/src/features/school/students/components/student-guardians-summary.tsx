import { Badge } from "@/components/ui/badge";
import type { StudentGuardianSummaryDto } from "@/lib/api/types";
import { summarizeStudentGuardians } from "../schemas/student-directory";

export function StudentGuardiansSummary({
  guardians,
  emptyLabel = "—",
}: {
  guardians: readonly StudentGuardianSummaryDto[];
  emptyLabel?: string;
}) {
  const summary = summarizeStudentGuardians(guardians);
  if (summary.displayName === null) return <>{emptyLabel}</>;
  return (
    <span className="flex min-w-0 items-center gap-2">
      <span className="min-w-0 truncate" title={summary.displayName}>
        {summary.displayName}
      </span>
      {summary.additionalCount > 0 && (
        <Badge variant="secondary" className="shrink-0" title={summary.additionalNames.join(", ")}>
          <span aria-hidden="true">+{summary.additionalCount}</span>
          <span className="sr-only">
            {summary.additionalCount === 1
              ? "1 responsable adicional"
              : `${summary.additionalCount} responsables adicionales`}
          </span>
        </Badge>
      )}
    </span>
  );
}

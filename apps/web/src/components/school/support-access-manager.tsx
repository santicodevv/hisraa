"use client";

import { ProblemAlert } from "@/components/api/problem-alert";
import { SupportGrantsTable } from "@/features/school/components/support-grants-table";
import { useSupportAccessGrants } from "@/features/school/hooks/use-support-access-grants";
import type { ProblemDetails, SupportAccessGrantDto } from "@/lib/api/types";

interface SupportAccessManagerProps {
  initialGrants: SupportAccessGrantDto[];
  initialProblem: ProblemDetails | null;
  csrfToken: string;
  canManageSupportAccess: boolean;
}

export function SupportAccessManager({
  initialGrants,
  initialProblem,
  csrfToken,
  canManageSupportAccess,
}: SupportAccessManagerProps) {
  const { grants, problem, busyGrantId, refreshing, refreshGrants, handleGrantAction } =
    useSupportAccessGrants({
      initialGrants,
      initialProblem,
      csrfToken,
    });

  return (
    <div className="space-y-6">
      {problem && <ProblemAlert problem={problem} />}

      <SupportGrantsTable
        grants={grants}
        refreshing={refreshing}
        busyGrantId={busyGrantId}
        canManageSupportAccess={canManageSupportAccess}
        onRefresh={refreshGrants}
        onGrantAction={handleGrantAction}
      />
    </div>
  );
}

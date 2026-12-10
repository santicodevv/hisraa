import { AlertTriangle, Ban, Lock, ShieldAlert } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { getProblemPresentation, isMfaRequiredProblem } from "@/lib/api/problem-presentation";
import type { ProblemDetails } from "@/lib/api/types";

export { isMfaRequiredProblem } from "@/lib/api/problem-presentation";

export function ProblemAlert({ problem }: { problem: ProblemDetails }) {
  const presentation = getProblemPresentation(problem);
  const Icon = isMfaRequiredProblem(problem)
    ? ShieldAlert
    : problem.status === 423
      ? Lock
      : problem.status === 403
        ? Ban
        : AlertTriangle;
  return (
    <Alert variant={presentation.variant}>
      <Icon className="size-4" />
      <AlertTitle>{presentation.title}</AlertTitle>
      <AlertDescription className="space-y-2">
        <p>{presentation.description}</p>
        {presentation.fieldErrors.length > 0 && (
          <ul className="list-disc space-y-1 pl-5">
            {presentation.fieldErrors
              .filter((message) => message !== presentation.description)
              .map((message) => (
                <li key={message}>{message}</li>
              ))}
          </ul>
        )}
      </AlertDescription>
    </Alert>
  );
}

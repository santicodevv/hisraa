import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import type { ProblemDetails } from "@/lib/api/types";
import { getProblemPresentation } from "@/lib/api/problem-presentation";
import styles from "@/features/auth/components/school-login.module.css";

export function SchoolLoginProblem({
  problem,
  title = "No pudimos iniciar sesión",
}: {
  problem: ProblemDetails;
  title?: string;
}) {
  return (
    <Alert variant="destructive" className={styles.problem}>
      <AlertTitle className={styles.problemTitle}>{title}</AlertTitle>
      <AlertDescription className={styles.problemDescription}>
        {problem.status === 401
          ? "El correo o la contraseña no son correctos. Revisa tus datos e inténtalo de nuevo."
          : getProblemPresentation(problem).message}
      </AlertDescription>
    </Alert>
  );
}

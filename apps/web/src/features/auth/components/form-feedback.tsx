"use client";

import { useRetainedFieldError } from "@/features/auth/hooks/use-retained-field-error";
import styles from "./auth-form.module.css";

export interface FormFeedbackProps {
  message?: string;
  tone?: "error" | "success";
}

/** Aviso del formulario. Conserva el último texto mientras termina la animación de salida. */
export function FormFeedback({ message, tone = "error" }: FormFeedbackProps) {
  const feedback = useRetainedFieldError(message);

  return (
    <div
      className={styles.feedback}
      data-visible={feedback.visible}
      aria-hidden={!feedback.visible}
      role="alert"
    >
      <div className={styles.feedbackClip}>
        {feedback.message ? (
          <p className={styles.feedbackMessage} data-tone={tone}>
            {feedback.message}
          </p>
        ) : null}
      </div>
    </div>
  );
}

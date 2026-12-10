"use client";

import { useId } from "react";
import { cn } from "@/lib/utils";
import { useMfaEnrollmentPrompt } from "../hooks/use-mfa-enrollment-prompt";
import { MfaSetupFlow } from "./mfa-setup-flow";
import styles from "./mfa-enrollment-prompt.module.css";

export function MfaEnrollmentPrompt() {
  const {
    dialogRef,
    open,
    step,
    busy,
    problem,
    setupData,
    enableCode,
    setEnableCode,
    recoveryCodes,
    handleEnable,
    handleDismiss,
    handleDialogCancel,
    handleDone,
  } = useMfaEnrollmentPrompt();
  const titleId = useId();

  if (!open) {
    return null;
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={handleDialogCancel}
      onClick={(event) => {
        if (event.target === event.currentTarget && step === "setup") {
          handleDismiss();
        }
      }}
      className={cn(
        styles.dialog,
        "fixed m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[480px] overflow-y-auto rounded-2xl border border-neutral-200 bg-white p-0 text-neutral-950",
      )}
    >
      <MfaSetupFlow
        titleId={titleId}
        setupData={setupData}
        recoveryCodes={recoveryCodes}
        code={enableCode}
        onCodeChange={setEnableCode}
        busy={busy}
        problem={problem}
        onSubmit={handleEnable}
        onCancel={handleDismiss}
        onDoneRecovery={handleDone}
        cancelLabel="Omitir por ahora"
        confirmLabel="Confirmar"
        doneLabel="Listo, ya los guardé"
        bleedFooter
      />
    </dialog>
  );
}

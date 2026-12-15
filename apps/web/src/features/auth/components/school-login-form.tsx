"use client";

import { SchoolLoginView } from "@/features/auth/components/school-login-view";
import { useLoginForm } from "@/features/auth/hooks/use-login-form";
import { useInlinePasswordRecovery } from "@/features/auth/hooks/use-inline-password-recovery";
import { LoginRecoveryPanel } from "./login-recovery-panel";
import { LoginMfaPanel } from "./login-mfa-panel";

export function SchoolLoginForm({ returnTo = "/" }: { returnTo?: string }) {
  const {
    form,
    problem,
    authenticated,
    onSubmit,
    passwordVisible,
    togglePassword,
    clearProblem,
    mfaChallenge,
    mfaCode,
    setMfaCode,
    mfaSubmitting,
    onSubmitMfa,
    cancelMfa,
  } = useLoginForm({
    returnTo,
    toastError: false,
  });
  const recovery = useInlinePasswordRecovery(form, clearProblem);
  return (
    <SchoolLoginView
      register={form.register}
      errors={form.formState.errors}
      busy={form.formState.isSubmitting || recovery.changing || mfaSubmitting}
      submitting={form.formState.isSubmitting}
      authenticated={authenticated}
      passwordVisible={passwordVisible}
      onTogglePassword={togglePassword}
      problem={problem}
      onSubmit={form.handleSubmit(onSubmit)}
      onRecover={recovery.openRecovery}
      frameRef={recovery.frameRef}
      contentRef={recovery.contentRef}
      recoveryPanel={
        mfaChallenge ? (
          <LoginMfaPanel
            variant="school"
            code={mfaCode}
            onCodeChange={setMfaCode}
            busy={mfaSubmitting}
            problem={problem}
            onSubmit={onSubmitMfa}
            onBack={cancelMfa}
          />
        ) : recovery.stage !== "login" ? (
          <LoginRecoveryPanel
            variant="school"
            sent={recovery.stage === "sent"}
            busy={recovery.busy}
            register={recovery.form.register}
            errors={recovery.form.formState.errors}
            problem={recovery.problem}
            onSubmit={recovery.submit}
            onBack={recovery.returnToLogin}
          />
        ) : undefined
      }
    />
  );
}

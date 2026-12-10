"use client";

import { useState } from "react";
import { useForm, type UseFormReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { submitPassword } from "@/features/auth/api/password-api";
import { forgotPasswordSchema } from "@/features/auth/schemas/password-schemas";
import type { LoginFormValues } from "@/features/auth/schemas/auth-schemas";
import type { ProblemDetails } from "@/lib/api/types";
import { useLoginPanelMotion } from "./use-login-panel-motion";

export function useInlinePasswordRecovery(
  loginForm: UseFormReturn<LoginFormValues>,
  clearLoginProblem: () => void,
) {
  const { stage, changing, frameRef, contentRef, changeStage } = useLoginPanelMotion();
  const [problem, setProblem] = useState<ProblemDetails | null>(null);
  const form = useForm<{ email: string }>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
  });
  const busy = form.formState.isSubmitting || changing;

  function openRecovery() {
    if (loginForm.formState.isSubmitting || changing) return;
    form.reset({ email: loginForm.getValues("email") });
    setProblem(null);
    clearLoginProblem();
    loginForm.resetField("password");
    loginForm.clearErrors();
    void changeStage("forgot");
  }

  function returnToLogin() {
    if (busy) return;
    loginForm.setValue("email", form.getValues("email"));
    setProblem(null);
    void changeStage("login");
  }

  const submit = form.handleSubmit(async (values) => {
    setProblem(null);
    const error = await submitPassword("forgot", values);
    if (error) {
      setProblem(error);
      return;
    }
    await changeStage("sent");
  });

  return {
    stage,
    changing,
    frameRef,
    contentRef,
    form,
    problem,
    busy,
    submit,
    openRecovery,
    returnToLogin,
  };
}

"use client";
import toast from "react-hot-toast";
import { getProblemPresentation } from "@/lib/api/problem-presentation";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import {
  submitLogin,
  submitMfaLoginVerification,
  type LoginMfaChallengeResponse,
} from "@/features/auth/api/auth-api";
import { loginSchema, type LoginFormValues } from "@/features/auth/schemas/auth-schemas";
import type { ProblemDetails } from "@/lib/api/types";

interface UseLoginFormParams {
  returnTo: string;
  toastError?: boolean;
}

export function useLoginForm({ returnTo, toastError = true }: UseLoginFormParams) {
  const [problem, setProblem] = useState<ProblemDetails | null>(null);
  const [authenticated, setAuthenticated] = useState(false);
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [mfaChallenge, setMfaChallenge] = useState<LoginMfaChallengeResponse | null>(null);
  const [mfaCode, setMfaCode] = useState("");
  const [mfaSubmitting, setMfaSubmitting] = useState(false);

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  async function onSubmit(values: LoginFormValues) {
    setProblem(null);
    const result = await submitLogin({
      email: values.email,
      password: values.password,
      returnTo,
    });

    if (result.ok) {
      if ("mfaChallenge" in result) {
        setMfaChallenge(result.mfaChallenge);
        setMfaCode("");
        return;
      }
      setAuthenticated(true);
      window.location.assign(result.data.returnTo || "/");
      return;
    }

    setProblem(result.problem);
    if (toastError) toast.error(getProblemPresentation(result.problem).message);
  }

  async function onSubmitMfa(event: { preventDefault: () => void }) {
    event.preventDefault();
    if (!mfaChallenge) return;
    const trimmed = mfaCode.trim();
    if (!trimmed) {
      setProblem({
        title: "Código requerido",
        status: 400,
        detail: "Ingresa el código de 6 dígitos o un código de recuperación.",
      });
      return;
    }

    setProblem(null);
    setMfaSubmitting(true);
    try {
      const result = await submitMfaLoginVerification({
        challengeToken: mfaChallenge.challengeToken,
        code: trimmed,
        returnTo: mfaChallenge.returnTo || returnTo,
      });

      if (result.ok) {
        window.location.assign(result.data.returnTo || "/");
        return;
      }

      setProblem(result.problem);
      if (toastError) toast.error(getProblemPresentation(result.problem).message);
    } finally {
      setMfaSubmitting(false);
    }
  }

  function cancelMfa() {
    setMfaChallenge(null);
    setMfaCode("");
    setProblem(null);
  }

  return {
    form,
    problem,
    authenticated,
    onSubmit,
    passwordVisible,
    togglePassword: () => setPasswordVisible((visible) => !visible),
    clearProblem: () => setProblem(null),
    mfaChallenge,
    mfaCode,
    setMfaCode,
    mfaSubmitting,
    onSubmitMfa,
    cancelMfa,
  };
}

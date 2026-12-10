"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import toast from "react-hot-toast";
import type { ProblemDetails } from "@/lib/api/types";
import { beginMfaSetup, enableMfa, fetchMfaStatus } from "../api/mfa-api";
import type { MfaSetupData } from "../schemas/mfa-schemas";
import {
  getMfaPromptDismissKey,
  isMfaPromptSuppressedPath,
  MFA_OTP_LENGTH,
} from "../utils/mfa-utils";

type PromptStep = "setup" | "recovery";

interface PublicSessionResponse {
  authenticated?: boolean;
  user?: { sub?: string } | null;
  csrfToken?: string | null;
}

function readDismissedSessionToken(key: string): string | null {
  try {
    return window.localStorage.getItem(key) ?? window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeDismissedSessionToken(key: string, sessionToken: string): void {
  try {
    window.localStorage.setItem(key, sessionToken);
    window.sessionStorage.removeItem(key);
  } catch {
    // Ignorar si storage no está disponible.
  }
}

export function useMfaEnrollmentPrompt() {
  const pathname = usePathname();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<PromptStep>("setup");
  const [userId, setUserId] = useState<string | null>(null);
  const [csrfToken, setCsrfToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<ProblemDetails | null>(null);
  const [setupData, setSetupData] = useState<MfaSetupData | null>(null);
  const [enableCode, setEnableCode] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);

  const suppressed = isMfaPromptSuppressedPath(pathname);

  useEffect(() => {
    if (suppressed) {
      return;
    }

    let active = true;

    async function checkEligibility() {
      try {
        const sessionResponse = await fetch("/api/auth/session", {
          credentials: "same-origin",
          cache: "no-store",
        });
        if (!active || !sessionResponse.ok) return;

        const session = (await sessionResponse.json()) as PublicSessionResponse;
        const sub = session.user?.sub;
        const token = session.csrfToken;
        if (!session.authenticated || !sub || !token) return;

        // Cada inicio de sesión genera un csrfToken nuevo: si el valor guardado coincide,
        // el usuario ya omitió el aviso en ESTA sesión; al volver a iniciar sesión saldrá de nuevo.
        if (readDismissedSessionToken(getMfaPromptDismissKey(sub)) === token) return;

        const statusResult = await fetchMfaStatus();
        if (!active || !statusResult.ok || statusResult.data.isEnabled) return;

        const setupResult = await beginMfaSetup(token);
        if (!active || !setupResult.ok) return;

        setUserId(sub);
        setCsrfToken(token);
        setSetupData(setupResult.data);
        setEnableCode("");
        setStep("setup");
        setOpen(true);
      } catch {
        // Silencioso: el aviso es opcional y nunca debe interrumpir la carga del portal.
      }
    }

    void checkEligibility();

    return () => {
      active = false;
    };
  }, [suppressed]);

  const isOpen = open && !suppressed;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      if (!dialog.open && typeof dialog.showModal === "function") {
        dialog.showModal();
      }
      return;
    }

    if (dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  const handleDismiss = useCallback(() => {
    if (busy) return;
    if (userId && csrfToken && step !== "recovery") {
      writeDismissedSessionToken(getMfaPromptDismissKey(userId), csrfToken);
    }
    setOpen(false);
    setProblem(null);
    setSetupData(null);
    setEnableCode("");
  }, [busy, csrfToken, step, userId]);

  const handleDialogCancel = useCallback(
    (event: { preventDefault: () => void }) => {
      event.preventDefault();
      if (busy || step === "recovery") {
        return;
      }
      handleDismiss();
    },
    [busy, handleDismiss, step],
  );

  const handleEnable = useCallback(
    async (event: { preventDefault: () => void }) => {
      event.preventDefault();
      if (!csrfToken || busy) return;

      if (enableCode.trim().length < MFA_OTP_LENGTH) {
        setProblem({
          title: "Código incompleto",
          status: 400,
          detail: "Ingresa los 6 dígitos generados por tu aplicación autenticadora.",
        });
        return;
      }

      setProblem(null);
      setBusy(true);
      try {
        const result = await enableMfa(csrfToken, enableCode.trim());
        if (result.ok) {
          setSetupData(null);
          setEnableCode("");
          setRecoveryCodes(result.data.recoveryCodes);
          setStep("recovery");
          toast.success("Autenticación en dos pasos activada.");
        } else {
          setProblem(result.problem);
        }
      } finally {
        setBusy(false);
      }
    },
    [busy, csrfToken, enableCode],
  );

  const handleDone = useCallback(() => {
    setOpen(false);
    setRecoveryCodes(null);
    setSetupData(null);
    setEnableCode("");
    setProblem(null);
  }, []);

  return {
    dialogRef,
    open: isOpen,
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
  };
}

"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import type { ProblemDetails } from "@/lib/api/types";
import {
  beginMfaSetup,
  disableMfa,
  enableMfa,
  fetchMfaStatus,
  regenerateMfaRecoveryCodes,
} from "../api/mfa-api";
import type { MfaSetupData, MfaStatus } from "../schemas/mfa-schemas";

export function useMfaSettings(initialCsrfToken: string) {
  const router = useRouter();
  const [csrfToken, setCsrfToken] = useState(initialCsrfToken);
  const [status, setStatus] = useState<MfaStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<ProblemDetails | null>(null);
  const [setupData, setSetupData] = useState<MfaSetupData | null>(null);
  const [enableCode, setEnableCode] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [activeAction, setActiveAction] = useState<"none" | "regenerate" | "disable">("none");
  const [currentPassword, setCurrentPassword] = useState("");
  const [actionCode, setActionCode] = useState("");

  const refreshStatus = useCallback(async () => {
    setLoading(true);
    setProblem(null);
    const result = await fetchMfaStatus();
    if (result.ok) {
      setStatus(result.data);
    } else {
      setProblem(result.problem);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    void fetchMfaStatus().then((result) => {
      if (!active) return;
      if (result.ok) {
        setStatus(result.data);
        setProblem(null);
      } else {
        setProblem(result.problem);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  async function refreshCsrfToken(): Promise<void> {
    try {
      const response = await fetch("/api/auth/session", { credentials: "same-origin" });
      if (response.ok) {
        const data = (await response.json()) as { csrfToken?: string };
        if (data.csrfToken) setCsrfToken(data.csrfToken);
      }
    } catch {
      // Conservar token actual.
    }
  }

  async function handleStartSetup() {
    setProblem(null);
    setBusy(true);
    try {
      const result = await beginMfaSetup(csrfToken);
      if (result.ok) {
        setSetupData(result.data);
        setEnableCode("");
      } else {
        setProblem(result.problem);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleEnable(event: { preventDefault: () => void }) {
    event.preventDefault();
    if (!enableCode.trim()) {
      setProblem({
        title: "Código requerido",
        status: 400,
        detail: "Ingresa el código de 6 dígitos de tu aplicación autenticadora.",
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
        toast.success("Autenticación en dos pasos activada.");
        await refreshCsrfToken();
        await refreshStatus();
      } else {
        setProblem(result.problem);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleSensitiveSubmit(event: { preventDefault: () => void }) {
    event.preventDefault();
    if (!currentPassword || !actionCode.trim()) {
      setProblem({
        title: "Datos incompletos",
        status: 400,
        detail: "Ingresa tu contraseña actual y un código de verificación.",
      });
      return;
    }

    setProblem(null);
    setBusy(true);
    try {
      if (activeAction === "regenerate") {
        const result = await regenerateMfaRecoveryCodes(
          csrfToken,
          currentPassword,
          actionCode.trim(),
        );
        if (result.ok) {
          setRecoveryCodes(result.data.recoveryCodes);
          setActiveAction("none");
          setCurrentPassword("");
          setActionCode("");
          toast.success("Códigos de recuperación regenerados.");
          await refreshStatus();
        } else {
          setProblem(result.problem);
        }
      } else if (activeAction === "disable") {
        const result = await disableMfa(csrfToken, currentPassword, actionCode.trim());
        if (result.ok) {
          toast.success("Autenticación en dos pasos desactivada. Inicia sesión nuevamente.");
          router.replace("/login");
          return;
        }
        setProblem(result.problem);
      }
    } finally {
      setBusy(false);
    }
  }

  async function copyText(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label} copiado al portapapeles.`);
    } catch {
      toast.error("No se pudo copiar automáticamente.");
    }
  }

  return {
    status,
    loading,
    busy,
    problem,
    setupData,
    enableCode,
    setEnableCode,
    recoveryCodes,
    dismissRecoveryCodes: () => setRecoveryCodes(null),
    activeAction,
    openAction: (action: "none" | "regenerate" | "disable") => {
      setProblem(null);
      setCurrentPassword("");
      setActionCode("");
      setActiveAction(action);
    },
    currentPassword,
    setCurrentPassword,
    actionCode,
    setActionCode,
    handleStartSetup,
    cancelSetup: () => {
      setSetupData(null);
      setEnableCode("");
      setProblem(null);
    },
    handleEnable,
    handleSensitiveSubmit,
    copyText,
  };
}

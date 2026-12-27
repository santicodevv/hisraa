"use client";

import { useEffect, useRef } from "react";
import { useUnsavedChanges } from "@/features/platform/hooks/use-unsaved-changes";
import { guardHistory } from "../lib/history-guard";

/**
 * Pide confirmación antes de perder cambios: al cerrar la página, al abrir otro enlace del
 * portal (pestañas o menú) y con Atrás o Adelante, que no disparan `beforeunload`.
 */
export function useLeaveGuard(dirty: boolean) {
  const canLeave = useUnsavedChanges(dirty);
  const canLeaveRef = useRef(canLeave);
  const historyRef = useRef<ReturnType<typeof guardHistory> | null>(null);

  useEffect(() => {
    canLeaveRef.current = canLeave;
  }, [canLeave]);

  useEffect(() => {
    const guard = guardHistory(window, () => canLeaveRef.current());
    historyRef.current = guard;
    return guard.release;
  }, []);

  useEffect(() => {
    if (!dirty) return;
    historyRef.current?.arm();
    function handleClick(event: MouseEvent) {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
        return;
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!link || link.getAttribute("target") === "_blank") return;
      if (link.getAttribute("href")?.startsWith("#")) return;
      if (canLeave()) return;
      event.preventDefault();
      event.stopPropagation();
    }
    document.addEventListener("click", handleClick, true);
    return () => document.removeEventListener("click", handleClick, true);
  }, [dirty, canLeave]);
}

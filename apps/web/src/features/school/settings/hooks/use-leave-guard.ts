"use client";

import { useEffect } from "react";
import { useUnsavedChanges } from "@/features/platform/hooks/use-unsaved-changes";

/**
 * Pide confirmación antes de perder cambios: al cerrar la página y al abrir otro enlace
 * del portal (pestañas o menú), que no disparan `beforeunload`.
 */
export function useLeaveGuard(dirty: boolean) {
  const canLeave = useUnsavedChanges(dirty);
  useEffect(() => {
    if (!dirty) return;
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

"use client";
import { useCallback, useEffect } from "react";
export function useUnsavedChanges(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);
  return useCallback(
    () => !dirty || window.confirm("Hay cambios sin guardar. ¿Desea salir y descartarlos?"),
    [dirty],
  );
}

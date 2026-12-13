"use client";
import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "hisraa:school-sidebar-compact";

/**
 * Modo compacto del sidebar escolar (solo íconos). Se recuerda por navegador y se refleja en
 * `<html data-school-sidebar="mini">` para que el contenido principal ajuste su margen con CSS.
 */
export function useSidebarCompact() {
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    try {
      // Se lee al montar para no romper la hidratación del servidor.
      // eslint-disable-next-line react-hooks/set-state-in-effect -- preferencia guardada en el navegador
      setCompact(window.localStorage.getItem(STORAGE_KEY) === "1");
    } catch {
      /* almacenamiento no disponible: se usa el modo expandido */
    }
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (compact) root.dataset.schoolSidebar = "mini";
    else delete root.dataset.schoolSidebar;
    return () => {
      delete root.dataset.schoolSidebar;
    };
  }, [compact]);

  const update = useCallback((next: boolean) => {
    setCompact(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
    } catch {
      /* sin persistencia */
    }
  }, []);

  return { compact, setCompact: update };
}

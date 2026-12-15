"use client";

import { useCallback, type PointerEvent } from "react";

/** Publica la posición del cursor como `--mouse-x` / `--mouse-y` sin volver a renderizar. */
export function useCursorGlow<T extends HTMLElement>() {
  return useCallback((event: PointerEvent<T>) => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const panel = event.currentTarget;
    const rect = panel.getBoundingClientRect();
    panel.style.setProperty("--mouse-x", `${event.clientX - rect.left}px`);
    panel.style.setProperty("--mouse-y", `${event.clientY - rect.top}px`);
  }, []);
}

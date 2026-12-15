"use client";
import { useEffect } from "react";

const RELOAD_FLAG = "hisraa:stale-shell-reload";

/**
 * Al navegar en el cliente, Next conserva el layout (menú lateral) renderizado con la sesión
 * anterior. Si la sesión expiró, la página muestra el login dentro del portal: se recarga una vez
 * para que el layout también se renderice sin sesión y aparezca el login a pantalla completa.
 */
export function StaleShellReload() {
  useEffect(() => {
    if (!document.querySelector("[data-app-shell]")) {
      sessionStorage.removeItem(RELOAD_FLAG);
      return;
    }
    if (sessionStorage.getItem(RELOAD_FLAG)) return;
    sessionStorage.setItem(RELOAD_FLAG, "1");
    window.location.reload();
  }, []);
  return null;
}

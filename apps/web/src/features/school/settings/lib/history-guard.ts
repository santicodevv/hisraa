type HistoryWindow = Pick<
  Window,
  "history" | "location" | "addEventListener" | "removeEventListener"
>;

/**
 * Atrás y Adelante no se pueden cancelar, y Next.js los atiende antes que nosotros. Por eso, al
 * empezar a editar se añade una entrada de la misma pantalla: Atrás cae ahí sin perder nada y
 * entonces se pregunta. Esa entrada también descarta las de Adelante, que ya no tienen destino.
 */
export function guardHistory(win: HistoryWindow, canLeave: () => boolean) {
  const { href, pathname, search } = win.location;
  let armed = false;
  let leaving = false;

  function arm() {
    if (armed) return;
    armed = true;
    // Se conserva el estado de Next.js para que reconozca la entrada como la misma pantalla.
    win.history.pushState(win.history.state, "", href);
  }

  function handlePopState() {
    if (win.location.pathname !== pathname || win.location.search !== search) return;
    if (!armed && !leaving) return;
    if (armed && !canLeave()) {
      armed = false;
      arm();
      return;
    }
    // Se acepta salir, o ya no hay cambios: se saltan las entradas repetidas.
    armed = false;
    leaving = true;
    win.history.back();
  }

  win.addEventListener("popstate", handlePopState);
  return { arm, release: () => win.removeEventListener("popstate", handlePopState) };
}

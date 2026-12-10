import { containsNotificationContext, selectNotificationDialog } from "./notification-host";

function mountToastPortal() {
  const root = document.createElement("div");
  root.dataset.notificationRoot = "true";
  let openingOrder: HTMLDialogElement[] = [];
  const syncHost = () => {
    const dialogs = [...document.querySelectorAll<HTMLDialogElement>("dialog[open]")];
    openingOrder = openingOrder.filter((dialog) => dialogs.includes(dialog));
    const host =
      selectNotificationDialog(dialogs, openingOrder, document.activeElement) ?? document.body;
    // El contenedor permanece estable: conserva avisos y temporizadores al cambiar de diálogo.
    if (root.parentElement !== host) host.appendChild(root);
    const theme =
      host.closest(".school-theme") ?? document.querySelector(".school-theme") ?? document.body;
    root.style.fontFamily = window.getComputedStyle(theme).fontFamily;
  };
  const remember = (dialog: HTMLDialogElement) => {
    openingOrder = openingOrder.filter((item) => item !== dialog);
    if (dialog.open && dialog.isConnected) openingOrder.push(dialog);
  };
  const observer = new MutationObserver((records) => {
    let relevant = false;
    for (const record of records) {
      if (root.contains(record.target)) continue;
      if (record.type === "attributes" && (record.target as Element).tagName === "DIALOG") {
        remember(record.target as HTMLDialogElement);
        relevant = true;
      } else if (
        record.type === "childList" &&
        [...record.addedNodes, ...record.removedNodes].some(containsNotificationContext)
      ) {
        relevant = true;
      }
    }
    if (relevant) syncHost();
  });
  const onFocus = () => {
    const dialog = document.activeElement?.closest<HTMLDialogElement>("dialog[open]");
    if (dialog) remember(dialog);
    syncHost();
  };
  syncHost();
  observer.observe(document.body, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["open"],
  });
  document.addEventListener("focusin", onFocus);
  document.addEventListener("close", syncHost, true);
  return {
    root,
    dispose: () => {
      observer.disconnect();
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("close", syncHost, true);
      root.remove();
    },
  };
}

export function createToastPortalStore() {
  let mounted: ReturnType<typeof mountToastPortal> | null = null;
  const listeners = new Set<() => void>();
  return {
    getSnapshot: () => mounted?.root ?? null,
    getServerSnapshot: () => null,
    subscribe(listener: () => void) {
      listeners.add(listener);
      if (!mounted) {
        mounted = mountToastPortal();
        for (const notify of listeners) notify();
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) {
          mounted?.dispose();
          mounted = null;
        }
      };
    },
  };
}

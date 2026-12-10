"use client";
import { Toaster } from "react-hot-toast";
import { createPortal } from "react-dom";
import { useToastPortal } from "./hooks/use-toast-portal";
import { NotificationToast } from "./notification-toast";
export function AppToaster() {
  const portal = useToastPortal();
  if (!portal) return null;
  return createPortal(
    <Toaster
      position="top-right"
      gutter={12}
      toastOptions={{
        duration: 5000,
        success: {
          duration: 4000,
          iconTheme: {
            primary: "var(--color-school-success)",
            secondary: "var(--color-school-surface)",
          },
        },
        error: {
          duration: 7000,
          iconTheme: {
            primary: "var(--color-school-error)",
            secondary: "var(--color-school-surface)",
          },
        },
        ariaProps: { role: "status", "aria-live": "polite" },
        iconTheme: { primary: "var(--color-school-ink)", secondary: "var(--color-school-surface)" },
      }}
    >
      {(notification) => <NotificationToast notification={notification} />}
    </Toaster>,
    portal,
  );
}

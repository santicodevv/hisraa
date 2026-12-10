"use client";

import { X } from "lucide-react";
import toast, { ToastBar, type Toast } from "react-hot-toast";
import styles from "./app-toaster.module.css";

export function NotificationToast({ notification }: { notification: Toast }) {
  return (
    <div
      className={styles.toast}
      data-visible={notification.visible}
      data-kind={notification.type}
      inert={!notification.visible}
      aria-hidden={!notification.visible}
    >
      <ToastBar
        toast={notification}
        style={{
          padding: 0,
          background: "transparent",
          color: "inherit",
          boxShadow: "none",
          maxWidth: "100%",
          animation: "none",
        }}
      >
        {({ icon, message }) => (
          <>
            <span className={styles.icon} aria-hidden="true">
              {icon}
            </span>
            {message}
            <button
              type="button"
              className={styles.dismiss}
              aria-label="Cerrar notificación"
              onClick={() => toast.dismiss(notification.id)}
            >
              <X size={18} aria-hidden="true" />
            </button>
          </>
        )}
      </ToastBar>
    </div>
  );
}

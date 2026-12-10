"use client";
import { useId, type FormEventHandler, type ReactNode } from "react";
import { SidePanel } from "@/components/ui/side-panel";
import { Button } from "@/components/ui/button";
import { SchoolIcon } from "@/components/shared/school-icon";
import { useSchoolDialog } from "../hooks/use-school-dialog";
import { useSchoolPanelMotion, type PanelExitAnimation } from "../hooks/use-school-panel-motion";
import { cn } from "@/lib/utils";
import styles from "./school-form.module.css";
import motionStyles from "./school-side-panel.module.css";

export interface SchoolSidePanelProps {
  title: string;
  subtitle: string;
  busy: boolean;
  onClose: () => void;
  onSubmit: FormEventHandler<HTMLFormElement>;
  submitLabel: string;
  children: ReactNode;
  titleId?: string;
  submitDisabled?: boolean;
  className?: string;
  animateClose?: boolean;
  onExitAnimationReady?: (animation: PanelExitAnimation | null) => void;
  hideSubmit?: boolean;
}

export function SchoolSidePanel({
  title,
  subtitle,
  busy,
  onClose,
  onSubmit,
  submitLabel,
  children,
  titleId,
  submitDisabled = false,
  className,
  animateClose = true,
  onExitAnimationReady,
  hideSubmit = false,
}: SchoolSidePanelProps) {
  const ref = useSchoolDialog(true);
  const { closing, requestClose } = useSchoolPanelMotion(
    ref,
    animateClose,
    onClose,
    busy,
    onExitAnimationReady,
  );
  const generatedId = useId();
  const labelledBy = titleId ?? generatedId;
  return (
    <SidePanel
      ref={ref}
      className={cn(motionStyles.panel, className)}
      data-motion={animateClose || undefined}
      data-closing={closing || undefined}
      aria-labelledby={labelledBy}
      onCancel={(event) => {
        event.preventDefault();
        requestClose();
      }}
    >
      <form
        onSubmit={(event) => {
          if (closing) event.preventDefault();
          else onSubmit(event);
        }}
        noValidate
        inert={closing}
        aria-busy={busy || closing}
        className={styles.panelForm}
      >
        <header className={styles.panelHeader}>
          <div className="min-w-0 flex-1">
            <h2 id={labelledBy} className="text-school-section">
              {title}
            </h2>
            <p className="text-school-small text-school-secondary mt-0.5">{subtitle}</p>
          </div>
          <Button
            type="button"
            aria-label="Cerrar panel"
            variant="secondary"
            size="icon"
            disabled={busy || closing}
            onClick={requestClose}
          >
            <SchoolIcon name="close" />
          </Button>
        </header>
        <div className={styles.panelBody}>{children}</div>
        <footer className={styles.panelFooter}>
          <Button type="button" variant="outline" disabled={busy || closing} onClick={requestClose}>
            Cancelar
          </Button>
          {!hideSubmit && (
            <Button type="submit" disabled={busy || closing || submitDisabled}>
              {busy ? "Guardando…" : submitLabel}
            </Button>
          )}
        </footer>
      </form>
    </SidePanel>
  );
}

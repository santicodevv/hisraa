"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

export type PanelExitAnimation = () => Promise<boolean>;

export async function completePanelExit(
  animations: readonly Promise<unknown>[],
  isMounted: () => boolean,
  close: () => void,
): Promise<boolean> {
  await Promise.allSettled(animations);
  if (!isMounted()) return false;
  close();
  return true;
}

export function usePanelExitRegistration() {
  const animationRef = useRef<PanelExitAnimation | null>(null);
  const register = useCallback((animation: PanelExitAnimation | null) => {
    animationRef.current = animation;
  }, []);
  const waitForExit = useCallback(() => animationRef.current?.() ?? Promise.resolve(true), []);
  return { register, waitForExit };
}

export function useSchoolPanelMotion(
  dialogRef: RefObject<HTMLDialogElement | null>,
  enabled: boolean,
  onClose: () => void,
  busy: boolean,
  onExitAnimationReady?: (animation: PanelExitAnimation | null) => void,
) {
  const [closing, setClosing] = useState(false);
  const mounted = useRef(true);
  const requested = useRef(false);
  const pending = useRef<Promise<boolean> | null>(null);
  const animations = useRef<Animation[]>([]);
  const latestOnClose = useRef(onClose);

  useEffect(() => {
    latestOnClose.current = onClose;
  }, [onClose]);

  const playExit = useCallback<PanelExitAnimation>(() => {
    if (pending.current) return pending.current;
    const dialog = dialogRef.current;
    if (!mounted.current || !dialog?.isConnected) return Promise.resolve(false);
    if (!enabled || !dialog.open) return Promise.resolve(true);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      dialog.close();
      return Promise.resolve(mounted.current);
    }

    setClosing(true);
    const currentStyle = window.getComputedStyle(dialog);
    dialog.style.setProperty("--panel-exit-transform", currentStyle.transform);
    dialog.style.setProperty("--panel-exit-opacity", currentStyle.opacity);
    // El atributo inicia CSS antes de consultar las animaciones, sin duplicar su duración en JS.
    dialog.dataset.closing = "true";
    animations.current = dialog.getAnimations?.() ?? [];
    pending.current = completePanelExit(
      animations.current.map((animation) => animation.finished),
      () => mounted.current && dialogRef.current === dialog && dialog.isConnected,
      () => {
        if (dialog.open) dialog.close();
      },
    );
    return pending.current;
  }, [dialogRef, enabled]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      for (const animation of animations.current) animation.cancel();
    };
  }, []);

  useEffect(() => {
    if (!enabled || !onExitAnimationReady) return;
    onExitAnimationReady(playExit);
    return () => onExitAnimationReady(null);
  }, [enabled, onExitAnimationReady, playExit]);

  function requestClose() {
    if (busy || requested.current) return;
    if (!enabled) {
      latestOnClose.current();
      return;
    }
    requested.current = true;
    void playExit().then((completed) => {
      if (completed && mounted.current && dialogRef.current?.isConnected) latestOnClose.current();
    });
  }

  return { closing, requestClose };
}

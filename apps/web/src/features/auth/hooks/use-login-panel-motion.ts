"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";

export type LoginPanelStage = "login" | "forgot" | "sent";

const ease = "cubic-bezier(0.23, 1, 0.32, 1)";

export function useLoginPanelMotion() {
  const [stage, setStage] = useState<LoginPanelStage>("login");
  const [changing, setChanging] = useState(false);
  const frameRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const previousStage = useRef(stage);
  const oldHeight = useRef(0);
  const pending = useRef(false);
  const animations = useRef<Animation[]>([]);

  useLayoutEffect(() => {
    if (previousStage.current === stage) return;
    previousStage.current = stage;
    const frame = frameRef.current;
    const content = contentRef.current;
    if (!frame || !content) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!reduced && content.animate) {
      animations.current = [
        frame.animate(
          [
            { height: `${oldHeight.current}px` },
            { height: `${frame.getBoundingClientRect().height}px` },
          ],
          { duration: 220, easing: ease },
        ),
        content.animate(
          [
            { opacity: 0, transform: `translateX(${stage === "login" ? -10 : 10}px)` },
            { opacity: 1, transform: "translateX(0)" },
          ],
          { duration: 200, easing: ease },
        ),
      ];
    }
    let active = true;
    void Promise.allSettled(animations.current.map((animation) => animation.finished)).then(() => {
      if (!active) return;
      content.querySelector<HTMLElement>("[data-login-focus]")?.focus({ preventScroll: true });
      pending.current = false;
      setChanging(false);
    });
    return () => {
      active = false;
      animations.current.forEach((animation) => animation.cancel());
    };
  }, [stage]);

  const changeStage = useCallback(async (next: LoginPanelStage) => {
    const frame = frameRef.current;
    const content = contentRef.current;
    if (pending.current || next === previousStage.current || !frame || !content) return;
    pending.current = true;
    setChanging(true);
    oldHeight.current = frame.getBoundingClientRect().height;
    animations.current.forEach((animation) => animation.cancel());
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches && content.animate) {
      const exit = content.animate(
        [
          { opacity: 1, transform: "translateX(0)" },
          { opacity: 0, transform: `translateX(${next === "login" ? 8 : -8}px)` },
        ],
        { duration: 100, easing: ease, fill: "forwards" },
      );
      await exit.finished.catch(() => {});
      exit.cancel();
    }
    if (frame.isConnected) setStage(next);
  }, []);

  return { stage, changing, frameRef, contentRef, changeStage };
}

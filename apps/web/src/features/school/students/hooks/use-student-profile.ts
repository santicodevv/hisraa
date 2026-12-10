"use client";
import { useEffect, useLayoutEffect, useRef } from "react";
import { useSearchParams, usePathname } from "next/navigation";
import {
  isStudentProfileTab,
  resolveStudentProfileTab,
  studentProfileTabHref,
  type StudentProfileTab,
} from "../student-navigation";

export function useStudentProfile() {
  const search = useSearchParams();
  const pathname = usePathname();
  const contentRef = useRef<HTMLDivElement>(null);
  const pointerIntent = useRef(false);
  const motionTab = useRef<StudentProfileTab | null>(null);
  const tab = resolveStudentProfileTab(search.get("tab"));
  const requestedBack = search.get("returnTo") ?? "";
  const back = /^\/students(?:\?|$)/.test(requestedBack) ? requestedBack : "/students";

  useEffect(() => {
    const resetMotion = () => {
      pointerIntent.current = false;
      motionTab.current = null;
    };
    window.addEventListener("popstate", resetMotion);
    return () => window.removeEventListener("popstate", resetMotion);
  }, []);

  useLayoutEffect(() => {
    if (motionTab.current !== tab) return;
    motionTab.current = null;
    const content = contentRef.current;
    if (
      !content ||
      typeof content.animate !== "function" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const easing = getComputedStyle(content).getPropertyValue("--ease-school-out").trim();
    const animation = content.animate(
      [
        { opacity: 0.65, transform: "translateY(3px)" },
        { opacity: 1, transform: "translateY(0)" },
      ],
      { duration: 160, easing: easing || "ease-out" },
    );
    return () => animation.cancel();
  }, [tab]);

  function setTab(value: string) {
    if (!isStudentProfileTab(value) || window.location.pathname !== pathname) return;
    const current = new URLSearchParams(window.location.search);
    motionTab.current =
      pointerIntent.current && resolveStudentProfileTab(current.get("tab")) !== value
        ? value
        : null;
    pointerIntent.current = false;
    if (current.get("tab") === value) return;
    // Los datos de las pestañas ya están cargados; no se requiere navegación de servidor.
    window.history.replaceState(
      null,
      "",
      studentProfileTabHref(pathname, window.location.search, value, window.location.hash),
    );
  }

  return {
    back,
    tab,
    setTab,
    contentRef,
    onPointerDown: () => {
      pointerIntent.current = true;
    },
    onKeyDown: () => {
      pointerIntent.current = false;
      motionTab.current = null;
    },
  };
}

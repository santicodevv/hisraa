"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";

export function useCopyFeedback(resetDelayMs = 2000) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  const copy = useCallback(
    async (text: string, label: string, key = "default") => {
      try {
        await navigator.clipboard.writeText(text);
        setCopiedKey(key);
        toast.success(`${label} copiado al portapapeles.`);
        if (timeoutRef.current) clearTimeout(timeoutRef.current);
        timeoutRef.current = setTimeout(() => {
          setCopiedKey((current) => (current === key ? null : current));
        }, resetDelayMs);
      } catch {
        toast.error("No se pudo copiar automáticamente.");
      }
    },
    [resetDelayMs],
  );

  return {
    copiedKey,
    copy,
  };
}

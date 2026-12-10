"use client";

import { useCallback, type ChangeEvent } from "react";

export function useFileUpload(id: string, onFileChange: (file: File | null) => void) {
  const change = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.currentTarget.files?.[0];
      if (file) onFileChange(file);
      event.currentTarget.value = "";
    },
    [onFileChange],
  );

  const clear = useCallback(() => {
    onFileChange(null);
    document.getElementById(id)?.focus({ preventScroll: true });
  }, [id, onFileChange]);

  return { change, clear };
}

"use client";

import { useCallback, useEffect, useRef } from "react";
import type { ChangeEvent, ClipboardEvent, KeyboardEvent } from "react";
import { MFA_OTP_LENGTH, normalizeOtpDigits, splitOtpDigits } from "../utils/mfa-utils";

interface UseOtpCodeInputOptions {
  value: string;
  onChange: (value: string) => void;
  length?: number;
  disabled?: boolean;
  autoFocus?: boolean;
}

export function useOtpCodeInput({
  value,
  onChange,
  length = MFA_OTP_LENGTH,
  disabled = false,
  autoFocus = false,
}: UseOtpCodeInputOptions) {
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = splitOtpDigits(value, length);

  const focusIndex = useCallback(
    (index: number) => {
      const clamped = Math.max(0, Math.min(length - 1, index));
      const input = inputRefs.current[clamped];
      if (input) {
        input.focus();
        input.select();
      }
    },
    [length],
  );

  useEffect(() => {
    if (autoFocus && !disabled) {
      inputRefs.current[0]?.focus();
    }
  }, [autoFocus, disabled]);

  const setInputRef = useCallback(
    (index: number) => (node: HTMLInputElement | null) => {
      inputRefs.current[index] = node;
    },
    [],
  );

  const handleChange = useCallback(
    (index: number) => (event: ChangeEvent<HTMLInputElement>) => {
      if (disabled) return;
      const incoming = normalizeOtpDigits(event.target.value, length);

      if (!incoming) {
        const next = [...digits];
        next[index] = "";
        onChange(next.join(""));
        return;
      }

      if (incoming.length > 1) {
        const next = [...digits];
        for (let offset = 0; offset < incoming.length && index + offset < length; offset += 1) {
          next[index + offset] = incoming[offset] ?? "";
        }
        onChange(next.join(""));
        focusIndex(Math.min(index + incoming.length, length - 1));
        return;
      }

      const next = [...digits];
      next[index] = incoming;
      onChange(next.join(""));
      if (index < length - 1) {
        focusIndex(index + 1);
      }
    },
    [digits, disabled, focusIndex, length, onChange],
  );

  const handleKeyDown = useCallback(
    (index: number) => (event: KeyboardEvent<HTMLInputElement>) => {
      if (disabled) return;

      if (event.key === "Backspace") {
        event.preventDefault();
        const next = [...digits];
        if (next[index]) {
          next[index] = "";
          onChange(next.join(""));
          return;
        }
        if (index > 0) {
          next[index - 1] = "";
          onChange(next.join(""));
          focusIndex(index - 1);
        }
        return;
      }

      if (event.key === "Delete") {
        event.preventDefault();
        const next = [...digits];
        next[index] = "";
        onChange(next.join(""));
        return;
      }

      if (event.key === "ArrowLeft" && index > 0) {
        event.preventDefault();
        focusIndex(index - 1);
        return;
      }

      if (event.key === "ArrowRight" && index < length - 1) {
        event.preventDefault();
        focusIndex(index + 1);
        return;
      }

      if (event.key === "Home") {
        event.preventDefault();
        focusIndex(0);
        return;
      }

      if (event.key === "End") {
        event.preventDefault();
        focusIndex(length - 1);
      }
    },
    [digits, disabled, focusIndex, length, onChange],
  );

  const handlePaste = useCallback(
    (event: ClipboardEvent<HTMLInputElement>) => {
      if (disabled) return;
      const pasted = normalizeOtpDigits(event.clipboardData.getData("text"), length);
      if (!pasted) return;
      event.preventDefault();
      onChange(pasted);
      focusIndex(Math.min(pasted.length, length - 1));
    },
    [disabled, focusIndex, length, onChange],
  );

  return {
    digits,
    setInputRef,
    handleChange,
    handleKeyDown,
    handlePaste,
  };
}

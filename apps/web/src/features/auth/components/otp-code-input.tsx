"use client";

import { cn } from "@/lib/utils";
import { useOtpCodeInput } from "../hooks/use-otp-code-input";
import { MFA_OTP_LENGTH } from "../utils/mfa-utils";

export interface OtpCodeInputProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  autoFocus?: boolean;
  hasError?: boolean;
  ariaLabel?: string;
  className?: string;
}

export function OtpCodeInput({
  id,
  value,
  onChange,
  disabled = false,
  autoFocus = false,
  hasError = false,
  ariaLabel = "Código de verificación de 6 dígitos",
  className,
}: OtpCodeInputProps) {
  const { digits, setInputRef, handleChange, handleKeyDown, handlePaste } = useOtpCodeInput({
    value,
    onChange,
    length: MFA_OTP_LENGTH,
    disabled,
    autoFocus,
  });

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn(
        "mx-auto flex w-full max-w-[332px] items-center justify-center gap-2 sm:gap-2.5",
        className,
      )}
    >
      {digits.map((digit, index) => (
        <input
          key={index}
          ref={setInputRef(index)}
          id={index === 0 ? id : undefined}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete={index === 0 ? "one-time-code" : "off"}
          maxLength={MFA_OTP_LENGTH}
          value={digit}
          disabled={disabled}
          aria-label={`Dígito ${index + 1} de ${MFA_OTP_LENGTH}`}
          aria-invalid={hasError || undefined}
          onChange={handleChange(index)}
          onKeyDown={handleKeyDown(index)}
          onPaste={handlePaste}
          onFocus={(event) => event.currentTarget.select()}
          className={cn(
            "h-11 w-full max-w-11 min-w-0 flex-1 rounded-lg border bg-white text-center font-mono text-lg font-semibold text-neutral-950 tabular-nums transition-[border-color,box-shadow,background-color] duration-150 focus-visible:outline-2 focus-visible:outline-transparent sm:size-12 sm:flex-none",
            hasError
              ? "border-red-400 focus:border-red-600 focus:ring-2 focus:ring-red-600/15"
              : "border-neutral-200 hover:border-neutral-300 focus:border-neutral-950 focus:ring-2 focus:ring-neutral-950/10",
            disabled && "cursor-not-allowed bg-neutral-50 text-neutral-400",
          )}
        />
      ))}
    </div>
  );
}

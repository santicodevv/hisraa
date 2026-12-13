"use client";

import { useId, useRef } from "react";
import { ImageIcon, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { InstitutionLogoVariant } from "@/features/school/api/school-api";
import { cn } from "@/lib/utils";
import { INSTITUTION_LOGO_HINTS, INSTITUTION_LOGO_RULES } from "../lib/institution-logo-rules";

interface InstitutionLogoFieldProps {
  variant: InstitutionLogoVariant;
  title: string;
  description: string;
  schoolName: string;
  previewUrl: string | null;
  busy: boolean;
  disabled: boolean;
  onUpload: (file: File | null) => void;
  onDelete: () => void;
}

/** Subida de un logo del colegio con vista previa del tamaño en que se verá en el sidebar. */
export function InstitutionLogoField({
  variant,
  title,
  description,
  schoolName,
  previewUrl,
  busy,
  disabled,
  onUpload,
  onDelete,
}: InstitutionLogoFieldProps) {
  const inputId = useId();
  const hintId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const isCompact = variant === "compact";

  return (
    <div className="border-school-border bg-school-app flex flex-wrap items-center gap-4 rounded-xl border p-4">
      <div
        className={cn(
          "border-school-border flex shrink-0 items-center overflow-hidden rounded-xl border bg-white shadow-xs",
          isCompact ? "size-16 justify-center p-3" : "h-16 w-[200px] justify-start px-4",
        )}
      >
        {previewUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- Vista previa autenticada vía BFF
          <img
            src={previewUrl}
            alt={`${title} de ${schoolName}`}
            className={cn("object-contain", isCompact ? "size-9" : "h-10 w-[168px] object-left")}
          />
        ) : (
          <ImageIcon className="text-school-secondary size-6" aria-hidden="true" />
        )}
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        <h4 className="text-school-small text-school-ink font-semibold">{title}</h4>
        <p className="text-school-label text-school-secondary">{description}</p>
        <p id={hintId} className="text-school-label text-school-muted">
          {INSTITUTION_LOGO_HINTS[variant]}
        </p>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <input
            ref={inputRef}
            id={inputId}
            type="file"
            accept={INSTITUTION_LOGO_RULES.accept}
            className="sr-only"
            aria-describedby={hintId}
            disabled={disabled}
            onChange={(event) => {
              const file = event.target.files?.[0] ?? null;
              event.target.value = "";
              onUpload(file);
            }}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
          >
            <Upload aria-hidden="true" />
            {busy ? "Subiendo…" : previewUrl ? "Cambiar" : "Subir"}
          </Button>
          {previewUrl && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled}
              onClick={onDelete}
            >
              <Trash2 aria-hidden="true" />
              Quitar
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

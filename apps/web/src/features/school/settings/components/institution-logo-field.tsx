"use client";

import { useId, useRef } from "react";
import { ImageIcon, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { InstitutionLogoVariant } from "@/features/school/api/school-api";
import { INSTITUTION_LOGO_HINTS, INSTITUTION_LOGO_RULES } from "../lib/institution-logo-rules";
import styles from "./settings.module.css";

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

/** Subida de un logo del colegio con su vista previa. */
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
  const Heading = isCompact ? "h3" : "h2";
  const logoName = isCompact ? "logo compacto" : "logo";

  return (
    <div className={styles.logoRow}>
      <div className={styles.logoPreview} data-compact={isCompact} data-empty={!previewUrl}>
        {previewUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- Vista previa autenticada vía BFF
          <img
            key={previewUrl}
            src={previewUrl}
            alt={`Vista previa del ${logoName} de ${schoolName}`}
          />
        ) : (
          <ImageIcon size={22} aria-hidden="true" />
        )}
      </div>
      <div className={styles.logoText}>
        <Heading>{title}</Heading>
        <p>{description}</p>
        <p id={hintId}>{INSTITUTION_LOGO_HINTS[variant]}</p>
      </div>
      <div className={styles.logoActions}>
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept={INSTITUTION_LOGO_RULES.accept}
          className="sr-only"
          tabIndex={-1}
          aria-label={`Archivo del ${logoName}`}
          aria-describedby={hintId}
          disabled={disabled}
          onChange={(event) => {
            const file = event.target.files?.[0] ?? null;
            event.target.value = "";
            onUpload(file);
          }}
        />
        {previewUrl && (
          <Button
            variant="ghost"
            disabled={disabled}
            aria-label={`Quitar ${logoName}`}
            onClick={onDelete}
          >
            <Trash2 aria-hidden="true" />
            Quitar
          </Button>
        )}
        <Button
          variant="outline"
          disabled={disabled}
          aria-describedby={hintId}
          onClick={() => inputRef.current?.click()}
        >
          <Upload aria-hidden="true" />
          {busy ? "Subiendo…" : `${previewUrl ? "Cambiar" : "Subir"} ${logoName}`}
        </Button>
      </div>
    </div>
  );
}

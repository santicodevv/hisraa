"use client";

import { Button } from "./button";
import { useFileUpload } from "./hooks/use-file-upload";
import { formatFileSize } from "./file-upload-utils";
import styles from "./file-upload.module.css";

export interface FileUploadProps {
  id: string;
  label: string;
  accept: string;
  file: File | null;
  onFileChange: (file: File | null) => void;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
}

export function FileUpload({
  id,
  label,
  accept,
  file,
  onFileChange,
  disabled = false,
  invalid = false,
  describedBy,
}: FileUploadProps) {
  const { change, clear } = useFileUpload(id, onFileChange);
  return (
    <div className={styles.control}>
      <label id={`${id}-label`} htmlFor={id} className={styles.label}>
        {label}
      </label>
      <input
        id={id}
        type="file"
        className={styles.nativeInput}
        accept={accept}
        disabled={disabled}
        aria-labelledby={`${id}-label`}
        aria-describedby={[`${id}-selection`, describedBy].filter(Boolean).join(" ")}
        aria-invalid={invalid || undefined}
        onChange={change}
      />
      <div className={styles.row}>
        <div
          id={`${id}-selection`}
          className={styles.selection}
          role="status"
          aria-live="polite"
          aria-atomic="true"
        >
          <p className={file ? styles.fileName : styles.empty}>
            {file?.name ?? "Ningún archivo seleccionado"}
          </p>
          {file && <p className={styles.size}>{formatFileSize(file.size)}</p>}
        </div>
        <div className={styles.actions}>
          <label htmlFor={id} className={styles.choose} aria-hidden="true">
            {file ? "Cambiar archivo" : "Elegir archivo"}
          </label>
          {file && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className={styles.remove}
              disabled={disabled}
              onClick={clear}
              aria-label={`Quitar archivo de ${label.toLocaleLowerCase("es")}`}
            >
              Quitar
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

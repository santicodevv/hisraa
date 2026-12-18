import Image from "next/image";
import { Camera, CreditCard, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatFileSize } from "@/components/ui/file-upload-utils";
import type { GuardianDocumentsState } from "../hooks/use-guardian-documents";
import styles from "./guardian-documents.module.css";

interface PhotoSlotCardProps {
  id: string;
  step: string;
  title: string;
  emptyPrompt: string;
  file: File | null;
  previewUrl: string | null;
  disabled: boolean;
  invalid: boolean;
  describedBy: string;
  onSelect: (file: File | null) => void;
}

function PhotoSlotCard({
  id,
  step,
  title,
  emptyPrompt,
  file,
  previewUrl,
  disabled,
  invalid,
  describedBy,
  onSelect,
}: PhotoSlotCardProps) {
  return (
    <div
      className={styles.photoCard}
      data-filled={Boolean(file)}
      data-invalid={invalid || undefined}
    >
      <div className={styles.photoCardHead}>
        <span className={styles.photoStepBadge}>{step}</span>
        <label id={`${id}-label`} htmlFor={id} className={styles.photoCardTitle}>
          {title}
        </label>
      </div>
      <input
        id={id}
        type="file"
        accept=".jpg,.jpeg,.png,image/jpeg,image/png"
        className="sr-only"
        disabled={disabled}
        aria-labelledby={`${id}-label`}
        aria-describedby={[`${id}-status`, describedBy].filter(Boolean).join(" ")}
        aria-invalid={invalid || undefined}
        onChange={(event) => {
          const picked = event.target.files?.[0] ?? null;
          onSelect(picked);
        }}
      />
      {file ? (
        <div className={styles.photoFilled}>
          <div className={styles.photoThumbFrame}>
            {previewUrl ? (
              <Image
                src={previewUrl}
                alt={title}
                width={400}
                height={250}
                unoptimized
                className={styles.photoThumb}
              />
            ) : (
              <CreditCard size={24} className={styles.photoThumbFallback} aria-hidden="true" />
            )}
          </div>
          <div
            id={`${id}-status`}
            className={styles.photoFileInfo}
            role="status"
            aria-live="polite"
          >
            <p className={styles.photoFileName}>{file.name}</p>
            <p className={styles.photoFileSize}>{formatFileSize(file.size)}</p>
          </div>
          <div className={styles.photoCardActions}>
            <label htmlFor={id} className={styles.photoChangeBtn}>
              <Upload size={13} aria-hidden="true" />
              Cambiar
            </label>
            <button
              type="button"
              className={styles.photoRemoveBtn}
              disabled={disabled}
              aria-label={`Quitar foto de ${title.toLocaleLowerCase("es")}`}
              onClick={() => onSelect(null)}
            >
              <Trash2 size={13} aria-hidden="true" />
              Quitar
            </button>
          </div>
        </div>
      ) : (
        <label htmlFor={id} className={styles.photoDropzone}>
          <span className={styles.photoDropIcon} aria-hidden="true">
            <Camera size={20} />
          </span>
          <span id={`${id}-status`} className={styles.photoDropTitle}>
            {emptyPrompt}
          </span>
          <span className={styles.photoDropHint}>JPG o PNG · Máx. 10 MB</span>
        </label>
      )}
    </div>
  );
}

export function GuardianDocumentFiles({ state: s }: { state: GuardianDocumentsState }) {
  const describedBy = [
    "guardian-identity-upload-help",
    s.fileError && "guardian-identity-upload-error",
  ]
    .filter(Boolean)
    .join(" ");
  const disabled = s.busy || s.loading;

  return (
    <section className={styles.section} aria-labelledby="guardian-identity-upload-title">
      <div className={styles.sectionHeading}>
        <div>
          <h3 id="guardian-identity-upload-title" className={styles.sectionTitle}>
            {s.isReplacing ? "Reemplazar fotos de la cédula" : "Fotos de la cédula"}
          </h3>
          <p id="guardian-identity-upload-help" className={styles.sectionSubtitle}>
            Sube dos fotos claras en JPG o PNG: una del frente y otra de la parte de atrás.
          </p>
        </div>
        {s.isReplacing && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={s.busy}
            onClick={s.cancelReplacement}
          >
            Cancelar reemplazo
          </Button>
        )}
      </div>

      {s.isReplacing && (
        <p className={styles.replaceNotice}>
          Las nuevas fotos sustituirán a las actuales y quedarán pendientes de revisión.
        </p>
      )}

      <fieldset key={s.inputKey} className={styles.photoGrid} disabled={disabled}>
        <legend className="sr-only">Fotos del frente y reverso de la cédula</legend>
        <PhotoSlotCard
          id="guardian-identity-front"
          step="1 · Frente"
          title="Frente de la cédula"
          emptyPrompt="Elegir foto del frente"
          file={s.front}
          previewUrl={s.frontPreviewUrl}
          disabled={disabled}
          invalid={Boolean(s.fileError) && !s.front}
          describedBy={describedBy}
          onSelect={s.setFront}
        />
        <PhotoSlotCard
          id="guardian-identity-back"
          step="2 · Atrás"
          title="Reverso de la cédula"
          emptyPrompt="Elegir foto de atrás"
          file={s.back}
          previewUrl={s.backPreviewUrl}
          disabled={disabled}
          invalid={Boolean(s.fileError) && !s.back}
          describedBy={describedBy}
          onSelect={s.setBack}
        />
      </fieldset>

      {s.fileError && (
        <p id="guardian-identity-upload-error" role="alert" className={styles.uploadError}>
          {s.fileError}
        </p>
      )}
    </section>
  );
}

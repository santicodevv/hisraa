import { FileUpload } from "@/components/ui/file-upload";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import type { GuardianDocumentsState } from "../hooks/use-guardian-documents";
import styles from "./guardian-documents.module.css";

export function GuardianDocumentFiles({ state: s }: { state: GuardianDocumentsState }) {
  const describedBy = [
    "guardian-identity-upload-help",
    s.fileError && "guardian-identity-upload-error",
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <section className={styles.section} aria-labelledby="guardian-identity-upload-title">
      <div className={styles.sectionHeading}>
        <h3 id="guardian-identity-upload-title" className="text-school-body font-semibold">
          {s.isReplacing ? "Reemplazar cédula" : "Adjuntar cédula"}
        </h3>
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
      <p id="guardian-identity-upload-help" className="text-school-small text-school-secondary">
        Incluye frente y reverso. Máximo 10 MB por archivo.
      </p>
      {s.isReplacing && (
        <p className="text-school-small text-school-secondary">
          Los nuevos archivos sustituirán a los actuales y quedarán pendientes de revisión.
        </p>
      )}
      <fieldset className={styles.uploadFields} disabled={s.busy || s.loading}>
        <legend className="sr-only">Archivos de la cédula</legend>
        <div className="space-y-2">
          <label htmlFor="guardian-identity-format" className="text-school-button font-medium">
            Formato
          </label>
          <Select
            id="guardian-identity-format"
            aria-label="Formato del documento de identidad"
            value={s.mode}
            onValueChange={s.changeMode}
            disabled={s.busy || s.loading}
            options={[
              { value: "pdf", label: "Un PDF con ambos lados" },
              { value: "images", label: "Dos fotos: frente y reverso" },
            ]}
          />
        </div>
        <div key={s.inputKey} className="space-y-5">
          {s.mode === "pdf" ? (
            <FileUpload
              id="guardian-identity-pdf"
              label="Cédula en PDF"
              accept=".pdf,application/pdf"
              file={s.pdf}
              onFileChange={s.setPdf}
              disabled={s.busy || s.loading}
              invalid={Boolean(s.fileError)}
              describedBy={describedBy}
            />
          ) : (
            <>
              <FileUpload
                id="guardian-identity-front"
                label="Frente de la cédula"
                accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                file={s.front}
                onFileChange={s.setFront}
                disabled={s.busy || s.loading}
                invalid={Boolean(s.fileError)}
                describedBy={describedBy}
              />
              <FileUpload
                id="guardian-identity-back"
                label="Reverso de la cédula"
                accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                file={s.back}
                onFileChange={s.setBack}
                disabled={s.busy || s.loading}
                invalid={Boolean(s.fileError)}
                describedBy={describedBy}
              />
            </>
          )}
        </div>
      </fieldset>
      {s.fileError && (
        <p
          id="guardian-identity-upload-error"
          role="alert"
          className="text-school-small text-school-error"
        >
          {s.fileError}
        </p>
      )}
    </section>
  );
}

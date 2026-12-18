import Image from "next/image";
import { useState } from "react";
import { Download, ExternalLink, FileText, Image as ImageIcon, X } from "lucide-react";
import { Button, buttonStyles } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useSchoolDialog } from "../../hooks/use-school-dialog";
import type { StudentDocumentPreview } from "../hooks/use-student-document-preview";
import styles from "./guardian-documents.module.css";

export function StudentDocumentPreviewDialog({
  preview,
  onClose,
}: {
  preview: StudentDocumentPreview | null;
  onClose: () => void;
}) {
  const ref = useSchoolDialog(Boolean(preview));
  // Conserva el último documento mientras el diálogo se anima al cerrar.
  const [shown, setShown] = useState(preview);
  if (preview && preview !== shown) setShown(preview);
  if (!shown) return null;

  const current = shown;
  const isPdf = current.contentType === "application/pdf";
  const title = current.item.displayName;
  const fileName = current.item.originalFileName ?? title;
  const sizeLabel = current.item.sizeBytes
    ? `${Math.max(1, Math.round(current.item.sizeBytes / 1024))} KB`
    : null;

  return (
    <Dialog
      ref={ref}
      aria-labelledby="student-document-preview-title"
      className={styles.previewDialog}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className={styles.previewShell}>
        <header className={styles.previewHeader}>
          <div className={styles.previewTitleGroup}>
            <span className={styles.previewIcon} aria-hidden="true">
              {isPdf ? <FileText size={18} /> : <ImageIcon size={18} />}
            </span>
            <div className={styles.previewHeadingText}>
              <div className={styles.previewTitleRow}>
                <h2 className={styles.previewTitle} id="student-document-preview-title">
                  {title}
                </h2>
                <span className={styles.previewBadge}>{isPdf ? "PDF" : "Imagen"}</span>
              </div>
              <p className={styles.previewMeta}>
                {fileName}
                {sizeLabel ? ` · ${sizeLabel}` : ""}
              </p>
            </div>
          </div>

          <div className={styles.previewHeaderActions}>
            <a
              href={current.url}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonStyles({ variant: "outline", size: "sm" })}
            >
              <ExternalLink size={14} aria-hidden="true" />
              Abrir
            </a>
            <a
              href={current.url}
              download={fileName}
              className={buttonStyles({ variant: "default", size: "sm" })}
            >
              <Download size={14} aria-hidden="true" />
              Descargar
            </a>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Cerrar vista previa"
              onClick={onClose}
            >
              <X size={17} aria-hidden="true" />
            </Button>
          </div>
        </header>

        <div className={styles.previewStage}>
          {isPdf ? (
            <iframe
              className={styles.pdfPreviewModal}
              title={title}
              src={current.url}
              referrerPolicy="no-referrer"
            />
          ) : (
            <Image
              className={styles.imagePreviewModal}
              src={current.url}
              alt={title}
              width={1200}
              height={900}
              unoptimized
            />
          )}
        </div>
      </div>
    </Dialog>
  );
}

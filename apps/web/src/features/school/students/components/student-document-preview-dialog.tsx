import Image from "next/image";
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
  if (!preview) return null;
  const title = preview.item.displayName;
  const fileName = preview.item.originalFileName ?? title;
  return (
    <Dialog
      ref={ref}
      aria-labelledby="student-document-preview-title"
      className="max-w-3xl"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="space-y-5">
        <header className="space-y-1">
          <h2 className="text-school-section" id="student-document-preview-title">
            {title}
          </h2>
          <p className="text-school-small text-school-secondary">{fileName}</p>
        </header>
        {preview.contentType === "application/pdf" ? (
          <iframe
            className={styles.pdfPreview}
            title={title}
            src={preview.url}
            referrerPolicy="no-referrer"
          />
        ) : (
          <Image
            className={styles.imagePreview}
            src={preview.url}
            alt={title}
            width={800}
            height={600}
            unoptimized
          />
        )}
        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="outline" onClick={onClose}>
            Cerrar
          </Button>
          <a href={preview.url} download={fileName} className={buttonStyles()}>
            Descargar
          </a>
        </div>
      </div>
    </Dialog>
  );
}

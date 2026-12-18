import Image from "next/image";
import { Download, Eye, FileImage, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ProblemAlert } from "@/components/api/problem-alert";
import { formatFileSize } from "@/components/ui/file-upload-utils";
import { StudentSidePanel } from "./student-side-panel";
import { GuardianDocumentFiles } from "./guardian-document-files";
import { guardianDocumentLabels, guardianDocumentSlotLabels } from "../schemas/guardian-documents";
import type { GuardianDocumentsState } from "../hooks/use-guardian-documents";
import styles from "./guardian-documents.module.css";

export function GuardianDocumentsPanel({ state: s }: { state: GuardianDocumentsState }) {
  if (!s.guardian || !s.canRead) return null;
  const hasFiles = Boolean(s.document?.files.length);
  const uploading = s.canManage && (!hasFiles || s.isReplacing);
  const statusVariant =
    s.document?.status === "Verified"
      ? "success"
      : s.document?.status === "PendingReview"
        ? "warning"
        : "secondary";

  return (
    <StudentSidePanel
      className={styles.panel}
      title="Documentos de identidad"
      subtitle={s.guardian.fullName}
      busy={s.busy}
      onClose={s.close}
      onSubmit={s.save}
      hideSubmit={!uploading}
      submitLabel={hasFiles ? "Guardar nuevas fotos" : "Guardar documentos"}
      submitDisabled={s.loading || !s.document || !s.front || !s.back}
    >
      <div className={styles.content}>
        {s.loading && (
          <p role="status" className="text-school-small text-school-secondary">
            Cargando documentos…
          </p>
        )}
        {s.problem && (
          <div className="space-y-3">
            <ProblemAlert problem={s.problem} />
            <Button
              type="button"
              variant="outline"
              disabled={s.busy}
              onClick={() => s.guardian && s.open(s.guardian.id, s.guardian.fullName)}
            >
              Volver a consultar
            </Button>
          </div>
        )}
        {s.document && (
          <>
            <section className={styles.statusCard} aria-label="Estado del documento">
              <div className={styles.statusRow}>
                <span className={styles.statusCardLabel}>Estado actual</span>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={statusVariant}>{guardianDocumentLabels[s.document.status]}</Badge>
                  {s.document.verifiedAtUtc && (
                    <time
                      className="text-school-small text-school-secondary"
                      dateTime={s.document.verifiedAtUtc}
                    >
                      {new Date(s.document.verifiedAtUtc).toLocaleDateString("es-DO")}
                    </time>
                  )}
                </div>
              </div>
              {!hasFiles && (
                <p className={styles.statusHelper}>
                  El responsable ya está registrado. Puedes adjuntar las fotos de su cédula ahora o
                  completar este paso después.
                </p>
              )}
            </section>

            {hasFiles && (
              <section className={styles.section} aria-labelledby="guardian-identity-current-title">
                <div className={styles.sectionHeading}>
                  <h3 id="guardian-identity-current-title" className={styles.sectionTitle}>
                    Documento actual
                  </h3>
                  {s.canManage && !s.isReplacing && (
                    <Button
                      id="guardian-identity-replace"
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={s.busy}
                      onClick={s.startReplacement}
                    >
                      Reemplazar fotos
                    </Button>
                  )}
                </div>
                <ul className={styles.fileList}>
                  {s.document.files.map((file) => (
                    <li key={file.id} className={styles.fileRow}>
                      <span className={styles.fileIcon} aria-hidden="true">
                        <FileImage size={16} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className={styles.fileSlot}>{guardianDocumentSlotLabels[file.slot]}</p>
                        <p className={styles.fileName}>{file.originalFileName}</p>
                        <p className={styles.fileMeta}>
                          <span>{formatFileSize(file.sizeBytes)}</span>
                          <time dateTime={file.createdAtUtc}>
                            Subido el {new Date(file.createdAtUtc).toLocaleDateString("es-DO")}
                          </time>
                        </p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={s.busy || s.previewLoadingId === file.id}
                        onClick={() => s.viewFile(file)}
                        aria-label={`Ver documento: ${guardianDocumentSlotLabels[file.slot]}`}
                      >
                        <Eye size={14} aria-hidden="true" />
                        {s.previewLoadingId === file.id ? "Abriendo…" : "Ver documento"}
                      </Button>
                    </li>
                  ))}
                </ul>
                {s.preview && (
                  <section
                    className={styles.inlinePreview}
                    aria-label="Vista previa privada del documento"
                  >
                    {s.preview.file.contentType === "application/pdf" ? (
                      <iframe
                        className={styles.pdfPreview}
                        title={guardianDocumentSlotLabels[s.preview.file.slot]}
                        src={s.preview.url}
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <Image
                        className={styles.imagePreview}
                        src={s.preview.url}
                        alt={guardianDocumentSlotLabels[s.preview.file.slot]}
                        width={800}
                        height={600}
                        unoptimized
                      />
                    )}
                    <div className={styles.inlinePreviewFoot}>
                      <p className={styles.inlinePreviewHint}>
                        Si tu navegador no muestra la vista previa, puedes descargar el archivo.
                      </p>
                      <a
                        href={s.preview.url}
                        download={s.preview.file.originalFileName}
                        className={styles.downloadLink}
                      >
                        <Download size={14} aria-hidden="true" />
                        Descargar documento
                      </a>
                    </div>
                  </section>
                )}
              </section>
            )}

            {s.canManage && s.document.status === "PendingReview" && !s.isReplacing && (
              <section
                className={styles.reviewCard}
                aria-labelledby="guardian-identity-review-title"
              >
                <div className={styles.reviewHead}>
                  <span className={styles.reviewIcon} aria-hidden="true">
                    <ShieldCheck size={16} />
                  </span>
                  <div>
                    <h3 id="guardian-identity-review-title" className={styles.sectionTitle}>
                      Revisión del documento
                    </h3>
                    <p className={styles.sectionSubtitle}>
                      La carga no verifica la identidad automáticamente.
                    </p>
                  </div>
                </div>
                <label className={styles.reviewCheck}>
                  <Checkbox
                    className="mt-0.5"
                    checked={s.reviewConfirmed}
                    disabled={s.busy}
                    onChange={(e) => s.setReviewConfirmed(e.target.checked)}
                  />
                  <span>He revisado ambos lados: son legibles y corresponden al responsable.</span>
                </label>
                <div>
                  <Button type="button" disabled={s.busy || !s.reviewConfirmed} onClick={s.verify}>
                    Marcar como verificado
                  </Button>
                </div>
              </section>
            )}

            {uploading && <GuardianDocumentFiles state={s} />}
          </>
        )}
      </div>
    </StudentSidePanel>
  );
}

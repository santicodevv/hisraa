import Image from "next/image";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
  return (
    <StudentSidePanel
      className={styles.panel}
      title="Documentos de identidad"
      subtitle={s.guardian.fullName}
      busy={s.busy}
      onClose={s.close}
      onSubmit={s.save}
      hideSubmit={!uploading}
      submitLabel={hasFiles ? "Guardar cambios" : "Guardar documentos"}
      submitDisabled={s.loading || !s.document || (s.mode === "pdf" ? !s.pdf : !s.front || !s.back)}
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
            <section className="space-y-3" aria-label="Estado del documento">
              <div className={styles.statusRow}>
                <Badge variant={s.document.status === "Verified" ? "success" : "secondary"}>
                  {guardianDocumentLabels[s.document.status]}
                </Badge>
                {s.document.verifiedAtUtc && (
                  <time
                    className="text-school-small text-school-secondary"
                    dateTime={s.document.verifiedAtUtc}
                  >
                    {new Date(s.document.verifiedAtUtc).toLocaleDateString("es-DO")}
                  </time>
                )}
              </div>
              {!hasFiles && (
                <p className="text-school-small text-school-secondary">
                  El responsable ya está registrado. Puedes adjuntar su cédula ahora o completar
                  este paso después.
                </p>
              )}
            </section>
            {hasFiles && (
              <section className={styles.section} aria-labelledby="guardian-identity-current-title">
                <div className={styles.sectionHeading}>
                  <h3
                    id="guardian-identity-current-title"
                    className="text-school-body font-semibold"
                  >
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
                      Reemplazar
                    </Button>
                  )}
                </div>
                <ul className={styles.fileList}>
                  {s.document.files.map((file) => (
                    <li key={file.id} className={styles.fileRow}>
                      <div className="min-w-0 flex-1">
                        <p className="text-school-button font-medium">
                          {guardianDocumentSlotLabels[file.slot]}
                        </p>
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
                        {s.previewLoadingId === file.id ? "Abriendo…" : "Ver documento"}
                      </Button>
                    </li>
                  ))}
                </ul>
                {s.preview && (
                  <section className="space-y-3" aria-label="Vista previa privada del documento">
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
                    <a
                      href={s.preview.url}
                      download={s.preview.file.originalFileName}
                      className="ui-button text-school-button inline-flex min-h-11 items-center underline underline-offset-4"
                    >
                      Descargar documento
                    </a>
                    <p className="text-school-small text-school-secondary">
                      Si tu navegador no muestra la vista previa, puedes descargar el archivo.
                    </p>
                  </section>
                )}
              </section>
            )}
            {s.canManage && s.document.status === "PendingReview" && !s.isReplacing && (
              <section className={styles.section} aria-labelledby="guardian-identity-review-title">
                <h3 id="guardian-identity-review-title" className="text-school-body font-semibold">
                  Revisión del documento
                </h3>
                <p className="text-school-small text-school-secondary">
                  La carga no verifica la identidad automáticamente.
                </p>
                <label className={styles.reviewCheck}>
                  <input
                    type="checkbox"
                    checked={s.reviewConfirmed}
                    disabled={s.busy}
                    onChange={(e) => s.setReviewConfirmed(e.target.checked)}
                  />
                  <span>He revisado ambos lados: son legibles y corresponden al responsable.</span>
                </label>
                <Button
                  type="button"
                  variant="outline"
                  disabled={s.busy || !s.reviewConfirmed}
                  onClick={s.verify}
                >
                  Marcar como verificado
                </Button>
              </section>
            )}
            {uploading && <GuardianDocumentFiles state={s} />}
          </>
        )}
      </div>
    </StudentSidePanel>
  );
}

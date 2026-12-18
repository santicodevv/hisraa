import { useRef } from "react";
import { CircleCheck, CircleMinus, Clock, FileText, XCircle } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { ProblemAlert } from "@/components/api/problem-alert";
import { getStudentDocumentStatusMeta } from "../schemas/students-schemas";
import type { StudentDocumentsState } from "../hooks/use-student-documents";
import { StudentDocumentPreviewDialog } from "./student-document-preview-dialog";
import type { StudentDocumentChecklistItemDto } from "@/lib/api/types";
import styles from "./students.module.css";

function documentStatusTone(
  status: StudentDocumentChecklistItemDto["status"],
): "success" | "warning" | "error" | "neutral" {
  if (status === "Verified") return "success";
  if (status === "Rejected") return "error";
  if (status === "Uploaded" || status === "Pending") return "warning";
  return "neutral";
}

function DocumentStatusIcon({ status }: { status: StudentDocumentChecklistItemDto["status"] }) {
  if (status === "Verified") return <CircleCheck size={13} strokeWidth={2.2} aria-hidden="true" />;
  if (status === "Rejected") return <XCircle size={13} strokeWidth={2.2} aria-hidden="true" />;
  if (status === "Uploaded" || status === "Pending") {
    return <Clock size={13} strokeWidth={2.2} aria-hidden="true" />;
  }
  return <CircleMinus size={13} strokeWidth={2.2} aria-hidden="true" />;
}

export function StudentDocumentsPanel({ state: d }: { state: StudentDocumentsState }) {
  const checklist = d.checklist;
  const items = checklist?.items ?? [];
  const progressPercent =
    checklist && checklist.mandatoryTotal > 0
      ? Math.min(100, Math.round((checklist.mandatoryCompleted / checklist.mandatoryTotal) * 100))
      : 0;

  return (
    <section className={styles.tabSection} aria-label="Documentos de inscripción">
      <header className={styles.tabSectionHead}>
        <div>
          <h2 className={styles.profileCardTitle}>Documentos de inscripción</h2>
          <p className={styles.profileCardDesc}>
            {checklist
              ? `${checklist.mandatoryCompleted} de ${checklist.mandatoryTotal} obligatorios verificados`
              : "Requisitos documentales del expediente y la inscripción."}
          </p>
        </div>
        {checklist && checklist.mandatoryTotal > 0 && (
          <div className={styles.docProgressWrap}>
            <div
              className={styles.docProgressTrack}
              role="progressbar"
              aria-label="Progreso de documentos obligatorios"
              aria-valuenow={checklist.mandatoryCompleted}
              aria-valuemin={0}
              aria-valuemax={checklist.mandatoryTotal}
            >
              <div
                className={styles.docProgressFill}
                data-complete={progressPercent === 100 || undefined}
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <span className={styles.docProgressLabel}>{progressPercent} %</span>
          </div>
        )}
      </header>

      {d.problem && <ProblemAlert problem={d.problem} />}
      {d.preview.problem && <ProblemAlert problem={d.preview.problem} />}

      {d.loading ? (
        <div className={styles.profileCard}>
          <p className={styles.profileCardDesc}>Cargando requisitos documentales…</p>
        </div>
      ) : !items.length ? (
        <div className={styles.emptySurface}>
          <EmptyState
            variant="school"
            title="Sin requisitos documentales configurados"
            description="Cuando existan requisitos activos aparecerán aquí para subir y verificar archivos."
          />
        </div>
      ) : (
        <ul className={styles.cardList}>
          {items.map((item, index) => (
            <StudentDocumentRow key={item.requirementId} item={item} state={d} index={index} />
          ))}
        </ul>
      )}
      <StudentDocumentPreviewDialog preview={d.preview.preview} onClose={d.preview.close} />
    </section>
  );
}

function StudentDocumentRow({
  item,
  state: d,
  index,
}: {
  item: StudentDocumentChecklistItemDto;
  state: StudentDocumentsState;
  index: number;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const statusMeta = getStudentDocumentStatusMeta(item.status);
  const tone = documentStatusTone(item.status);
  const isBusy = d.busyRequirementId === item.requirementId || d.isPending;
  const isReviewingThis = d.reviewingItem?.item.requirementId === item.requirementId;
  const hasPreview = Boolean(item.submissionId && item.storedFileId);
  const hasAnyAction = hasPreview || d.canManage;

  return (
    <li
      className={styles.studentCard}
      data-inactive={item.status === "Waived" || undefined}
      style={{ animationDelay: `${Math.min(index, 8) * 25}ms` }}
    >
      <div className={styles.cardMain}>
        <div className={styles.cardTitleLine}>
          <h3 className={styles.cardName}>{item.displayName}</h3>
          {item.isMandatory && <span className={styles.cardCode}>· Obligatorio</span>}
        </div>

        <div className={styles.cardStatusLine}>
          <span className={styles.statusChip} data-tone={tone}>
            <DocumentStatusIcon status={item.status} />
            {statusMeta.label}
          </span>
          {item.description && <span className={styles.cardDetail}>· {item.description}</span>}
        </div>

        {(item.originalFileName || item.reviewNotes) && (
          <ul className={styles.chipRow} aria-label="Detalle del archivo">
            {item.originalFileName && (
              <li className={styles.infoChip} data-tone="section">
                <FileText size={12} aria-hidden="true" />
                {item.originalFileName}
                {item.sizeBytes ? ` (${Math.max(1, Math.round(item.sizeBytes / 1024))} KB)` : ""}
              </li>
            )}
            {item.reviewNotes && (
              <li className={styles.infoChip} data-tone={tone === "error" ? "error" : "muted"}>
                Observación: {item.reviewNotes}
              </li>
            )}
          </ul>
        )}
      </div>

      {hasAnyAction && (
        <div className={styles.cardSide}>
          {d.canManage && (
            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,image/jpeg,image/png"
              className="sr-only"
              aria-label={`Subir archivo para ${item.displayName}`}
              onChange={(event) => {
                const file = event.target.files?.[0] ?? null;
                event.target.value = "";
                d.handleUpload(item, file);
              }}
            />
          )}
          <div
            className={styles.cardActionGroup}
            role="group"
            aria-label={`Acciones para ${item.displayName}`}
          >
            {hasPreview && (
              <button
                type="button"
                className={styles.cardActionBtn}
                disabled={d.preview.loadingId === item.requirementId}
                onClick={() => void d.preview.open(item)}
                aria-label={`Ver documento: ${item.displayName}`}
              >
                {d.preview.loadingId === item.requirementId ? "Abriendo…" : "Ver documento"}
              </button>
            )}
            {d.canManage && (
              <>
                <button
                  type="button"
                  className={styles.cardActionBtn}
                  disabled={isBusy}
                  onClick={() => fileInputRef.current?.click()}
                >
                  {item.storedFileId ? "Reemplazar" : "Subir archivo"}
                </button>
                {item.storedFileId && item.status !== "Verified" && (
                  <button
                    type="button"
                    className={styles.cardActionBtn}
                    data-success="true"
                    disabled={isBusy}
                    onClick={() => d.verifyItem(item)}
                  >
                    Verificar
                  </button>
                )}
                {item.storedFileId && item.status !== "Rejected" && (
                  <button
                    type="button"
                    className={styles.cardActionBtn}
                    data-danger="true"
                    disabled={isBusy}
                    onClick={() => d.startReviewWithNotes(item, "Reject")}
                  >
                    Rechazar
                  </button>
                )}
                {item.status !== "Waived" && item.status !== "Verified" && (
                  <button
                    type="button"
                    className={styles.cardActionBtn}
                    disabled={isBusy}
                    onClick={() => d.startReviewWithNotes(item, "Waive")}
                  >
                    Exonerar
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {isReviewingThis && d.reviewingItem && (
        <div className={styles.docReviewBox}>
          <label htmlFor={`doc-review-${item.requirementId}`} className={styles.docReviewLabel}>
            {d.reviewingItem.decision === "Reject"
              ? "Motivo del rechazo *"
              : "Nota de exoneración / prórroga (opcional)"}
          </label>
          <input
            id={`doc-review-${item.requirementId}`}
            type="text"
            className={styles.docReviewInput}
            value={d.reviewNotes}
            onChange={(event) => d.setReviewNotes(event.target.value)}
            placeholder={
              d.reviewingItem.decision === "Reject"
                ? "Ej. Imagen borrosa o documento incompleto"
                : "Ej. Prórroga aprobada hasta fin de mes"
            }
            disabled={isBusy}
          />
          {d.reviewNotesError && (
            <p className={styles.docReviewError} role="alert">
              {d.reviewNotesError}
            </p>
          )}
          <div className={styles.docReviewActions}>
            <button
              type="button"
              className={styles.primaryAction}
              disabled={isBusy}
              onClick={d.confirmReviewWithNotes}
            >
              {d.reviewingItem.decision === "Reject"
                ? "Confirmar rechazo"
                : "Confirmar exoneración"}
            </button>
            <button
              type="button"
              className={styles.secondaryAction}
              disabled={isBusy}
              onClick={d.cancelReview}
            >
              Cancelar
            </button>
          </div>
        </div>
      )}
    </li>
  );
}

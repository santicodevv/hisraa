import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/shared/empty-state";
import { ProblemAlert } from "@/components/api/problem-alert";
import { getStudentDocumentStatusMeta } from "../schemas/students-schemas";
import type { StudentDocumentsState } from "../hooks/use-student-documents";
import { StudentDocumentPreviewDialog } from "./student-document-preview-dialog";
import type { StudentDocumentChecklistItemDto } from "@/lib/api/types";

export function StudentDocumentsPanel({ state: d }: { state: StudentDocumentsState }) {
  const checklist = d.checklist;
  const items = checklist?.items ?? [];
  const progressPercent =
    checklist && checklist.mandatoryTotal > 0
      ? Math.round((checklist.mandatoryCompleted / checklist.mandatoryTotal) * 100)
      : 0;

  return (
    <section
      className="bg-school-surface rounded-school-card space-y-5 p-6"
      aria-label="Documentos de inscripción"
    >
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-school-card">Documentos de inscripción</h2>
          <p className="text-school-small text-school-secondary mt-1">
            {checklist
              ? `${checklist.mandatoryCompleted} de ${checklist.mandatoryTotal} obligatorios verificados`
              : "Requisitos documentales del expediente y la inscripción."}
          </p>
        </div>
        {checklist && checklist.mandatoryTotal > 0 && (
          <div className="flex items-center gap-3">
            <progress
              value={checklist.mandatoryCompleted}
              max={checklist.mandatoryTotal}
              aria-label="Progreso de documentos obligatorios"
              className="h-2 w-28 overflow-hidden rounded-full"
            />
            <span className="text-school-label text-school-secondary font-medium">
              {progressPercent}%
            </span>
          </div>
        )}
      </header>

      {d.problem && <ProblemAlert problem={d.problem} />}
      {d.preview.problem && <ProblemAlert problem={d.preview.problem} />}

      {d.loading ? (
        <p className="text-school-small text-school-secondary">Cargando requisitos documentales…</p>
      ) : !items.length ? (
        <EmptyState
          variant="school"
          title="Sin requisitos documentales configurados"
          description="Cuando existan requisitos activos aparecerán aquí para subir y verificar archivos."
        />
      ) : (
        <ul className="divide-school-border divide-y">
          {items.map((item) => (
            <StudentDocumentRow key={item.requirementId} item={item} state={d} />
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
}: {
  item: StudentDocumentChecklistItemDto;
  state: StudentDocumentsState;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const statusMeta = getStudentDocumentStatusMeta(item.status);
  const isBusy = d.busyRequirementId === item.requirementId || d.isPending;
  const isReviewingThis = d.reviewingItem?.item.requirementId === item.requirementId;

  return (
    <li className="space-y-3 py-4 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-school-body font-semibold">{item.displayName}</h3>
            <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
            {item.isMandatory && <Badge variant="outline">Obligatorio</Badge>}
          </div>
          {item.description && (
            <p className="text-school-small text-school-secondary mt-1">{item.description}</p>
          )}
          {item.originalFileName && (
            <p className="text-school-label text-school-secondary mt-1">
              Archivo: {item.originalFileName}
              {item.sizeBytes ? ` (${Math.max(1, Math.round(item.sizeBytes / 1024))} KB)` : ""}
            </p>
          )}
          {item.reviewNotes && (
            <p className="text-school-label text-school-secondary mt-1">
              Observación: {item.reviewNotes}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {item.submissionId && item.storedFileId && (
            <Button
              size="sm"
              variant="outline"
              disabled={d.preview.loadingId === item.requirementId}
              onClick={() => void d.preview.open(item)}
              aria-label={`Ver documento: ${item.displayName}`}
            >
              {d.preview.loadingId === item.requirementId ? "Abriendo…" : "Ver documento"}
            </Button>
          )}
          {d.canManage && (
            <>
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
              <Button
                variant="outline"
                size="sm"
                disabled={isBusy}
                onClick={() => fileInputRef.current?.click()}
              >
                {item.storedFileId ? "Reemplazar" : "Subir archivo"}
              </Button>
              {item.storedFileId && item.status !== "Verified" && (
                <Button size="sm" disabled={isBusy} onClick={() => d.verifyItem(item)}>
                  Verificar
                </Button>
              )}
              {item.storedFileId && item.status !== "Rejected" && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={isBusy}
                  onClick={() => d.startReviewWithNotes(item, "Reject")}
                >
                  Rechazar
                </Button>
              )}
              {item.status !== "Waived" && item.status !== "Verified" && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={isBusy}
                  onClick={() => d.startReviewWithNotes(item, "Waive")}
                >
                  Exonerar
                </Button>
              )}
            </>
          )}
        </div>
      </div>

      {isReviewingThis && d.reviewingItem && (
        <div className="border-school-border space-y-2 rounded-md border p-3">
          <label
            htmlFor={`doc-review-${item.requirementId}`}
            className="text-school-label block font-medium"
          >
            {d.reviewingItem.decision === "Reject"
              ? "Motivo del rechazo *"
              : "Nota de exoneración / prórroga (opcional)"}
          </label>
          <Input
            id={`doc-review-${item.requirementId}`}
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
            <p className="text-school-label text-rose-700" role="alert">
              {d.reviewNotesError}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={isBusy} onClick={d.confirmReviewWithNotes}>
              {d.reviewingItem.decision === "Reject"
                ? "Confirmar rechazo"
                : "Confirmar exoneración"}
            </Button>
            <Button variant="outline" size="sm" disabled={isBusy} onClick={d.cancelReview}>
              Cancelar
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}

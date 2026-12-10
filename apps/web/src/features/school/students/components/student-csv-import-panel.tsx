"use client";

import { useId } from "react";
import { Download, Upload } from "lucide-react";
import { ProblemAlert } from "@/components/api/problem-alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { SchoolFormField } from "@/features/school/components/school-form-field";
import { SchoolSidePanel } from "@/features/school/components/school-side-panel";
import type { StudentCsvImportState } from "../hooks/use-student-csv-import";

const NO_SECTION_VALUE = "";

function formatRowStatus(status: string): {
  label: string;
  variant: "success" | "destructive" | "secondary";
} {
  const normalized = status.toLowerCase();
  if (normalized === "valid" || normalized === "imported" || normalized === "ok") {
    return { label: "Válida", variant: "success" };
  }
  if (normalized === "error" || normalized === "invalid" || normalized === "failed") {
    return { label: "Error", variant: "destructive" };
  }
  return { label: status, variant: "secondary" };
}

export function StudentCsvImportPanel({ state: s }: { state: StudentCsvImportState }) {
  const fileInputId = useId();
  const sectionSelectId = useId();

  const sectionOptions = [
    { value: NO_SECTION_VALUE, label: "Sin matricular automáticamente" },
    ...s.availableSections.map((section) => ({
      value: section.sectionId,
      label: `${section.gradeLevelName} ${section.sectionCode} · ${section.academicYearCode} (${section.availableSeats} cupos)`,
    })),
  ];

  const validCount = s.preview?.validCount ?? 0;
  const submitLabel =
    validCount === 1
      ? "Importar 1 estudiante"
      : validCount > 1
        ? `Importar ${validCount} estudiantes`
        : "Importar estudiantes";

  return (
    <SchoolSidePanel
      title="Importar estudiantes desde CSV"
      subtitle="Carga un archivo CSV con los expedientes estudiantiles y valida antes de guardar."
      busy={s.submitting}
      submitDisabled={s.busy || validCount === 0}
      submitLabel={submitLabel}
      onClose={s.closePanel}
      onSubmit={(event) => {
        event.preventDefault();
        void s.handleImport();
      }}
    >
      <div className="space-y-5">
        <div className="border-school-border bg-school-app flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4">
          <div className="min-w-0 flex-1">
            <p className="text-school-small text-school-ink font-semibold">Plantilla oficial CSV</p>
            <p className="text-school-label text-school-secondary mt-0.5">
              Descarga el archivo base con las columnas esperadas y una fila de ejemplo.
            </p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={s.downloadTemplate}>
            <Download aria-hidden="true" />
            Descargar plantilla CSV
          </Button>
        </div>

        <SchoolFormField id={fileInputId} label="Archivo CSV *" error={s.parseError ?? undefined}>
          <div className="border-school-border bg-school-surface flex flex-col gap-2 rounded-xl border border-dashed p-4">
            <label
              htmlFor={fileInputId}
              className="text-school-small text-school-ink inline-flex cursor-pointer items-center gap-2 font-medium"
            >
              <Upload className="size-4 shrink-0" aria-hidden="true" />
              <span>{s.fileName ?? "Seleccionar archivo .csv"}</span>
            </label>
            <input
              id={fileInputId}
              type="file"
              accept=".csv,text/csv"
              disabled={s.submitting}
              onChange={(event) => {
                const file = event.target.files?.[0] ?? null;
                void s.handleFileChange(file);
              }}
              className="text-school-label text-school-secondary file:border-school-border file:bg-school-subtle file:text-school-ink file:mr-3 file:rounded-lg file:border file:px-3 file:py-1.5 file:text-xs file:font-semibold"
            />
          </div>
        </SchoolFormField>

        <SchoolFormField
          id={sectionSelectId}
          label="Matricular automáticamente en sección (opcional)"
          hint="Si eliges una sección abierta, los estudiantes válidos quedarán matriculados al importarse."
        >
          <Select
            id={sectionSelectId}
            aria-label="Sección para matricular en lote"
            options={sectionOptions}
            value={s.sectionId}
            onValueChange={s.handleSectionChange}
            disabled={s.submitting}
          />
        </SchoolFormField>

        {s.problem && <ProblemAlert problem={s.problem} />}

        {s.validating && (
          <p role="status" className="text-school-small text-school-secondary">
            Validando filas del archivo CSV…
          </p>
        )}

        {s.preview && (
          <section className="space-y-3" aria-label="Resumen de vista previa">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary">Total: {s.preview.totalRows}</Badge>
              <Badge variant="success">Válidas: {s.preview.validCount}</Badge>
              <Badge variant={s.preview.errorCount > 0 ? "destructive" : "secondary"}>
                Con errores: {s.preview.errorCount}
              </Badge>
            </div>

            <div className="border-school-border max-h-72 overflow-auto rounded-xl border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Fila</TableHead>
                    <TableHead>Código</TableHead>
                    <TableHead>Estudiante</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead>Detalle</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {s.preview.rows.map((row) => {
                    const statusBadge = formatRowStatus(row.status);
                    return (
                      <TableRow key={`${row.rowNumber}-${row.studentCode}`}>
                        <TableCell>{row.rowNumber}</TableCell>
                        <TableCell className="font-mono text-xs">
                          {row.studentCode || "—"}
                        </TableCell>
                        <TableCell>{row.fullName || "—"}</TableCell>
                        <TableCell>
                          <Badge variant={statusBadge.variant}>{statusBadge.label}</Badge>
                        </TableCell>
                        <TableCell className="text-school-label text-school-secondary">
                          {row.message ?? "Lista para importar"}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </section>
        )}
      </div>
    </SchoolSidePanel>
  );
}

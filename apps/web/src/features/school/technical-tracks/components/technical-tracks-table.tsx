"use client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { TechnicalTrackDto } from "../schemas/technical-track-schemas";
import {
  formatCapacity,
  formatTrackStatus,
  summarizeOccupancy,
  summarizePlans,
} from "../schemas/technical-track-view";

export function TechnicalTracksTable({
  rows,
  canManage,
  onEdit,
  onPlan,
}: {
  rows: readonly TechnicalTrackDto[];
  canManage: boolean;
  onEdit: (track: TechnicalTrackDto) => void;
  onPlan: (track: TechnicalTrackDto) => void;
}) {
  return (
    <div className="animate-fade-in-up overflow-x-auto">
      {/* Columnas compactas: la tabla cabe sin barra horizontal en una laptop. */}
      <Table className="[&_td]:px-3! [&_th]:px-3!">
        <TableHeader className="school:bg-school-surface school:border-t-0">
          <TableRow>
            <TableHead>Técnica</TableHead>
            <TableHead>Cupo</TableHead>
            <TableHead>Estado</TableHead>
            <TableHead>Plan por grado</TableHead>
            <TableHead>Ocupación</TableHead>
            <TableHead>
              <span className="sr-only">Acciones de la técnica</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((track) => (
            <TableRow key={track.id}>
              <TableCell>
                <span className="grid gap-0.5">
                  <span className="font-semibold">{track.name}</span>
                  <span className="text-school-label text-school-secondary">{track.code}</span>
                </span>
              </TableCell>
              <TableCell className="whitespace-nowrap">{formatCapacity(track.capacity)}</TableCell>
              <TableCell>
                <Badge variant={track.isActive ? "success" : "secondary"}>
                  {formatTrackStatus(track.isActive)}
                </Badge>
              </TableCell>
              <TableCell>
                {track.plans.length === 0 ? (
                  <span className="text-[#94a3b8]">Sin grados</span>
                ) : (
                  <ul className="m-0 grid list-none gap-0.5 p-0 text-sm whitespace-nowrap">
                    {summarizePlans(track.plans).map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                )}
              </TableCell>
              <TableCell>
                <ul className="m-0 grid list-none gap-0.5 p-0 text-sm whitespace-nowrap tabular-nums">
                  {summarizeOccupancy(track.plans, track.capacity).map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </TableCell>
              <TableCell>
                <div className="flex items-center justify-end gap-2">
                  {canManage && (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        aria-label={`Plan de ${track.name}`}
                        onClick={() => onPlan(track)}
                      >
                        Plan
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        aria-label={`Editar técnica ${track.name}`}
                        onClick={() => onEdit(track)}
                      >
                        Editar
                      </Button>
                    </>
                  )}
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

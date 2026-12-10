"use client";

import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ProblemAlert } from "@/components/api/problem-alert";
import { SchoolPagination } from "../../components/school-pagination";
import { useAttendanceSummary } from "../hooks/use-attendance-summary";
import styles from "./attendance.module.css";

export function AttendanceSummary({
  teacherAssignmentId,
  initialDate,
  today,
}: {
  teacherAssignmentId: string;
  initialDate: string;
  today: string;
}) {
  const s = useAttendanceSummary(teacherAssignmentId, initialDate);
  return (
    <section
      className={`${styles.surface} space-y-5 p-6`}
      aria-label="Resumen de asistencia por fechas"
      aria-busy={s.loading}
    >
      <div>
        <h2 className="text-school-card font-semibold">Resumen por fechas</h2>
        <p className="text-school-small text-school-secondary mt-2">
          Consulta los registros de esta materia. Una fecha sin registro no cuenta como ausencia.
        </p>
      </div>
      <form
        className="flex flex-wrap items-end gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void s.load();
        }}
      >
        <div className="space-y-2">
          <label
            htmlFor="attendance-summary-start"
            className="text-school-label text-school-secondary block"
          >
            Desde
          </label>
          <DatePicker
            id="attendance-summary-start"
            aria-label="Inicio del resumen de asistencia"
            value={s.startDate}
            max={today}
            allowClear={false}
            onValueChange={(value) => s.changeRange("start", value)}
          />
        </div>
        <div className="space-y-2">
          <label
            htmlFor="attendance-summary-end"
            className="text-school-label text-school-secondary block"
          >
            Hasta
          </label>
          <DatePicker
            id="attendance-summary-end"
            aria-label="Fin del resumen de asistencia"
            value={s.endDate}
            min={s.startDate}
            max={today}
            allowClear={false}
            onValueChange={(value) => s.changeRange("end", value)}
          />
        </div>
        <Button variant="outline" type="submit" disabled={s.loading}>
          {s.loading ? "Consultando…" : "Consultar resumen"}
        </Button>
      </form>
      {s.problem && <ProblemAlert problem={s.problem} />}
      {s.summary && (
        <>
          <p className="text-school-small text-school-secondary" role="status">
            {s.summary.metrics.recordedCount} registros en {s.summary.metrics.recordedDatesCount}{" "}
            fechas · {s.summary.metrics.studentCount} estudiantes
          </p>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Estudiante</TableHead>
                <TableHead>Presentes</TableHead>
                <TableHead>Ausencias</TableHead>
                <TableHead>Tardanzas</TableHead>
                <TableHead>Excusas</TableHead>
                <TableHead>Total registrado</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {s.list.rows.map((student) => (
                <TableRow key={student.enrollmentId}>
                  <TableCell>
                    <span className="font-semibold">{student.studentFullName}</span>
                    <span className="text-school-label text-school-secondary block">
                      {student.studentCode}
                    </span>
                  </TableCell>
                  <TableCell>{student.presentCount}</TableCell>
                  <TableCell>{student.absentCount}</TableCell>
                  <TableCell>{student.lateCount}</TableCell>
                  <TableCell>{student.excusedCount}</TableCell>
                  <TableCell>{student.recordedCount}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {s.list.pages > 1 && <SchoolPagination variant="school" {...s.list} onPage={s.setPage} />}
          {s.summary.metrics.recordedCount === 0 && (
            <p className="text-school-small text-school-secondary">
              No hay asistencias registradas en este rango.
            </p>
          )}
        </>
      )}
    </section>
  );
}

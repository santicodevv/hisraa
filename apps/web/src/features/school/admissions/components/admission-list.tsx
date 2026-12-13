import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EmptyState } from "@/components/shared/empty-state";
import { StudentIcon } from "../../students/components/student-icon";
import {
  ADMISSION_STATUS_FILTER_OPTIONS,
  ADMISSION_STATUS_META,
} from "../schemas/admission-schemas";
import type { AdmissionsWorkspaceState } from "../hooks/use-admissions-workspace";
import styles from "./admissions.module.css";

function contactOf(guardianPhone?: string | null, guardianEmail?: string | null) {
  return [guardianPhone, guardianEmail].filter(Boolean).join(" · ");
}

export function AdmissionList({ state: s }: { state: AdmissionsWorkspaceState }) {
  return (
    <section className={styles.directory} aria-label="Solicitudes de inscripción">
      <div className={styles.filters}>
        <SegmentedControl
          name="admission-status"
          label="Filtrar por estado"
          options={ADMISSION_STATUS_FILTER_OPTIONS}
          value={s.statusFilter}
          onValueChange={(value) => s.setStatusFilter(value as typeof s.statusFilter)}
        />
        <div className={styles.search}>
          <span className={styles.searchIcon}>
            <StudentIcon name="search" />
          </span>
          <Input
            aria-label="Buscar solicitudes"
            placeholder="Buscar estudiante o tutor"
            value={s.query}
            onChange={(event) => s.setQuery(event.target.value)}
          />
        </div>
      </div>
      {!s.filtered.length ? (
        <EmptyState
          variant="school"
          className="animate-fade-in-up flex-1"
          icon={<StudentIcon name="empty-students" />}
          title={
            s.admissions.length ? "Sin solicitudes coincidentes" : "Todavía no hay solicitudes"
          }
          description={
            s.admissions.length
              ? "Prueba otro estado o cambia la búsqueda."
              : "Registra la primera solicitud de un estudiante nuevo."
          }
          action={
            s.canManage && !s.admissions.length ? (
              <Button onClick={s.openCreate}>
                <StudentIcon name="plus" />
                Nueva solicitud
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Table className={styles.table}>
          <TableHeader className="school:bg-school-surface school:border-t-0">
            <TableRow>
              <TableHead>Estudiante</TableHead>
              <TableHead>Grado y año</TableHead>
              <TableHead>Tutor</TableHead>
              <TableHead>Procedencia</TableHead>
              <TableHead>Documentos</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead>
                <span className="sr-only">Acciones</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {s.filtered.map((item, index) => {
              const meta = ADMISSION_STATUS_META[item.status];
              const docs = s.progressFor(item);
              const pending = item.status === "Pending";
              return (
                <TableRow
                  key={item.id}
                  className={`${styles.row} ${styles.rowEnter}`}
                  style={{ animationDelay: `${Math.min(index, 8) * 30}ms` }}
                >
                  <TableCell>
                    {item.status === "Accepted" && item.studentId ? (
                      <Link className={styles.studentLink} href={`/students/${item.studentId}`}>
                        {item.fullName}
                      </Link>
                    ) : (
                      <span className={styles.name}>{item.fullName}</span>
                    )}
                    <p className={styles.meta}>
                      {item.studentCode
                        ? `Expediente ${item.studentCode}`
                        : item.birthDate.slice(0, 10)}
                    </p>
                  </TableCell>
                  <TableCell>
                    <span className={styles.name}>{item.requestedGradeLevelName}</span>
                    <p className={styles.meta}>{item.academicYearCode}</p>
                  </TableCell>
                  <TableCell>
                    <span className={styles.name}>{item.guardianFullName}</span>
                    <p className={styles.meta}>
                      {item.guardianRelationship}
                      {contactOf(item.guardianPhoneNumber, item.guardianEmail)
                        ? ` · ${contactOf(item.guardianPhoneNumber, item.guardianEmail)}`
                        : ""}
                    </p>
                  </TableCell>
                  <TableCell>{item.previousSchoolName || "—"}</TableCell>
                  <TableCell>
                    <span>
                      {docs.received} de {docs.total} recibidos
                    </span>
                    {docs.missingMandatory.length > 0 && (
                      <p
                        className={`${styles.meta} ${styles.missing}`}
                        title={docs.missingMandatory.join(", ")}
                      >
                        Faltan {docs.missingMandatory.length} obligatorios
                      </p>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge variant={meta.variant}>{meta.label}</Badge>
                    {item.status === "Rejected" && item.decisionReason && (
                      <p className={styles.decision} title={item.decisionReason}>
                        {item.decisionReason.length > 40
                          ? item.decisionReason.slice(0, 40) + "…"
                          : item.decisionReason}
                      </p>
                    )}
                  </TableCell>
                  <TableCell>
                    {pending && s.canManage ? (
                      <div className={styles.actions}>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={s.isPending}
                          aria-label={`Editar solicitud de ${item.fullName}`}
                          onClick={() => s.openEdit(item)}
                        >
                          Editar
                        </Button>
                        <Button
                          size="sm"
                          disabled={s.isPending}
                          aria-label={`Aceptar solicitud de ${item.fullName}`}
                          onClick={() => s.openAccept(item)}
                        >
                          Aceptar
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={s.isPending}
                          aria-label={`Rechazar solicitud de ${item.fullName}`}
                          onClick={() => s.openReject(item)}
                        >
                          Rechazar
                        </Button>
                      </div>
                    ) : null}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </section>
  );
}

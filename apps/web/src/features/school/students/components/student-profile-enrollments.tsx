import { Award, CircleCheck, CircleMinus, Plus } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import {
  getAdmissionTypeLabel,
  getEnrollmentStatusMeta,
  getScholarshipStatusLabel,
} from "../schemas/students-schemas";
import type { ReturnTypeOfStudents } from "../hooks/use-students-workspace";
import { useTechnicalWritable } from "../../modules/technical-module-context";
import { EnrollmentTechnicalTrack } from "./enrollment-technical-track";
import styles from "./students.module.css";

export function StudentProfileEnrollments({
  state: s,
  canManage,
}: {
  state: ReturnTypeOfStudents;
  canManage: boolean;
}) {
  const technicalWritable = useTechnicalWritable();
  const student = s.selectedStudent;
  if (!student) return null;

  if (!s.enrollmentsAvailable) {
    return (
      <div className={styles.emptySurface}>
        <EmptyState
          variant="school"
          title={
            s.canReadEnrollments
              ? "Información de matrículas no disponible"
              : "Sin permiso para consultar matrículas"
          }
        />
      </div>
    );
  }

  const rows = s.enrollmentsOverview.enrollments.filter((item) => item.studentId === student.id);

  return (
    <section aria-label="Matrículas del estudiante" className={styles.tabSection}>
      <header className={styles.tabSectionHead}>
        <div>
          <h2 className={styles.profileCardTitle}>Historial de matrículas</h2>
          <p className={styles.profileCardDesc}>
            Inscripciones por año escolar, grado y sección asignada.
          </p>
        </div>
        {canManage && student.isActive && (
          <button
            type="button"
            className={styles.primaryAction}
            disabled={s.isPending}
            onClick={() => s.toggleDrawer("enroll")}
          >
            <Plus size={16} aria-hidden="true" />
            Matricular estudiante
          </button>
        )}
      </header>

      {rows.length ? (
        <ul className={styles.cardList}>
          {rows.map((item, index) => {
            const isActive = item.status === "Active";
            const statusLabel = getEnrollmentStatusMeta(item.status).shortLabel;
            return (
              <li
                key={item.id}
                className={styles.studentCard}
                data-inactive={!isActive}
                style={{ animationDelay: `${Math.min(index, 8) * 25}ms` }}
              >
                <div className={styles.cardMain}>
                  <div className={styles.cardTitleLine}>
                    <strong className={styles.cardName}>
                      {item.gradeLevelName} {item.sectionCode}
                    </strong>
                    <span className={styles.cardCode}>· Año {item.academicYearCode}</span>
                  </div>

                  <div className={styles.cardStatusLine}>
                    <span
                      className={styles.statusChip}
                      data-tone={isActive ? "success" : "neutral"}
                    >
                      {isActive ? (
                        <CircleCheck size={13} strokeWidth={2.2} aria-hidden="true" />
                      ) : (
                        <CircleMinus size={13} strokeWidth={2.2} aria-hidden="true" />
                      )}
                      {statusLabel}
                    </span>
                    {item.admissionType && (
                      <span className={styles.cardDetail}>
                        · {getAdmissionTypeLabel(item.admissionType)}
                      </span>
                    )}
                  </div>

                  <EnrollmentTechnicalTrack
                    enrollment={item}
                    gradeLevelId={
                      s.enrollmentsOverview.sectionCapacities.find(
                        (section) => section.sectionId === item.sectionId,
                      )?.gradeLevelId ?? null
                    }
                    canEdit={canManage && technicalWritable}
                    csrfToken={s.csrfToken}
                    onChanged={s.refreshAll}
                  />

                  {item.scholarshipStatus && item.scholarshipStatus !== "None" && (
                    <ul className={styles.chipRow} aria-label="Detalles de matrícula">
                      <li className={styles.infoChip} data-tone="section">
                        <Award size={12} aria-hidden="true" />
                        Beca {getScholarshipStatusLabel(item.scholarshipStatus).toLowerCase()}
                      </li>
                    </ul>
                  )}
                </div>

                {canManage && isActive && (
                  <div className={styles.cardSide}>
                    <div
                      className={styles.cardActionGroup}
                      role="group"
                      aria-label={`Acciones de matrícula ${item.academicYearCode}`}
                    >
                      <button
                        type="button"
                        className={styles.cardActionBtn}
                        disabled={s.isPending}
                        onClick={() => s.openTransferForEnrollment(item)}
                      >
                        Trasladar
                      </button>
                      <button
                        type="button"
                        className={styles.cardActionBtn}
                        data-danger="true"
                        disabled={s.isPending}
                        onClick={() => s.handleWithdrawEnrollment(item.id, item.studentFullName)}
                      >
                        Retirar
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <div className={styles.emptySurface}>
          <EmptyState
            variant="school"
            title="Sin matrículas registradas"
            description="La matrícula vincula este expediente a una sección y un año escolar."
          />
        </div>
      )}
    </section>
  );
}

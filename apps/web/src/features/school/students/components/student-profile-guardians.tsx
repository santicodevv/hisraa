import { BookOpenCheck, Car, CircleDollarSign, Plus, UserPlus } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import type { ReturnTypeOfStudents } from "../hooks/use-students-workspace";
import type { GuardianDocumentsState } from "../hooks/use-guardian-documents";
import styles from "./students.module.css";

export function StudentProfileGuardians({
  state: s,
  canManage,
  documents,
}: {
  state: ReturnTypeOfStudents;
  canManage: boolean;
  documents?: GuardianDocumentsState;
}) {
  const student = s.selectedStudent;
  if (!student) return null;

  return (
    <section aria-label="Responsables del estudiante" className={styles.tabSection}>
      <header className={styles.tabSectionHead}>
        <div>
          <h2 className={styles.profileCardTitle}>Responsables vinculados</h2>
          <p className={styles.profileCardDesc}>
            Padres, madres o tutores con autorización sobre este expediente.
          </p>
        </div>
        {canManage && (
          <div className={styles.headerActions}>
            <button
              type="button"
              className={styles.secondaryAction}
              disabled={s.isPending}
              onClick={() => s.toggleDrawer("guardian")}
            >
              <UserPlus size={15} aria-hidden="true" />
              Nuevo responsable
            </button>
            <button
              id={s.linkGuardianButtonId}
              type="button"
              className={styles.primaryAction}
              disabled={s.isPending}
              onClick={() => s.toggleDrawer("link-guardian")}
            >
              <Plus size={16} aria-hidden="true" />
              Vincular responsable
            </button>
          </div>
        )}
      </header>

      {student.guardians.length ? (
        <ul className={styles.cardList}>
          {student.guardians.map((g, index) => {
            const contactLine = [
              g.phoneNumber || null,
              g.email || null,
              g.nationalIdNumber ? `Cédula ${g.nationalIdNumber}` : null,
            ]
              .filter(Boolean)
              .join(" · ");

            const hasActions = Boolean(documents?.canRead || canManage);

            return (
              <li
                key={g.linkId}
                className={styles.studentCard}
                style={{ animationDelay: `${Math.min(index, 8) * 25}ms` }}
              >
                <div className={styles.cardMain}>
                  <div className={styles.cardTitleLine}>
                    <h3 className={styles.cardName}>{g.fullName}</h3>
                    <span className={styles.cardCode}>· {g.relationshipType}</span>
                  </div>

                  {contactLine && <p className={styles.cardDetail}>{contactLine}</p>}

                  {(g.hasAcademicAccess ||
                    g.hasFinancialResponsibility ||
                    g.hasPickupAuthorization) && (
                    <ul className={styles.chipRow} aria-label="Autorizaciones">
                      {g.hasAcademicAccess && (
                        <li className={styles.infoChip} data-tone="section">
                          <BookOpenCheck size={12} aria-hidden="true" />
                          Acceso académico
                        </li>
                      )}
                      {g.hasFinancialResponsibility && (
                        <li className={styles.infoChip} data-tone="success">
                          <CircleDollarSign size={12} aria-hidden="true" />
                          Responsabilidad financiera
                        </li>
                      )}
                      {g.hasPickupAuthorization && (
                        <li className={styles.infoChip} data-tone="warning">
                          <Car size={12} aria-hidden="true" />
                          Recogida autorizada
                        </li>
                      )}
                    </ul>
                  )}
                </div>

                {hasActions && (
                  <div className={styles.cardSide}>
                    <div
                      className={styles.cardActionGroup}
                      role="group"
                      aria-label={`Acciones para ${g.fullName}`}
                    >
                      {documents?.canRead && (
                        <button
                          type="button"
                          className={styles.cardActionBtn}
                          disabled={s.isPending}
                          aria-label={`Ver documentos de ${g.fullName}`}
                          onClick={() => documents.open(g.guardianId, g.fullName)}
                        >
                          Documentos
                        </button>
                      )}
                      {canManage && (
                        <button
                          type="button"
                          className={styles.cardActionBtn}
                          data-danger="true"
                          disabled={s.isPending}
                          aria-label={`Desvincular a ${g.fullName}`}
                          onClick={() =>
                            s.handleUnlinkGuardian(student.id, g.guardianId, g.fullName)
                          }
                        >
                          Desvincular
                        </button>
                      )}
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
            title="Sin responsables vinculados"
            description="Vincula un responsable registrado al expediente."
          />
        </div>
      )}
    </section>
  );
}

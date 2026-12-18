import { GraduationCap, IdCard, Users } from "lucide-react";
import type { StudentDto } from "@/lib/api/types";
import { formatStudentDate } from "../schemas/student-directory";
import { getBiologicalSexLabel } from "../schemas/students-schemas";
import styles from "./students.module.css";

interface SummaryField {
  label: string;
  value: string;
  missing?: boolean;
  wide?: boolean;
}

export function StudentProfileSummary({ student }: { student: StudentDto }) {
  const addressParts = [
    student.streetAddress,
    student.sector,
    student.municipality,
    student.province,
  ].filter(Boolean);
  const activeEnrollment =
    student.latestEnrollment?.status === "Active" ? student.latestEnrollment : null;

  const personalFields: SummaryField[] = [
    { label: "Nombre completo", value: student.fullName },
    { label: "Código de expediente", value: student.studentCode },
    { label: "Fecha de nacimiento", value: formatStudentDate(student.birthDate) },
    { label: "Sexo", value: getBiologicalSexLabel(student.sex) },
    { label: "Nacionalidad", value: student.nationality || "Dominicana" },
    {
      label: "Lugar de nacimiento",
      value: student.birthPlace || "No registrado",
      missing: !student.birthPlace,
    },
    {
      label: "Cédula / NUI",
      value: student.nationalIdNumber || "No registrado",
      missing: !student.nationalIdNumber,
    },
    {
      label: "Acta de nacimiento",
      value: student.birthCertificateReference || "No registrado",
      missing: !student.birthCertificateReference,
    },
    {
      label: "Identificador SIGERD",
      value: student.sigerdExternalId || "No registrado",
      missing: !student.sigerdExternalId,
    },
    {
      label: "Dirección residencial",
      value: addressParts.length ? addressParts.join(", ") : "No registrada",
      missing: addressParts.length === 0,
      wide: true,
    },
  ];

  return (
    <div className={styles.summaryLayout}>
      <section className={styles.profileCard} aria-label="Resumen del estudiante">
        <header className={styles.profileCardHead}>
          <div className={styles.profileCardTitleGroup}>
            <span className={styles.profileCardIcon} aria-hidden="true">
              <IdCard size={16} />
            </span>
            <div>
              <h2 className={styles.profileCardTitle}>Identificación y datos personales</h2>
              <p className={styles.profileCardDesc}>Información permanente del expediente.</p>
            </div>
          </div>
        </header>
        <dl className={styles.detailGrid}>
          {personalFields.map(({ label, value, missing, wide }) => (
            <div key={label} className={wide ? styles.detailItemWide : styles.detailItem}>
              <dt>{label}</dt>
              <dd data-missing={missing || undefined}>{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <aside className={styles.profileSideStack} aria-label="Situación escolar">
        <section className={styles.profileCard}>
          <header className={styles.profileCardHead}>
            <div className={styles.profileCardTitleGroup}>
              <span className={styles.profileCardIcon} aria-hidden="true">
                <GraduationCap size={16} />
              </span>
              <div>
                <h2 className={styles.profileCardTitle}>Situación académica</h2>
                <p className={styles.profileCardDesc}>Inscripción vigente y vínculos.</p>
              </div>
            </div>
          </header>

          <div className={styles.statusBlockList}>
            <div className={styles.statusBlock}>
              <span className={styles.statusBlockLabel}>Matrícula actual</span>
              {activeEnrollment ? (
                <div className={styles.statusBlockValueRow}>
                  <span className={styles.enrollmentPill}>
                    {activeEnrollment.gradeLevelName} · {activeEnrollment.sectionCode}
                  </span>
                  <span className={styles.statusBlockHint}>
                    Año {activeEnrollment.academicYearCode}
                  </span>
                </div>
              ) : (
                <span className={styles.statusBlockEmpty}>Sin matrícula vigente</span>
              )}
            </div>

            <div className={styles.statusBlock}>
              <span className={styles.statusBlockLabel}>Responsables vinculados</span>
              <div className={styles.statusBlockValueRow}>
                <Users size={15} className={styles.inlineBlueIcon} aria-hidden="true" />
                <strong className={styles.statusBlockCount}>{student.guardians.length}</strong>
                <span className={styles.statusBlockHint}>
                  {student.guardians.length === 1 ? "responsable" : "responsables"}
                </span>
              </div>
            </div>
          </div>

          <p className={styles.profileNote}>
            El expediente se conserva a través de los años. La matrícula lo vincula con una sección
            y un año escolar.
          </p>
        </section>
      </aside>
    </div>
  );
}

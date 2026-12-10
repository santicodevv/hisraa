import type { StudentDto } from "@/lib/api/types";
import { formatStudentDate } from "../schemas/student-directory";
import { getBiologicalSexLabel } from "../schemas/students-schemas";
import styles from "./students.module.css";

export function StudentProfileSummary({ student }: { student: StudentDto }) {
  const addressParts = [
    student.streetAddress,
    student.sector,
    student.municipality,
    student.province,
  ].filter(Boolean);

  const items = [
    ["Nombre completo", student.fullName],
    ["Código de expediente", student.studentCode],
    ["Fecha de nacimiento", formatStudentDate(student.birthDate)],
    ["Identificador SIGERD", student.sigerdExternalId || "No registrado"],
    ["Sexo", getBiologicalSexLabel(student.sex)],
    ["Nacionalidad", student.nationality || "Dominicana"],
    ["Lugar de nacimiento", student.birthPlace || "No registrado"],
    ["Cédula / NUI", student.nationalIdNumber || "No registrado"],
    ["Acta de nacimiento", student.birthCertificateReference || "No registrado"],
    ["Dirección residencial", addressParts.length ? addressParts.join(", ") : "No registrada"],
    [
      "Situación académica",
      student.latestEnrollment?.status === "Active"
        ? student.latestEnrollment.gradeLevelName + " · " + student.latestEnrollment.sectionCode
        : "Sin matrícula vigente",
    ],
    ["Responsables vinculados", String(student.guardians.length)],
  ];
  return (
    <section className={styles.summary} aria-label="Resumen del estudiante">
      <dl>
        {items.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <p className={styles.note}>
        El expediente se conserva a través de los años. La matrícula lo vincula con una sección y un
        año escolar.
      </p>
    </section>
  );
}

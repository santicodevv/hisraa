import type { ReactNode } from "react";
import { Check, Clock3 } from "lucide-react";
import { AttendanceDemo } from "./attendance-demo";
import styles from "./year-stages.module.css";

const DOCUMENTS = [
  { name: "Acta de nacimiento", isReceived: true },
  { name: "Récord de notas", isReceived: true },
  { name: "Certificado médico", isReceived: false },
];
const PERIODS = [
  { name: "P1", status: "Publicado", level: 2 },
  { name: "P2", status: "Publicado", level: 2 },
  { name: "P3", status: "En borrador", level: 1 },
  { name: "P4", status: "Se abre después de P3", level: 0 },
];
const SEATS = 30;
const TAKEN_SEATS = 27;

interface Stage {
  title: string;
  text: string;
  sample: ReactNode;
}

const STAGES: Stage[] = [
  {
    title: "Inscripción",
    text: "Registra la solicitud del estudiante con su responsable y los documentos que pide tu colegio. Los hermanos comparten el mismo responsable.",
    sample: (
      <ul className={styles.documents}>
        {DOCUMENTS.map(({ name, isReceived }) => (
          <li key={name} data-received={isReceived}>
            {isReceived ? <Check aria-hidden /> : <Clock3 aria-hidden />}
            <span>{name}</span>
            <b>{isReceived ? "Entregado" : "Pendiente"}</b>
          </li>
        ))}
      </ul>
    ),
  },
  {
    title: "Cursos y docentes",
    text: "Arma cada sección con su tanda, su tutor y sus cupos. Luego indica quién da cada materia.",
    sample: (
      <div className={styles.course}>
        <p>
          <strong>1.º de Secundaria A</strong>
          <span>
            {TAKEN_SEATS} de {SEATS} cupos
          </span>
        </p>
        <div className={styles.seats} aria-hidden>
          {Array.from({ length: SEATS }, (_, seat) => (
            <i key={seat} data-taken={seat < TAKEN_SEATS} />
          ))}
        </div>
      </div>
    ),
  },
  {
    title: "Asistencia",
    text: "El docente abre su curso, elige la fecha y pasa lista desde la computadora, la tableta o el celular.",
    sample: <AttendanceDemo />,
  },
  {
    title: "Calificaciones",
    text: "Las notas se guardan en borrador y se publican por período, en orden. Una nota publicada solo cambia con una corrección que queda registrada.",
    sample: (
      <ol className={styles.periods}>
        {PERIODS.map(({ name, status, level }) => (
          <li key={name} data-level={level}>
            <strong>{name}</strong>
            <span>{status}</span>
          </li>
        ))}
      </ol>
    ),
  },
  {
    title: "Boletín y cierre",
    text: "Imprime el boletín de un estudiante o de la sección completa en cada período. Al final, el tutor aprueba el boletín y decide la promoción.",
    sample: (
      <svg className={styles.papers} viewBox="0 0 240 160" aria-hidden>
        <rect x="26" y="22" width="180" height="124" transform="rotate(-8 116 84)" fill="#bfdbfe" />
        <rect x="28" y="20" width="180" height="124" transform="rotate(-2 118 82)" fill="#dbeafe" />
        <g transform="rotate(4 122 82)">
          <rect x="32" y="20" width="180" height="124" fill="#ffffff" />
          <path d="M44 34h64" strokeWidth="4" />
          <path d="M44 48h156v84H44zM44 62h156M44 76h156M44 90h156M44 104h156M44 118h156M110 48v84M128 48v84M146 48v84M164 48v84M182 48v84" />
        </g>
      </svg>
    ),
  },
];

export function YearStages() {
  return (
    <ol className={styles.stages}>
      {STAGES.map(({ title, text, sample }) => (
        <li key={title} className={styles.stage}>
          <h3>{title}</h3>
          <p className={styles.text}>{text}</p>
          <div className={styles.sample}>{sample}</div>
        </li>
      ))}
    </ol>
  );
}

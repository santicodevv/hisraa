import { ArrowRight, CalendarCheck, MessageSquareText, Pencil, Printer, Users } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { institutionLogoUrl } from "@/features/school/api/school-api";
import type { InstitutionProfileDto } from "@/lib/api/types";
import { studentInitials } from "../../students/schemas/student-directory";
import styles from "./settings.module.css";

const RULES = [
  {
    icon: CalendarCheck,
    title: "Por período",
    text: "El boletín de P1, P2, P3 o P4 está listo cuando todas las materias del estudiante publicaron ese período.",
  },
  {
    icon: Printer,
    title: "Boletín final",
    text: "Necesita los cuatro períodos y la aprobación del tutor de la sección.",
  },
  {
    icon: MessageSquareText,
    title: "Observación del tutor",
    text: "El tutor puede escribir un comentario para cada estudiante, que sale impreso.",
  },
  {
    icon: Users,
    title: "Quién los ve",
    text: "El tutor ve su sección. La administración con permiso de boletines ve todas.",
  },
] as const;

export function SettingsReportCards({
  schoolName,
  profile,
  canEditProfile,
  canOpenReportCards,
}: {
  schoolName: string;
  profile: InstitutionProfileDto | null;
  canEditProfile: boolean;
  canOpenReportCards: boolean;
}) {
  const name = profile?.name ?? schoolName;
  return (
    <>
      <section className={styles.card} aria-labelledby="settings-report-header">
        <div className={styles.cardHead}>
          <div>
            <h2 id="settings-report-header">Encabezado del boletín</h2>
            <p>Usa el logo, el nombre y la dirección de la pestaña Colegio.</p>
          </div>
          {canEditProfile && (
            <ButtonLink variant="outline" href="/settings">
              <Pencil aria-hidden="true" />
              Cambiar datos
            </ButtonLink>
          )}
        </div>
        <div className={styles.sheet}>
          <div className={styles.sheetHead}>
            {profile?.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- Logo autenticado vía BFF
              <img src={institutionLogoUrl(profile.version)} alt={`Logo de ${name}`} />
            ) : (
              <span className={styles.initials} aria-hidden="true">
                {studentInitials(name)}
              </span>
            )}
            <div className={styles.sheetSchool}>
              <strong>{name}</strong>
              <span>{profile?.address || "Sin dirección registrada"}</span>
            </div>
            <span className={styles.sheetTitle}>Boletín · Período P1</span>
          </div>
        </div>
      </section>
      <section className={styles.card} aria-labelledby="settings-report-rules">
        <div className={styles.cardHead}>
          <div>
            <h2 id="settings-report-rules">Cómo se entregan</h2>
            <p>Estas reglas son iguales para todas las secciones.</p>
          </div>
          {canOpenReportCards && (
            <ButtonLink variant="outline" href="/report-cards">
              Ver boletines
              <ArrowRight aria-hidden="true" />
            </ButtonLink>
          )}
        </div>
        <ul className={styles.rules}>
          {RULES.map((rule) => (
            <li key={rule.title}>
              <span className={styles.icon} aria-hidden="true">
                <rule.icon size={17} />
              </span>
              <div>
                <h3>{rule.title}</h3>
                <p>{rule.text}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

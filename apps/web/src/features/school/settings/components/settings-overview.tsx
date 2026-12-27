import { Building2 } from "lucide-react";
import type { InstitutionProfileDto, TenantContextDto } from "@/lib/api/types";
import { institutionLogoUrl } from "@/features/school/api/school-api";
import type { ModuleAccess } from "@/features/subscriptions/schemas/subscription-schemas";
import { canReadModule } from "../../modules/module-access";
import { studentInitials } from "../../students/schemas/student-directory";
import type { SettingsSection } from "../schemas/settings-tabs";
import { SchoolProfileForm } from "./school-profile-form";
import { SettingsModules } from "./settings-modules";
import { SettingsReportCards } from "./settings-report-cards";
import styles from "./settings.module.css";

export function SettingsOverview({
  context,
  userName,
  modules,
  section,
  profile = null,
  canEditProfile = false,
  csrfToken,
}: {
  context: TenantContextDto;
  userName: string;
  modules: ModuleAccess[] | null;
  section: SettingsSection;
  profile?: InstitutionProfileDto | null;
  canEditProfile?: boolean;
  csrfToken?: string;
}) {
  if (section === "modules") return <SettingsModules modules={modules} />;
  if (section === "report-cards")
    return (
      <SettingsReportCards
        schoolName={context.tenant.name}
        profile={profile}
        canEditProfile={canEditProfile}
        canOpenReportCards={
          context.permissions.includes("institution.report-cards.read") &&
          (!modules || canReadModule(modules, "reportcards"))
        }
      />
    );
  if (section === "access") return <SettingsAccess context={context} userName={userName} />;
  if (canEditProfile && csrfToken && profile)
    return <SchoolProfileForm initialProfile={profile} csrfToken={csrfToken} />;
  return (
    <>
      {canEditProfile && (
        <p className={styles.error} role="status">
          No se pudieron cargar los datos editables del colegio. Actualiza la página para volver a
          intentarlo.
        </p>
      )}
      <SchoolFacts context={context} profile={profile} />
    </>
  );
}

function SchoolFacts({
  context,
  profile,
}: {
  context: TenantContextDto;
  profile: InstitutionProfileDto | null;
}) {
  const name = profile?.name ?? context.tenant.name;
  const facts = [
    { label: "Correo", value: profile?.contactEmail },
    { label: "Teléfono", value: profile?.phone },
    { label: "Dirección", value: profile?.address },
    { label: "Identificador de acceso", value: profile?.slug ?? context.tenant.slug },
  ];
  return (
    <>
      <section className={styles.card} aria-label="Colegio">
        <div className={styles.identity}>
          <span className={styles.avatar}>
            {profile?.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- Logo autenticado vía BFF
              <img src={institutionLogoUrl(profile.version)} alt={`Logo de ${name}`} />
            ) : (
              <Building2 size={24} aria-hidden="true" />
            )}
          </span>
          <div>
            <h2>{name}</h2>
            <p>{context.tenant.status === "Active" ? "Colegio activo" : "Colegio suspendido"}</p>
          </div>
        </div>
      </section>
      <section className={styles.card} aria-labelledby="settings-contact">
        <div className={styles.cardHead}>
          <div>
            <h2 id="settings-contact">Datos de contacto</h2>
            <p>Para cambiarlos, consulta con la administración de tu colegio.</p>
          </div>
        </div>
        <dl className={styles.facts}>
          {facts.map((fact) => (
            <div key={fact.label}>
              <dt>{fact.label}</dt>
              <dd>{fact.value || "Sin registrar"}</dd>
            </div>
          ))}
        </dl>
      </section>
    </>
  );
}

function SettingsAccess({ context, userName }: { context: TenantContextDto; userName: string }) {
  const name = userName || "Usuario autenticado";
  return (
    <>
      <section className={styles.card} aria-label="Tu cuenta">
        <div className={styles.identity}>
          <span className={styles.avatar} data-round="true" aria-hidden="true">
            {studentInitials(name)}
          </span>
          <div>
            <h2>{name}</h2>
            <p>{context.tenant.name}</p>
          </div>
        </div>
      </section>
      <section className={styles.card} aria-labelledby="settings-roles">
        <div className={styles.cardHead}>
          <div>
            <h2 id="settings-roles">Roles asignados</h2>
            <p>
              Tu cuenta suma los permisos de estos roles. Si te falta un acceso, consulta con la
              administración de tu colegio.
            </p>
          </div>
        </div>
        {context.roles.length > 0 ? (
          <ul className={styles.roles}>
            {context.roles.map((role) => (
              <li key={role.id}>{role.name}</li>
            ))}
          </ul>
        ) : (
          <p className={styles.muted}>No tienes roles asignados.</p>
        )}
      </section>
    </>
  );
}

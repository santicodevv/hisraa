import { serverApiFetch } from "@/lib/api/server-api";
import type { InstitutionProfileDto } from "@/lib/api/types";
import { SchoolPageAccess } from "@/components/school/school-page-access";
import { Badge } from "@/components/ui/badge";
import { SchoolPanel } from "../components/school-ui";
import { getSchoolContext, getSchoolCapabilities } from "./school-context";
import { SettingsOverview, type SettingsSection } from "../settings/components/settings-overview";

export async function SchoolSettingsPage({
  moodle = false,
  section: requestedSection,
}: {
  moodle?: boolean;
  section?: string;
}) {
  const data = await getSchoolContext();
  const context = data.contextResult?.ok ? data.contextResult.data : null;

  const section: SettingsSection =
    requestedSection === "access" || requestedSection === "tools" ? requestedSection : "school";

  const canEditProfile = Boolean(
    !moodle && context?.permissions.includes("institution.settings.manage"),
  );

  // Siempre se consultan: el acceso a Reglas de calificación depende del módulo de evaluación.
  const capabilities = context && !moodle ? await getSchoolCapabilities() : null;

  const profileResult =
    context && !moodle && section === "school"
      ? await serverApiFetch<InstitutionProfileDto>("/api/tenant/settings/profile")
      : null;

  return (
    <SchoolPageAccess
      {...data}
      activeTab={moodle ? "moodle" : "settings"}
      returnTo={
        moodle ? "/moodle" : section === "school" ? "/settings" : `/settings?section=${section}`
      }
    >
      {context && (
        <>
          <header className="mb-6">
            <h1 className="text-school-page text-school-ink">
              {moodle ? "Integración Moodle" : "Configuración"}
            </h1>
            <p className="text-school-body text-school-secondary mt-2 max-w-3xl">
              {moodle
                ? "Una próxima integración para conectar las herramientas del colegio."
                : "Datos del colegio, tu acceso y herramientas habilitadas."}
            </p>
          </header>
          {moodle ? (
            <SchoolPanel title="Moodle · Próximamente">
              <div className="text-muted space-y-3 p-6 text-sm leading-7">
                <p>La conexión con Moodle todavía no está disponible en esta versión.</p>
                <p>
                  Cuando esté habilitada, cada colegio tendrá su propia configuración. La gestión
                  escolar actual continúa dentro de Hisraa.
                </p>
                <Badge variant="secondary">No disponible</Badge>
              </div>
            </SchoolPanel>
          ) : (
            <SettingsOverview
              context={context}
              userName={data.session?.user.name ?? ""}
              modules={capabilities?.ok ? capabilities.data.modules : null}
              section={section}
              profile={profileResult?.ok ? profileResult.data : null}
              canEditProfile={canEditProfile}
              csrfToken={data.session?.csrfToken}
            />
          )}
        </>
      )}
    </SchoolPageAccess>
  );
}

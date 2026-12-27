import { serverApiFetch } from "@/lib/api/server-api";
import type { InstitutionProfileDto } from "@/lib/api/types";
import { SchoolPageAccess } from "@/components/school/school-page-access";
import { Badge } from "@/components/ui/badge";
import { SchoolPanel } from "../components/school-ui";
import { getSchoolContext, getSchoolCapabilities } from "./school-context";
import { SettingsFrame } from "../settings/components/settings-frame";
import { SettingsOverview } from "../settings/components/settings-overview";
import { resolveSettingsSection, settingsTabs } from "../settings/schemas/settings-tabs";

export async function SchoolSettingsPage({
  moodle = false,
  section: requestedSection,
}: {
  moodle?: boolean;
  section?: string;
}) {
  const data = await getSchoolContext();
  const context = data.contextResult?.ok ? data.contextResult.data : null;

  const canEditProfile = Boolean(
    !moodle && context?.permissions.includes("institution.settings.manage"),
  );

  // Siempre se consultan: las pestañas Calificación y Boletín dependen de sus módulos.
  const capabilities = context && !moodle ? await getSchoolCapabilities() : null;
  const modules = capabilities?.ok ? capabilities.data.modules : null;
  const tabs = settingsTabs(context?.permissions ?? [], modules);
  const section = resolveSettingsSection(requestedSection, tabs);

  const profileResult =
    context && !moodle && (section === "school" || section === "report-cards")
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
          {moodle ? (
            <>
              <header className="mb-6">
                <h1 className="text-school-page text-school-ink">Integración Moodle</h1>
                <p className="text-school-body text-school-secondary mt-2 max-w-3xl">
                  Una próxima integración para conectar las herramientas del colegio.
                </p>
              </header>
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
            </>
          ) : (
            <SettingsFrame active={section} tabs={tabs}>
              <SettingsOverview
                context={context}
                userName={data.session?.user.name ?? ""}
                modules={modules}
                section={section}
                profile={profileResult?.ok ? profileResult.data : null}
                canEditProfile={canEditProfile}
                csrfToken={data.session?.csrfToken}
              />
            </SettingsFrame>
          )}
        </>
      )}
    </SchoolPageAccess>
  );
}

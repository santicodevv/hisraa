import Link from "next/link";
import { ArrowUpRight, Building2, CircleHelp, Layers, UserRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { InstitutionProfileDto, TenantContextDto } from "@/lib/api/types";
import { institutionLogoUrl } from "@/features/school/api/school-api";
import type { ModuleAccess } from "@/features/subscriptions/schemas/subscription-schemas";
import {
  isModuleHidden,
  moduleState,
  type SchoolModuleCode,
} from "@/features/school/modules/module-access";
import { SchoolProfileForm } from "./school-profile-form";
import styles from "./settings-overview.module.css";

export type SettingsSection = "school" | "access" | "tools";

const categories = [
  { section: "school", label: "Colegio", icon: Building2 },
  { section: "access", label: "Mi acceso", icon: UserRound },
  { section: "tools", label: "Herramientas", icon: Layers },
] as const;

export function SettingsOverview({
  context,
  userName,
  modules,
  section,
  profile,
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
  // Las reglas de calificación pertenecen al módulo de evaluación.
  const canManagePolicies =
    context.permissions.includes("institution.academic.manage") &&
    !isModuleHidden(modules, "grading");
  const name = userName || "Usuario autenticado";
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toLocaleUpperCase("es");

  return (
    <div className={styles.workspace}>
      <nav className={styles.navigation} aria-label="Categorías de configuración">
        <div className={styles.categories}>
          {categories.map((item) => (
            <Link
              key={item.section}
              href={`/settings?section=${item.section}`}
              className={styles.category}
              aria-current={section === item.section ? "page" : undefined}
            >
              <item.icon aria-hidden="true" />
              <span>{item.label}</span>
            </Link>
          ))}
        </div>
        {canManagePolicies && (
          <div className={styles.shortcuts}>
            <Link href="/settings/policies" className={styles.shortcut}>
              <span>
                <strong>Reglas de calificación</strong>
                <span>Nota mínima y cálculo de finales</span>
              </span>
              <ArrowUpRight aria-hidden="true" />
            </Link>
          </div>
        )}
      </nav>

      <section
        className={styles.canvas}
        aria-label={categories.find((item) => item.section === section)?.label}
      >
        {section === "school" && (
          <>
            <header className={styles.identity}>
              <div
                className={
                  profile?.logoUrl
                    ? `${styles.schoolAvatar} border-school-border overflow-hidden border bg-white p-1.5`
                    : styles.schoolAvatar
                }
              >
                {profile?.logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- Logo autenticado vía BFF
                  <img
                    src={institutionLogoUrl(profile.version)}
                    alt={`Logo de ${profile.name}`}
                    className="size-full object-contain"
                  />
                ) : (
                  <Building2 aria-hidden="true" />
                )}
              </div>
              <div className={styles.identityText}>
                <h2>{profile?.name ?? context.tenant.name}</h2>
                <Badge variant={context.tenant.status === "Active" ? "success" : "warning"}>
                  {context.tenant.status === "Active" ? "Colegio activo" : "Colegio suspendido"}
                </Badge>
              </div>
            </header>
            <div className={styles.introduction}>
              <h3>Datos del colegio</h3>
              <p>
                {canEditProfile
                  ? "Actualiza el nombre y la información de contacto de tu colegio."
                  : "Esta es la información con la que tu colegio está registrado en Hisraa."}
              </p>
            </div>

            {canEditProfile && csrfToken ? (
              profile ? (
                <SchoolProfileForm initialProfile={profile} csrfToken={csrfToken} />
              ) : (
                <p className={styles.error} role="status">
                  No se pudieron cargar los datos editables del colegio. Actualiza la página para
                  volver a intentarlo.
                </p>
              )
            ) : (
              <>
                <dl className={styles.facts}>
                  <div>
                    <dt>Nombre del colegio</dt>
                    <dd>{profile?.name ?? context.tenant.name}</dd>
                  </div>
                  <div>
                    <dt>Identificador de acceso</dt>
                    <dd>
                      {profile?.slug ?? context.tenant.slug}
                      <span>
                        No se puede modificar porque identifica la dirección de acceso del colegio.
                      </span>
                    </dd>
                  </div>
                  {profile?.contactEmail && (
                    <div>
                      <dt>Correo de contacto</dt>
                      <dd>{profile.contactEmail}</dd>
                    </div>
                  )}
                  {profile?.phone && (
                    <div>
                      <dt>Teléfono</dt>
                      <dd>{profile.phone}</dd>
                    </div>
                  )}
                  {profile?.address && (
                    <div>
                      <dt>Dirección</dt>
                      <dd>{profile.address}</dd>
                    </div>
                  )}
                  <div>
                    <dt>Estado</dt>
                    <dd>{context.tenant.status === "Active" ? "Activo" : "Suspendido"}</dd>
                  </div>
                </dl>
                <p className={styles.help}>
                  <CircleHelp aria-hidden="true" />
                  <span>
                    Si necesitas actualizar los datos del colegio, consulta con la administración de
                    tu institución.
                  </span>
                </p>
              </>
            )}
          </>
        )}

        {section === "access" && (
          <>
            <header className={styles.sectionHeading}>
              <h2>Mi acceso</h2>
              <p>Consulta la cuenta y los roles con los que trabajas en este colegio.</p>
            </header>
            <div className={styles.identity}>
              <div className={styles.userAvatar} aria-hidden="true">
                {initials}
              </div>
              <div className={styles.identityText}>
                <h3>{name}</h3>
                <p>{context.tenant.name}</p>
              </div>
            </div>
            <div className={styles.introduction}>
              <h3>Roles asignados</h3>
              <p>
                Un rol reúne permisos para realizar tareas. Tu cuenta combina los permisos de los
                roles que aparecen aquí.
              </p>
            </div>
            <div className={styles.roles}>
              {context.roles.map((role) => (
                <Badge key={role.id} variant="secondary">
                  {role.name}
                </Badge>
              ))}
            </div>
            <p className={styles.help}>
              <CircleHelp aria-hidden="true" />
              <span>
                Si necesitas realizar una tarea y no tienes acceso, consulta con la administración
                de tu colegio.
              </span>
            </p>
          </>
        )}

        {section === "tools" && (
          <>
            <header className={styles.sectionHeading}>
              <h2>Herramientas del colegio</h2>
              <p>
                Consulta qué funciones están disponibles para tu colegio y qué tipo de acceso
                permiten.
              </p>
            </header>
            <p className={styles.legend}>
              Disponible permite consultar y guardar. Solo consulta permite ver la información. No
              habilitada significa que tu colegio no la tiene contratada y no aparece en el portal.
              Tus roles determinan qué tareas puedes realizar en cada herramienta.
            </p>
            {modules ? (
              modules.length > 0 ? (
                <ul className={styles.tools}>
                  {modules.map((module) => {
                    const state = moduleState(modules, module.code as SchoolModuleCode);
                    return (
                      <li key={module.code}>
                        <span>{module.name}</span>
                        <Badge
                          variant={
                            state === "Enabled"
                              ? "success"
                              : state === "ReadOnly"
                                ? "warning"
                                : "secondary"
                          }
                        >
                          {state === "Enabled"
                            ? "Disponible"
                            : state === "ReadOnly"
                              ? "Solo consulta"
                              : "No habilitada"}
                        </Badge>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className={styles.empty}>No hay herramientas disponibles para mostrar.</p>
              )
            ) : (
              <p className={styles.error} role="status">
                No se pudieron consultar las herramientas del colegio. Actualiza la página para
                volver a intentarlo.
              </p>
            )}
            <p className={styles.help}>
              <CircleHelp aria-hidden="true" />
              <span>
                La habilitación de herramientas se gestiona desde Hisraa. La integración con Moodle
                todavía no está disponible.
              </span>
            </p>
          </>
        )}
      </section>
    </div>
  );
}

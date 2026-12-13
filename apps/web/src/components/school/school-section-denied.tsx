import { Lock } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";

/** Se muestra cuando el rol no incluye la pestaña de la ruta abierta (p. ej. por URL directa). */
export function SchoolSectionDenied({ label }: { label: string }) {
  return (
    <section
      role="alert"
      className="border-school-border mx-auto mt-10 flex max-w-lg flex-col items-center gap-3 rounded-2xl border bg-white p-8 text-center"
    >
      <span className="bg-school-subtle text-school-ink flex size-11 items-center justify-center rounded-full">
        <Lock className="size-5" aria-hidden="true" />
      </span>
      <h1 className="text-school-ink text-lg font-semibold">Sin acceso a «{label}»</h1>
      <p className="text-school-secondary text-sm">
        Tu rol no incluye esta sección. Si la necesitas, pide a la administración del colegio que la
        active para tu rol en Ajustes › Roles.
      </p>
      <ButtonLink href="/" variant="outline" size="sm">
        Volver al inicio
      </ButtonLink>
    </section>
  );
}

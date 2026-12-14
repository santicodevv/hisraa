import "server-only";
import { getSchoolCapabilities } from "./school-context";

/** Permiso de lectura + capacidad del módulo para consultar calificaciones. */
export async function getGradingAccess(permissions: readonly string[]): Promise<boolean> {
  if (!permissions.includes("institution.grading.read")) return false;
  const capabilities = await getSchoolCapabilities();
  return (
    capabilities.ok &&
    capabilities.data.modules.some((module) => module.code === "grading" && module.canRead)
  );
}

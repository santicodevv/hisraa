import "server-only";
import { canReadModule } from "../modules/module-access";
import { getSchoolCapabilities } from "./school-context";

/** Permiso de lectura + capacidad del módulo para consultar calificaciones. */
export async function getGradingAccess(permissions: readonly string[]): Promise<boolean> {
  if (!permissions.includes("institution.grading.read")) return false;
  const capabilities = await getSchoolCapabilities();
  return capabilities.ok && canReadModule(capabilities.data.modules, "grading");
}

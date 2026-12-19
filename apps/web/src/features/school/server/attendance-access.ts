import "server-only";
import { canReadModule, canWriteModule } from "../modules/module-access";
import { getSchoolCapabilities } from "./school-context";

export interface AttendanceAccess {
  canRead: boolean;
  canRecord: boolean;
}

/** Misma regla de permiso + capacidad del módulo para consultar y registrar asistencia. */
export async function getAttendanceAccess(
  permissions: readonly string[],
): Promise<AttendanceAccess> {
  if (!permissions.includes("institution.attendance.read"))
    return { canRead: false, canRecord: false };
  const capabilities = await getSchoolCapabilities();
  const modules = capabilities.ok ? capabilities.data.modules : null;
  const canRead = canReadModule(modules, "attendance");
  return {
    canRead,
    canRecord:
      canRead &&
      permissions.includes("institution.attendance.record") &&
      canWriteModule(modules, "attendance"),
  };
}

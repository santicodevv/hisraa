import "server-only";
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
  const attendanceModule = capabilities.ok
    ? capabilities.data.modules.find((item) => item.code === "attendance")
    : null;
  const canRead = attendanceModule?.canRead === true;
  return {
    canRead,
    canRecord:
      canRead &&
      permissions.includes("institution.attendance.record") &&
      attendanceModule?.canWrite === true,
  };
}

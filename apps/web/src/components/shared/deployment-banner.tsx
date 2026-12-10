import "server-only";
import { connection } from "next/server";

export async function DeploymentBanner() {
  await connection();
  if (process.env.DEPLOYMENT_ENVIRONMENT !== "staging") return null;
  return (
    <div
      role="note"
      className="border-b border-amber-300 bg-amber-100 px-4 py-2 text-center text-sm font-semibold text-amber-950"
    >
      ENTORNO DE PRUEBAS · Usa datos ficticios. No registrar información real.
    </div>
  );
}

import { headers } from "next/headers";
import { PasswordForm } from "./password-form";
import type { PasswordAction } from "../schemas/password-schemas";
import { getServerSession } from "@/lib/auth/session-store";
import Link from "next/link";

export const passwordPageMetadata = {
  robots: { index: false, follow: false },
  referrer: "no-referrer" as const,
};
export async function PasswordPage({ action }: { action: PasswordAction }) {
  const session = action === "change" ? await getServerSession() : null;
  const incoming = await headers();
  const host = (incoming.get("x-forwarded-host") ?? incoming.get("host") ?? "")
    .split(",")[0]
    ?.trim()
    .toLowerCase();
  const authenticated = session && session.host.toLowerCase() === host;
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-lg flex-col justify-center px-5 py-12">
      <p className="mb-7 text-lg font-semibold tracking-tight">KNOROOMS</p>
      {action === "change" && !authenticated ? (
        <div className="space-y-4">
          <h1 className="text-2xl font-semibold">Inicie sesión para cambiar su contraseña</h1>
          <Link href="/" className="inline-flex min-h-11 items-center underline">
            Ir al inicio de sesión
          </Link>
        </div>
      ) : (
        <PasswordForm action={action} csrfToken={authenticated ? session.csrfToken : undefined} />
      )}
    </main>
  );
}

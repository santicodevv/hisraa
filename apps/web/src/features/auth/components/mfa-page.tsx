import { headers } from "next/headers";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { getServerSession } from "@/lib/auth/session-store";
import { MfaSettingsPanel } from "./mfa-settings-panel";

export const mfaPageMetadata = {
  robots: { index: false, follow: false },
  referrer: "no-referrer" as const,
};

export async function MfaPage() {
  const session = await getServerSession();
  const incoming = await headers();
  const host = (incoming.get("x-forwarded-host") ?? incoming.get("host") ?? "")
    .split(",")[0]
    ?.trim()
    .toLowerCase();
  const authenticated = Boolean(session && session.host.toLowerCase() === host);

  return (
    <div className="min-h-dvh bg-[#fafafa] text-neutral-950">
      <main className="mx-auto flex min-h-dvh w-full max-w-[560px] flex-col justify-center px-5 py-12">
        <div className="mb-8 flex items-center gap-2">
          <span
            aria-hidden="true"
            className="flex size-7 items-center justify-center rounded-lg bg-neutral-950 text-white"
          >
            <ShieldCheck className="size-4" />
          </span>
          <p className="text-sm font-semibold tracking-tight text-neutral-950">KNOROOMS</p>
        </div>

        {!authenticated || !session ? (
          <section className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-6">
            <h1 className="text-xl font-semibold tracking-tight text-neutral-950">
              Inicia sesión para gestionar la autenticación en dos pasos
            </h1>
            <p className="text-sm leading-6 text-neutral-600">
              Necesitas una sesión activa para configurar o administrar tus códigos de verificación.
            </p>
            <Link
              href="/"
              className="inline-flex min-h-10 items-center rounded-lg bg-neutral-950 px-4 text-xs font-semibold text-white transition-colors hover:bg-neutral-800"
            >
              Ir al inicio de sesión
            </Link>
          </section>
        ) : (
          <MfaSettingsPanel csrfToken={session.csrfToken} />
        )}
      </main>
    </div>
  );
}

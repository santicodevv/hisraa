import type { Metadata } from "next";
import { Suspense } from "react";
import { DeploymentBanner } from "@/components/shared/deployment-banner";
import "./globals.css";
import { AppToaster } from "@/components/shared/app-toaster";

export const metadata: Metadata = {
  title: "KNOROOMS — Gestión Académica Multi-Tenant para Colegios de RD",
  description:
    "Plataforma SaaS multi-tenant de gestión académica e institucional para centros educativos de la República Dominicana.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className="h-full antialiased">
      <body className="flex min-h-full flex-col bg-slate-50 text-slate-900">
        <Suspense fallback={null}>
          <DeploymentBanner />
        </Suspense>
        {children}
        <AppToaster />
      </body>
    </html>
  );
}

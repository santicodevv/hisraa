import { AppSidebar, type AppSidebarProps } from "@/components/shell/app-sidebar";
import { SchoolMobileTopbar } from "@/components/shell/school-mobile-topbar";
import { MfaEnrollmentPrompt } from "@/features/auth/components/mfa-enrollment-prompt";
import { authFont } from "@/lib/fonts/auth-font";

export interface AppShellProps {
  sidebar: AppSidebarProps;
  topbar?: React.ReactNode;
  children: React.ReactNode;
}

export function AppShell({ sidebar, topbar, children }: AppShellProps) {
  if (sidebar.variant === "school")
    return (
      <div className={`bg-school-app min-h-dvh ${authFont.variable}`} data-app-shell="">
        <AppSidebar {...sidebar} />
        <SchoolMobileTopbar
          brandName={sidebar.brandName}
          brandLogoUrl={sidebar.brandLogoUrl}
          user={sidebar.user}
        />
        <main className="school-sidebar-main md:px-school-content-x min-[981px]:py-school-content-y px-4 pt-18 pb-6">
          {children}
        </main>
        <MfaEnrollmentPrompt />
      </div>
    );
  return (
    <div className="bg-canvas min-h-dvh" data-app-shell="">
      <AppSidebar {...sidebar} />

      <div className="md:pl-[222px] xl:pl-[246px]">
        <header className="border-divider sticky top-0 z-20 border-b bg-white/95 backdrop-blur">
          <div className="flex min-h-[65px] items-center gap-3 px-4 pl-16 sm:px-6 sm:pl-16 md:min-h-[82px] md:px-[25px] xl:px-8">
            {topbar}
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1510px] px-[15px] py-[22px] text-[13px] md:px-[25px] md:py-[29px] xl:px-8">
          {children}
        </main>
      </div>
      <MfaEnrollmentPrompt />
    </div>
  );
}

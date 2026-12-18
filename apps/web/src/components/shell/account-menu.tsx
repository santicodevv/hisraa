"use client";

import Link from "next/link";
import { ChevronsUpDown, KeyRound, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { useAccountMenu } from "./hooks/use-account-menu";
import type { AppSidebarProps } from "./sidebar-types";
import styles from "./account-menu.module.css";

interface AccountMenuProps {
  user: AppSidebarProps["user"];
  variant?: "school" | "platform";
  /** Sidebar en modo compacto: solo el avatar. */
  compact?: boolean;
  onNavigate?: () => void;
  placement?: "default" | "sidebar" | "topbar";
  actions?: ReactNode;
}

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] ?? "")
    .join("")
    .toUpperCase();
}

function formatPlatformRole(role: string): string {
  if (role === "PlatformSuperAdmin") return "Superadministrador";
  if (role === "PlatformSupport") return "Soporte";
  return role;
}

export function AccountMenu({
  user,
  variant = "school",
  compact = false,
  onNavigate,
  placement = "default",
  actions,
}: AccountMenuProps) {
  const { open, toggle, close, menuId, containerRef, triggerRef } = useAccountMenu();
  const initials = getInitials(user.name);
  const isSchool = variant === "school";

  function handleItemClick() {
    close();
    onNavigate?.();
  }

  return (
    <div
      ref={containerRef}
      className={cn("relative", placement === "default" && "mb-3")}
      data-placement={placement}
      data-compact={compact}
    >
      <div
        id={menuId}
        role="region"
        aria-label="Seguridad y cuenta"
        aria-hidden={!open}
        inert={!open}
        data-open={open}
        className={cn(
          styles.popover,
          "absolute bottom-full left-0 z-40 mb-2 rounded-xl border border-neutral-200 bg-white p-1.5 text-neutral-900",
          compact ? "w-60" : "right-0",
        )}
      >
        <div className="px-2.5 py-2">
          <p className="truncate text-xs font-semibold text-neutral-900">{user.name}</p>
          <p className="truncate text-[11px] text-neutral-500">{user.email}</p>
        </div>
        <div className="my-1 h-px bg-neutral-200/80" aria-hidden="true" />
        <div className="space-y-0.5">
          <Link
            href="/mfa"
            onClick={handleItemClick}
            className="flex min-h-9 items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-neutral-700 transition-colors hover:bg-neutral-100 hover:text-neutral-950"
          >
            <ShieldCheck className="size-4 shrink-0 text-neutral-500" aria-hidden="true" />
            <span className="truncate">Autenticación en dos pasos (MFA)</span>
          </Link>
          <Link
            href="/change-password"
            onClick={handleItemClick}
            className="flex min-h-9 items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-neutral-700 transition-colors hover:bg-neutral-100 hover:text-neutral-950"
          >
            <KeyRound className="size-4 shrink-0 text-neutral-500" aria-hidden="true" />
            <span className="truncate">Cambiar contraseña</span>
          </Link>
        </div>
        {actions && <div className="mt-1 border-t border-slate-200 pt-1">{actions}</div>}
      </div>

      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={toggle}
        aria-label={compact ? `Cuenta de ${user.name}` : undefined}
        title={compact ? user.name : undefined}
        className={cn(
          styles.trigger,
          "flex w-full min-w-0 items-center gap-3 rounded-xl border text-left",
          compact && "justify-center",
          placement !== "default"
            ? compact
              ? "size-10 border-transparent p-0"
              : "border-transparent p-2"
            : isSchool
              ? cn(
                  "border-transparent px-2 py-1.5 hover:bg-neutral-100/80",
                  open && "border-school-border bg-school-subtle/70",
                )
              : cn(
                  "border-transparent px-2 py-1.5 hover:bg-slate-50",
                  open && "border-slate-200 bg-slate-50",
                ),
        )}
      >
        {isSchool ? (
          <span
            aria-hidden="true"
            className={cn(
              "flex shrink-0 items-center justify-center rounded-full font-semibold",
              placement === "sidebar"
                ? "size-8 bg-blue-600 text-xs text-white"
                : placement === "topbar"
                  ? styles.topbarAvatar
                  : "bg-school-subtle text-school-ink text-school-small size-9",
            )}
          >
            {initials}
          </span>
        ) : (
          <span
            aria-hidden="true"
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-800"
          >
            {initials}
          </span>
        )}

        <div className={cn("min-w-0 flex-1", compact && "hidden")}>
          <p
            className={cn(
              "truncate font-semibold",
              placement === "sidebar"
                ? "text-[13px] text-white"
                : isSchool
                  ? "text-school-ink text-school-small"
                  : "text-sm text-slate-900",
            )}
          >
            {user.name}
          </p>
          {isSchool ? (
            <p
              className={cn(
                "truncate",
                placement === "sidebar"
                  ? "text-xs text-slate-300"
                  : "text-school-secondary text-school-label",
              )}
            >
              {user.roleLabels?.length ? user.roleLabels.join(", ") : user.email}
            </p>
          ) : (
            <>
              <p className="truncate text-xs text-slate-500">{user.email}</p>
              {user.roleLabels && user.roleLabels.length > 0 ? (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {user.roleLabels.map((role) => {
                    const label = formatPlatformRole(role);
                    return (
                      <span
                        key={label}
                        className="inline-flex items-center rounded border border-slate-200 px-1.5 py-0.5 text-[11px] font-medium text-slate-600"
                      >
                        {label}
                      </span>
                    );
                  })}
                </div>
              ) : null}
            </>
          )}
        </div>

        <ChevronsUpDown
          className={cn(
            "size-4 shrink-0 transition-colors",
            compact && "hidden",
            isSchool && placement === "default" ? "text-school-muted" : "text-slate-400",
          )}
          aria-hidden="true"
        />
      </button>
    </div>
  );
}

"use client";
import Link from "next/link";
import { ChevronDown, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useInstitutionLogo } from "@/features/school/hooks/use-institution-logo";
import { useSchoolNavigation } from "@/features/school/hooks/use-school-navigation";
import {
  SCHOOL_NAV_GROUPS,
  SCHOOL_NAV_SECTIONS,
} from "@/features/school/navigation/school-navigation";
import { AccountMenu } from "./account-menu";
import { SidebarBrandLogo } from "./sidebar-brand-logo";
import { APP_SIDEBAR_ICONS, type AppSidebarProps } from "./sidebar-types";
import styles from "./school-sidebar-content.module.css";

export interface SchoolSidebarContentProps extends AppSidebarProps {
  onNavigate?: () => void;
  /** Solo íconos (escritorio). */
  compact?: boolean;
  /** Alterna el modo compacto; si no se pasa, no se muestra el botón. */
  onToggleCompact?: () => void;
}

export function SchoolSidebarContent({
  brandName,
  brandLogoUrl,
  compactBrandLogoUrl,
  navItems,
  activeKey,
  user,
  footer,
  navAriaLabel,
  onNavigate,
  compact = false,
  onToggleCompact,
}: SchoolSidebarContentProps) {
  const navigation = useSchoolNavigation(navItems, activeKey);
  const fullLogo = useInstitutionLogo(brandLogoUrl, "full");
  const compactLogo = useInstitutionLogo(compactBrandLogoUrl, "compact");
  const topLevel = navItems.filter((item) => !item.group);
  const sections = [
    SCHOOL_NAV_SECTIONS.main,
    SCHOOL_NAV_SECTIONS.management,
    SCHOOL_NAV_SECTIONS.administration,
  ];

  function openGroup(label: string) {
    // En modo compacto, pulsar un grupo expande el menú y lo deja abierto.
    if (compact) {
      onToggleCompact?.();
      if (navigation.expandedGroup !== label) navigation.toggleGroup(label);
      return;
    }
    navigation.toggleGroup(label);
  }

  return (
    <div className={styles.root} data-compact={compact}>
      <div className={styles.header}>
        <Link
          href="/"
          onClick={onNavigate}
          className={styles.brand}
          aria-label={`${brandName} · Inicio`}
        >
          <SidebarBrandLogo
            variant={compact ? "compact" : "full"}
            schoolName={brandName}
            schoolLogo={compact ? compactLogo : fullLogo}
          />
        </Link>
        {onToggleCompact ? (
          <button
            type="button"
            onClick={onToggleCompact}
            className={styles.toggle}
            aria-label={compact ? "Expandir menú" : "Contraer menú"}
            title={compact ? "Expandir menú" : "Contraer menú"}
          >
            {compact ? (
              <PanelLeftOpen className="size-[18px]" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="size-[18px]" aria-hidden="true" />
            )}
          </button>
        ) : null}
      </div>

      <nav aria-label={navAriaLabel} className={styles.nav}>
        {sections.map((section) => {
          const groups = SCHOOL_NAV_GROUPS.filter(
            (group) =>
              group.section === section && navItems.some((item) => item.group === group.label),
          );
          const items = section === SCHOOL_NAV_SECTIONS.main ? topLevel : [];
          if (!groups.length && !items.length) return null;
          return (
            <section key={section} className={styles.section}>
              <h2 className={styles.sectionTitle}>{section}</h2>

              {items.map((item) => {
                const Icon = APP_SIDEBAR_ICONS[item.icon];
                const active = navigation.activeKey === item.key;
                return (
                  <Link
                    key={item.key}
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    aria-label={compact ? item.label : undefined}
                    title={compact ? item.label : undefined}
                    className={styles.item}
                  >
                    <Icon className={styles.icon} strokeWidth={1.9} aria-hidden="true" />
                    <span className={styles.label}>{item.label}</span>
                    {item.badge !== undefined ? (
                      <em className={styles.badge}>{item.badge}</em>
                    ) : null}
                  </Link>
                );
              })}

              {groups.map((group) => {
                const groupItems = navItems.filter((item) => item.group === group.label);
                const expanded = !compact && navigation.expandedGroup === group.label;
                const containsActive = groupItems.some((item) => item.key === navigation.activeKey);
                const Icon = APP_SIDEBAR_ICONS[group.icon];
                const groupId = navigation.idPrefix + "-school-nav-" + group.icon;
                return (
                  <div key={group.label}>
                    <button
                      type="button"
                      aria-expanded={expanded}
                      aria-controls={groupId}
                      onClick={() => openGroup(group.label)}
                      aria-label={compact ? group.label : undefined}
                      title={compact ? group.label : undefined}
                      data-contains-active={containsActive}
                      className={styles.item}
                    >
                      <Icon className={styles.icon} strokeWidth={1.9} aria-hidden="true" />
                      <span className={styles.label}>{group.label}</span>
                      <ChevronDown
                        className={styles.chevron}
                        data-expanded={expanded}
                        aria-hidden="true"
                      />
                    </button>
                    <div
                      id={groupId}
                      inert={!expanded}
                      aria-hidden={!expanded}
                      data-expanded={expanded}
                      className={styles.group}
                    >
                      <div className={styles.groupContent}>
                        <div className={styles.subList}>
                          {groupItems.map((item) => {
                            const active = navigation.activeKey === item.key;
                            return (
                              <Link
                                key={item.key}
                                href={item.href}
                                aria-current={active ? "page" : undefined}
                                onClick={onNavigate}
                                className={styles.subItem}
                              >
                                {item.label}
                              </Link>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </section>
          );
        })}
      </nav>

      <div className={styles.footer}>
        <AccountMenu
          user={user}
          variant="school"
          placement="sidebar"
          compact={compact}
          onNavigate={onNavigate}
          actions={footer}
        />
      </div>
    </div>
  );
}

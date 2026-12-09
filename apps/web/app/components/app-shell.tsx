"use client";

// Instrument AppShell (Section 3.1):
// Desktop rail (>= 1024px): L1 plate, 76px collapsed (1024-1279) / 240px expanded (>= 1280), 2px left accent bar.
// Mobile floating dock (< 1024px): L3 float, 64px high, radius 20, 5 equal slots with 48x48 centre Start key.
// Zero backdrop-blur, zero gradients, skip-link first.

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Award,
  BookOpen,
  Building2,
  CalendarDays,
  Camera,
  ChevronRight,
  Compass,
  Dumbbell,
  LayoutGrid,
  MoreHorizontal,
  Plus,
  QrCode,
  Settings,
  Shield,
  Target,
  TrendingUp,
  Trophy,
  Utensils,
  type LucideIcon,
} from "lucide-react";
import { useOffline } from "@/lib/offline/client";
import { useLanguage } from "./language-provider";
import { useUnits } from "./units-provider";
import { NotificationBell } from "./notification-bell";
import { OfflineStatus } from "./offline-status";
import { SignOutButton } from "./sign-out-button";
import { ThemeToggle } from "./theme-toggle";
import { Badge, Segmented, Sheet } from "./ui";
import { cx } from "./ui/tone";

const STANDALONE_PATHS = ["/login", "/register", "/offline", "/privacy", "/plan", "/dev/instrument"];

interface NavItem {
  href: string;
  labelRo: string;
  labelEn: string;
  shortRo: string;
  shortEn: string;
  icon: LucideIcon;
  match?: (pathname: string) => boolean;
}

const TRAINING_NAV: NavItem[] = [
  { href: "/", labelRo: "Acasă", labelEn: "Home", shortRo: "Acasă", shortEn: "Home", icon: LayoutGrid, match: (p) => p === "/" },
  {
    href: "/insert",
    labelRo: "Antrenament",
    labelEn: "Train",
    shortRo: "Start",
    shortEn: "Start",
    icon: Plus,
    match: (p) => p === "/insert",
  },
  {
    href: "/history",
    labelRo: "Sesiuni",
    labelEn: "Workouts",
    shortRo: "Sesiuni",
    shortEn: "History",
    icon: Dumbbell,
    match: (p) => p === "/history" || p.startsWith("/edit/"),
  },
  { href: "/exercises", labelRo: "Exerciții", labelEn: "Exercises", shortRo: "Exerciții", shortEn: "Moves", icon: BookOpen },
  { href: "/stats", labelRo: "Progres", labelEn: "Progress", shortRo: "Progres", shortEn: "Progress", icon: TrendingUp },
  { href: "/records", labelRo: "Recorduri", labelEn: "Records", shortRo: "PR", shortEn: "Records", icon: Trophy },
  { href: "/photos", labelRo: "Poze progres", labelEn: "Photos", shortRo: "Poze", shortEn: "Photos", icon: Camera },
];

const NUTRITION_NAV: NavItem[] = [
  {
    href: "/meals",
    labelRo: "Mese",
    labelEn: "Meals",
    shortRo: "Mese",
    shortEn: "Meals",
    icon: Utensils,
    match: (p) => p === "/meals" || p === "/meals/insert" || p === "/meals/plan",
  },
  { href: "/meals/history", labelRo: "Jurnal mese", labelEn: "Food log", shortRo: "Jurnal", shortEn: "Log", icon: CalendarDays },
  {
    href: "/meals/progress/targets",
    labelRo: "Obiective",
    labelEn: "Targets",
    shortRo: "Ținte",
    shortEn: "Targets",
    icon: Target,
    match: (p) => p.startsWith("/meals/progress"),
  },
];

const WORKSPACE_BASE_NAV: NavItem[] = [
  { href: "/explore", labelRo: "Programe", labelEn: "Programs", shortRo: "Programe", shortEn: "Plans", icon: Compass },
  {
    href: "/gym",
    labelRo: "Sală & QR",
    labelEn: "Gym & QR",
    shortRo: "Sală",
    shortEn: "Gym",
    icon: QrCode,
    match: (p) => p === "/gym" || p === "/gym/scan",
  },
];

export interface AppShellProps {
  signedIn: boolean;
  userName?: string | null;
  userEmail?: string | null;
  isCoach?: boolean;
  hasGymStaff?: boolean;
  isSuperAdmin?: boolean;
  initialUnread: number;
  children: ReactNode;
}

function isRouteActive(pathname: string, item: NavItem): boolean {
  if (item.match) return item.match(pathname);
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

function initialsFrom(name?: string | null, email?: string | null): string {
  const src = (name?.trim() || email?.trim() || "R").replace(/@.*/, "");
  const parts = src.split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return src.slice(0, 2).toUpperCase();
}

export function AppShell({
  signedIn,
  userName,
  userEmail,
  isCoach = false,
  hasGymStaff = false,
  isSuperAdmin = false,
  initialUnread,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const { language, setLanguage, t } = useLanguage();
  const { unit, setUnit } = useUnits();
  const { ready: offlineReady, online, syncing, pending, error: offlineError } = useOffline();
  const [moreOpen, setMoreOpen] = useState(false);

  const isStandalone =
    !signedIn ||
    STANDALONE_PATHS.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));

  // Full-canvas standalone routes (own chrome): public landing, auth, and /dev/instrument.
  if (
    (!signedIn && pathname === "/") ||
    pathname === "/login" ||
    pathname === "/register" ||
    pathname === "/dev/instrument"
  ) {
    return <div className="flex min-h-dvh flex-col bg-canvas text-text">{children}</div>;
  }

  if (isStandalone) {
    return (
      <div className="flex min-h-dvh flex-col bg-canvas text-text">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-float focus:px-3 focus:py-2 focus:type-body-s focus:text-text focus:shadow-float"
        >
          {t("Sari la conținut", "Skip to content")}
        </a>
        <header className="no-print border-b border-line bg-canvas">
          <div className="mx-auto flex h-16 w-full screen-wide items-center justify-between gap-3 px-4 lg:px-8">
            <Link href="/" className="wordmark-mono text-text transition-opacity dur-fast hover:opacity-80">
              REPLOG
            </Link>
            <div className="flex items-center gap-2">
              <Segmented
                size="sm"
                label={t("Limbă", "Language")}
                value={language}
                onChange={(val) => setLanguage(val as "ro" | "en")}
                options={[
                  { value: "ro", label: "RO" },
                  { value: "en", label: "EN" },
                ]}
              />
              <ThemeToggle compact />
            </div>
          </div>
        </header>
        {signedIn && <OfflineStatus />}
        <div id="main-content" className="flex flex-1 flex-col">
          {children}
        </div>
      </div>
    );
  }

  const workspaceNav: NavItem[] = [
    ...WORKSPACE_BASE_NAV,
    ...(isCoach
      ? [{ href: "/coach", labelRo: "Studio Antrenor", labelEn: "Coach Studio", shortRo: "Coach", shortEn: "Coach", icon: Award }]
      : []),
    ...(hasGymStaff
      ? [{ href: "/gym/manage", labelRo: "Recepție Sală", labelEn: "Gym Desk", shortRo: "Recepție", shortEn: "Desk", icon: Building2 }]
      : []),
    ...(isSuperAdmin
      ? [{ href: "/admin", labelRo: "Admin", labelEn: "Admin", shortRo: "Admin", shortEn: "Admin", icon: Shield }]
      : []),
  ];

  const moreMenuItems: NavItem[] = [
    ...TRAINING_NAV.filter((item) => item.href !== "/" && item.href !== "/insert" && item.href !== "/stats"),
    ...NUTRITION_NAV.filter((item) => item.href !== "/meals"),
    ...workspaceNav,
    { href: "/settings", labelRo: "Setări", labelEn: "Settings", shortRo: "Setări", shortEn: "Settings", icon: Settings },
  ];

  const moreRouteActive = moreMenuItems.some((item) => isRouteActive(pathname, item));
  const displayLabel = userName?.trim() || userEmail?.split("@")[0] || "RepLog";
  const showOfflineBadge = offlineReady && (!online || syncing || pending > 0 || Boolean(offlineError));

  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-text lg:flex-row">
      {/* Skip-link as first focusable element (Section 3.1) */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:border focus:border-line-strong focus:bg-float focus:px-3 focus:py-2 focus:type-body-s focus:text-text focus:shadow-float"
      >
        {t("Sari la conținut", "Skip to content")}
      </a>

      {/* Desktop persistent rail: L1 plate, 76px collapsed (1024-1279px) / 240px expanded (>=1280px) */}
      <aside className="no-print hidden lg:sticky lg:top-0 lg:flex lg:h-dvh lg:shrink-0 lg:flex-col lg:border-r lg:border-line lg:bg-plate rail-width">
        <div className="flex h-16 shrink-0 items-center justify-center border-b border-line px-3 xl:justify-between xl:px-4">
          <Link
            href="/"
            aria-label="RepLog"
            className="wordmark-mono text-text transition-opacity dur-fast hover:opacity-80"
          >
            <span className="xl:hidden">RL</span>
            <span className="hidden xl:inline">REPLOG</span>
          </Link>
          <div className="hidden xl:flex xl:items-center xl:gap-1">
            <NotificationBell initialUnread={initialUnread} compact />
          </div>
        </div>

        <nav
          aria-label={t("Navigare principală", "Primary navigation")}
          className="flex flex-1 flex-col gap-4 overflow-y-auto px-1.5 py-3 xl:px-2.5"
        >
          <RailGroup label={t("ANTRENAMENT", "TRAINING")} items={TRAINING_NAV} pathname={pathname} t={t} />
          <RailGroup label={t("NUTRIȚIE", "NUTRITION")} items={NUTRITION_NAV} pathname={pathname} t={t} />
          <RailGroup label={t("SPAȚIU", "WORKSPACE")} items={workspaceNav} pathname={pathname} t={t} />
        </nav>

        {/* Footer cluster: kg/lb, theme, RO/EN, offline badge, account */}
        <div className="flex shrink-0 flex-col gap-2.5 border-t border-line p-2 xl:p-3">
          {showOfflineBadge && (
            <div className="flex justify-center xl:justify-start">
              <Badge tone={offlineError ? "red" : !online || pending > 0 ? "gold" : "accent"} live={syncing} dot={!syncing}>
                <span className="hidden xl:inline">
                  {!online
                    ? pending > 0
                      ? `OFFLINE · ${pending}`
                      : "OFFLINE"
                    : syncing
                      ? t("SYNC", "SYNC")
                      : `${pending} ${t("ÎN COADĂ", "QUEUED")}`}
                </span>
                <span className="xl:hidden">{!online ? "OFF" : pending > 0 ? String(pending) : "SYNC"}</span>
              </Badge>
            </div>
          )}

          {/* Expanded controls (>= 1280px) */}
          <div className="hidden xl:flex xl:flex-col xl:gap-2">
            <div className="flex items-center justify-between gap-1.5">
              <Segmented
                size="sm"
                label={t("Unitate greutate", "Weight unit")}
                value={unit}
                onChange={(val) => setUnit(val as "kg" | "lb")}
                options={[
                  { value: "kg", label: "KG" },
                  { value: "lb", label: "LB" },
                ]}
              />
              <Segmented
                size="sm"
                label={t("Limbă", "Language")}
                value={language}
                onChange={(val) => setLanguage(val as "ro" | "en")}
                options={[
                  { value: "ro", label: "RO" },
                  { value: "en", label: "EN" },
                ]}
              />
              <ThemeToggle compact />
            </div>

            <div className="flex items-center justify-between gap-1.5 border-t border-line pt-2">
              <Link
                href="/settings"
                aria-current={pathname === "/settings" ? "page" : undefined}
                className={cx(
                  "group flex min-w-0 flex-1 items-center gap-2.5 rounded-md px-2 py-1.5 transition-colors dur-fast hover:bg-control",
                  pathname === "/settings" && "bg-control",
                )}
              >
                <span className="type-micro flex size-7 shrink-0 items-center justify-center rounded-sm border border-line-strong bg-well text-text">
                  {initialsFrom(userName, userEmail)}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="type-body-s truncate font-medium text-text">{displayLabel}</span>
                  {userEmail && <span className="type-micro-s truncate text-text-3 normal-case tracking-normal">{userEmail}</span>}
                </span>
              </Link>
              <SignOutButton compact />
            </div>
          </div>

          {/* Collapsed controls (1024-1279px) */}
          <div className="flex flex-col items-center gap-1.5 xl:hidden">
            <button
              type="button"
              onClick={() => setUnit(unit === "kg" ? "lb" : "kg")}
              aria-label={t("Schimbă unitatea kg/lb", "Toggle kg/lb unit")}
              title={t("Unitate greutate", "Weight unit")}
              className="type-micro flex h-8 w-full items-center justify-center rounded-ctrl-sm border border-line-strong bg-control text-text-2 transition-colors dur-fast hover:bg-control-hi hover:text-text"
            >
              {unit}
            </button>
            <button
              type="button"
              onClick={() => setLanguage(language === "ro" ? "en" : "ro")}
              aria-label={t("Schimbă limba RO/EN", "Toggle RO/EN language")}
              title={t("Limbă", "Language")}
              className="type-micro flex h-8 w-full items-center justify-center rounded-ctrl-sm border border-line bg-well text-text-2 transition-colors dur-fast hover:bg-control hover:text-text"
            >
              {language}
            </button>
            <ThemeToggle compact />
            <NotificationBell initialUnread={initialUnread} compact />
            <Link
              href="/settings"
              aria-label={t("Setări cont", "Account settings")}
              title={displayLabel}
              className={cx(
                "type-micro flex size-9 items-center justify-center rounded-md border border-line-strong bg-well text-text transition-colors dur-fast hover:bg-control",
                pathname === "/settings" && "border-accent-text text-accent-text",
              )}
            >
              {initialsFrom(userName, userEmail)}
            </Link>
          </div>
        </div>
      </aside>

      {/* Mobile flat top bar (< 1024px) */}
      <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-canvas px-4 lg:hidden">
        <Link href="/" className="wordmark-mono text-text">
          REPLOG
        </Link>
        <div className="flex items-center gap-1">
          <NotificationBell initialUnread={initialUnread} compact />
          <ThemeToggle compact />
          <Link
            href="/settings"
            aria-label={t("Setări", "Settings")}
            title={t("Setări", "Settings")}
            className={cx(
              "relative inline-flex size-8 items-center justify-center rounded-ctrl-sm text-text-2 transition-colors dur-fast hover:bg-control hover:text-text after:absolute after:-inset-1.5 after:content-['']",
              pathname === "/settings" && "bg-control text-accent-text",
            )}
          >
            <Settings className="size-4.5" strokeWidth={1.75} />
          </Link>
        </div>
      </header>

      {/* Main page canvas with mobile dock safe padding */}
      <div id="main-content" className="dock-safe-pad flex min-w-0 flex-1 flex-col">
        <OfflineStatus />
        {children}
      </div>

      {/* Mobile floating dock (< 1024px): L3 float, 64px high, radius 20, 5 equal slots (Section 3.1) */}
      <nav
        aria-label={t("Navigare mobilă", "Mobile navigation")}
        className="instrument-mobile-dock no-print dock-offset fixed inset-x-3 z-40 mx-auto max-w-md lg:hidden"
      >
        <div className="grid h-16 grid-cols-5 items-center rounded-xl border border-line-strong bg-float px-1.5 shadow-float">
          {/* 1. Home */}
          <DockLink
            href="/"
            icon={LayoutGrid}
            label={t("Acasă", "Home")}
            active={pathname === "/"}
          />
          {/* 2. Progress */}
          <DockLink
            href="/stats"
            icon={TrendingUp}
            label={t("Progres", "Progress")}
            active={pathname === "/stats" || pathname === "/records" || pathname === "/photos"}
          />
          {/* 3. Train (centre 48x48 lime key — ONLY lime filled element in the dock) */}
          <div className="flex items-center justify-center">
            <Link
              href="/insert"
              aria-label="Start"
              aria-current={pathname === "/insert" ? "page" : undefined}
              className="flex size-12 items-center justify-center rounded-lg bg-accent text-accent-ink shadow-button transition-[background-color,transform] dur-fast hover:bg-accent-hover active:translate-y-px active:bg-accent-press active:shadow-none"
            >
              <Plus className="size-5.5" strokeWidth={2.25} />
            </Link>
          </div>
          {/* 4. Meals */}
          <DockLink
            href="/meals"
            icon={Utensils}
            label={t("Mese", "Meals")}
            active={pathname.startsWith("/meals")}
          />
          {/* 5. More */}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-label={t("Mai mult", "More")}
            aria-expanded={moreOpen}
            className={cx(
              "relative flex h-full flex-col items-center justify-center gap-1 transition-colors dur-fast",
              moreRouteActive ? "text-text" : "text-text-2 hover:text-text",
            )}
          >
            <MoreHorizontal
              className={cx("size-5.5", moreRouteActive ? "text-accent-text" : "text-text-3")}
              strokeWidth={1.75}
            />
            <span className="dock-label max-w-full truncate px-0.5">{t("Mai mult", "More")}</span>
            {moreRouteActive && (
              <span aria-hidden="true" className="size-1 rounded-full bg-accent-text" />
            )}
          </button>
        </div>
      </nav>

      {/* Mobile "More" navigation & quick preferences Sheet */}
      <Sheet
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        title={t("Navigare & Preferințe", "Navigation & Preferences")}
        size="half"
      >
        <div className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-4">
            <Segmented
              size="sm"
              label={t("Unitate greutate", "Weight unit")}
              value={unit}
              onChange={(val) => setUnit(val as "kg" | "lb")}
              options={[
                { value: "kg", label: "KG" },
                { value: "lb", label: "LB" },
              ]}
            />
            <Segmented
              size="sm"
              label={t("Limbă", "Language")}
              value={language}
              onChange={(val) => setLanguage(val as "ro" | "en")}
              options={[
                { value: "ro", label: "RO" },
                { value: "en", label: "EN" },
              ]}
            />
            <SignOutButton compact />
          </div>

          <div className="flex flex-col">
            {moreMenuItems.map((item, idx) => {
              const Icon = item.icon;
              const active = isRouteActive(pathname, item);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMoreOpen(false)}
                  aria-current={active ? "page" : undefined}
                  className={cx(
                    "flex min-h-12 items-center gap-3 px-2 py-2.5 transition-colors dur-fast hover:bg-control",
                    idx > 0 && "border-t border-line",
                    active ? "text-text" : "text-text-2",
                  )}
                >
                  <Icon
                    className={cx("size-5 shrink-0", active ? "text-accent-text" : "text-text-3")}
                    strokeWidth={1.75}
                  />
                  <span className="type-body min-w-0 flex-1 truncate font-medium">
                    {t(item.labelRo, item.labelEn)}
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-text-3" strokeWidth={1.75} />
                </Link>
              );
            })}
          </div>
        </div>
      </Sheet>
    </div>
  );
}

function DockLink({
  href,
  icon: Icon,
  label,
  active,
}: {
  href: string;
  icon: LucideIcon;
  label: string;
  active: boolean;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      title={label}
      className={cx(
        "relative flex h-full flex-col items-center justify-center gap-1 transition-colors dur-fast",
        active ? "text-text" : "text-text-2 hover:text-text",
      )}
    >
      <Icon
        className={cx("size-5.5", active ? "text-accent-text" : "text-text-3")}
        strokeWidth={1.75}
      />
      <span className="dock-label max-w-full truncate px-0.5">{label}</span>
      {active && <span aria-hidden="true" className="size-1 rounded-full bg-accent-text" />}
    </Link>
  );
}

function RailGroup({
  label,
  items,
  pathname,
  t,
}: {
  label: string;
  items: NavItem[];
  pathname: string;
  t: (ro: string, en: string) => string;
}) {
  return (
    <div className="flex flex-col gap-0.5">
      <p className="type-micro-s hidden px-3 pb-1 text-text-3 xl:block">{label}</p>
      {items.map((item) => {
        const active = isRouteActive(pathname, item);
        const Icon = item.icon;
        const fullLabel = t(item.labelRo, item.labelEn);
        const shortLabel = t(item.shortRo, item.shortEn);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            title={fullLabel}
            className={cx(
              "group relative flex min-h-11 flex-col items-center justify-center gap-1 rounded-md px-1 py-1.5 transition-colors dur-fast xl:h-11 xl:flex-row xl:justify-start xl:gap-3 xl:px-3 xl:py-0",
              active
                ? "bg-control text-text"
                : "text-text-2 hover:bg-control hover:text-text",
            )}
          >
            {active && (
              <span
                aria-hidden="true"
                className="absolute top-1/2 left-0 h-5 w-0.5 -translate-y-1/2 bg-accent-text"
              />
            )}
            <Icon
              className={cx(
                "size-5 shrink-0 transition-colors dur-fast",
                active ? "text-accent-text" : "text-text-3 group-hover:text-text",
              )}
              strokeWidth={1.75}
            />
            <span className="rail-label max-w-full truncate xl:hidden">{shortLabel}</span>
            <span className="rail-label hidden min-w-0 flex-1 truncate xl:block">{fullLabel}</span>
          </Link>
        );
      })}
    </div>
  );
}

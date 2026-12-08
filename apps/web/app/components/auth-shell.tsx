"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Clock,
  Download,
  Lock,
  Server,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import { BrandMark } from "./brand-mark";
import { LanguageSelector, useLanguage } from "./language-provider";
import { ThemeToggle } from "./theme-toggle";
import { buttonClass, cx } from "./ui";

const LINKS = {
  githubWeb: "https://github.com/SilviuCristian45/nova4",
  androidReleases: "https://github.com/SilviuCristian45/nova3/releases",
} as const;

function GithubIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.69-3.87-1.54-3.87-1.54-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.47.11-3.05 0 0 .97-.31 3.17 1.18a11.03 11.03 0 0 1 5.78 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.58.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.42-2.69 5.39-5.26 5.68.41.36.78 1.06.78 2.14 0 1.54-.01 2.79-.01 3.17 0 .31.21.67.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
    </svg>
  );
}

export interface AuthShellProps {
  mode: "login" | "register";
  eyebrowRo: string;
  eyebrowEn: string;
  titleRo: string;
  titleEn: string;
  subtitleRo: string;
  subtitleEn: string;
  children: ReactNode;
}

export function AuthShell({
  mode,
  eyebrowRo,
  eyebrowEn,
  titleRo,
  titleEn,
  subtitleRo,
  subtitleEn,
  children,
}: AuthShellProps) {
  const { t } = useLanguage();
  const isLogin = mode === "login";

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      {/* Sticky glass navigation matching the RepLog landing header */}
      <header className="no-print sticky top-0 z-40 border-b border-card-border bg-surface-glass backdrop-blur-xl">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-5 lg:px-8">
          <div className="flex items-center gap-4">
            <Link href="/" className="inline-flex items-center gap-2.5 transition-opacity hover:opacity-85">
              <BrandMark />
              <span className="text-[17px] font-bold tracking-[-0.03em]">RepLog</span>
              <span className="hidden rounded-full border border-lime-border bg-lime-soft px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-lime-text sm:inline-flex">
                Open Source
              </span>
            </Link>
            <Link
              href="/"
              className="hidden items-center gap-1.5 text-[13px] font-medium text-soft transition-colors hover:text-foreground md:inline-flex"
            >
              <ArrowLeft className="size-3.5" />
              {t("Înapoi la prezentare", "Back to overview")}
            </Link>
          </div>

          <div className="flex items-center gap-2">
            <a
              href={LINKS.githubWeb}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="GitHub"
              title="GitHub (nova4)"
              className="hidden size-9 items-center justify-center rounded-md text-soft transition-colors hover:bg-control hover:text-foreground sm:inline-flex"
            >
              <GithubIcon className="size-4" />
            </a>
            <LanguageSelector compact />
            <ThemeToggle compact />
            <Link
              href={isLogin ? "/register" : "/login"}
              className={buttonClass({
                variant: isLogin ? "primary" : "outline",
                small: true,
                className: "hidden px-3.5 text-[13px] sm:inline-flex",
              })}
            >
              {isLogin ? t("Creează cont", "Create account") : t("Autentificare", "Sign in")}
            </Link>
          </div>
        </div>
      </header>

      {/* Main split showcase + form canvas */}
      <main className="relative flex flex-1 flex-col justify-center overflow-hidden">
        {/* Ambient brand glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 left-1/2 h-[380px] w-[760px] -translate-x-1/2 rounded-full bg-lime/12 blur-[120px] dark:bg-lime/10"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 right-1/4 h-[260px] w-[420px] rounded-full bg-ice/10 blur-[110px]"
        />

        <div className="relative mx-auto grid w-full max-w-6xl grid-cols-1 items-center gap-10 px-5 py-8 sm:py-12 lg:grid-cols-12 lg:gap-12 lg:px-8 lg:py-14">
          {/* Left editorial brand column (desktop) */}
          <section className="hidden flex-col gap-6 lg:col-span-6 lg:flex">
            <div className="space-y-3">
              <span className="inline-flex items-center gap-2 rounded-full border border-lime-border bg-lime-soft px-3 py-1 font-mono text-[10.5px] font-bold uppercase tracking-[0.09em] text-lime-text">
                <span className="size-1.5 rounded-full bg-lime" />
                Open-Source · Self-Hosted · Offline-First
              </span>
              <h2 className="text-[34px] font-extrabold leading-[1.1] tracking-[-0.04em]">
                {isLogin
                  ? t(
                      "Revino la antrenamentele, nutriția și progresul tău.",
                      "Pick up right where your last session ended.",
                    )
                  : t(
                      "Pornește jurnalul tău complet de forță, cardio și nutriție.",
                      "Start your complete strength, cardio, and nutrition OS.",
                    )}
              </h2>
              <p className="max-w-lg text-[14.5px] leading-relaxed text-soft">
                {isLogin
                  ? t(
                      "Sincronizare instant între Web și aplicația Android offline-first, cu toate datele păstrate în siguranță pe propria instanță PostgreSQL.",
                      "Instant sync between Web and the offline-first Android app, with every rep and meal stored securely on your own PostgreSQL instance.",
                    )
                  : t(
                      "Cont gratuit, zero abonamente și zero tracking. Loghează antrenamente Forță + Cardio, PR-uri, macro-uri și check-in zilnic de pe desktop sau telefon.",
                      "Free account, zero subscriptions, and zero tracking. Log Strength + Cardio workouts, PRs, macros, and daily readiness from web or mobile.",
                    )}
              </p>
            </div>

            {/* Branded product preview frame */}
            <div className="surface-card overflow-hidden rounded-[22px] border border-card-border-strong bg-black p-1.5">
              <div className="relative overflow-hidden rounded-[16px] bg-black">
                <img
                  src={isLogin ? "/landing/hero-showcase.jpg" : "/landing/mobile-gym.jpg"}
                  alt={
                    isLogin
                      ? t("RepLog Web Dashboard și aplicația Android sincronizate", "RepLog Web Dashboard and Android app synced")
                      : t("Aplicația Android RepLog în sală cu cronometru live", "RepLog Android app in the gym with live stopwatch")
                  }
                  className={cx(
                    "w-full object-cover",
                    isLogin ? "aspect-video" : "aspect-[16/10]",
                  )}
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
                <div className="absolute inset-x-3 bottom-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/75 px-2.5 py-1 font-mono text-[10.5px] font-semibold text-white backdrop-blur-md">
                    <span className="size-1.5 rounded-full bg-lime" />
                    {isLogin ? "Web + Android Sync" : t("Forță + Cardio · Offline SQLite", "Strength + Cardio · Offline SQLite")}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-gold/40 bg-black/75 px-2.5 py-1 font-mono text-[10.5px] font-semibold text-gold backdrop-blur-md">
                    <Clock className="size-3" />
                    {t("iOS · În lucru", "iOS · In progress")}
                  </span>
                </div>
              </div>
            </div>

            {/* 3 compact proof tiles */}
            <div className="grid grid-cols-3 gap-2.5">
              {[
                {
                  icon: Server,
                  titleRo: "Self-Hosted",
                  titleEn: "Self-Hosted",
                  subRo: "PostgreSQL privat",
                  subEn: "Private PostgreSQL",
                },
                {
                  icon: Lock,
                  titleRo: "AES-256",
                  titleEn: "AES-256",
                  subRo: "Poze criptate",
                  subEn: "Encrypted photos",
                },
                {
                  icon: Smartphone,
                  titleRo: "Android + PWA",
                  titleEn: "Android + PWA",
                  subRo: "iOS în lucru",
                  subEn: "iOS in progress",
                },
              ].map((item) => (
                <div
                  key={item.titleEn}
                  className="flex flex-col gap-1 rounded-[14px] border border-card-border bg-card/75 px-3.5 py-3"
                >
                  <div className="flex items-center gap-1.5 text-[12.5px] font-bold text-foreground">
                    <item.icon className="size-3.5 text-lime-text" />
                    <span>{t(item.titleRo, item.titleEn)}</span>
                  </div>
                  <span className="text-[11.5px] text-muted">{t(item.subRo, item.subEn)}</span>
                </div>
              ))}
            </div>

            {/* Secondary links */}
            <div className="flex flex-wrap items-center gap-4 text-[12.5px] font-medium text-soft">
              <a
                href={LINKS.androidReleases}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 transition-colors hover:text-lime-text"
              >
                <Download className="size-3.5 text-lime-text" />
                {t("Descarcă APK Android", "Download Android APK")}
              </a>
              <a
                href={LINKS.githubWeb}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 transition-colors hover:text-foreground"
              >
                <GithubIcon className="size-3.5" />
                GitHub (nova4)
              </a>
            </div>
          </section>

          {/* Right auth card column */}
          <section className="flex w-full flex-col items-center lg:col-span-6 lg:items-end">
            <div className="w-full max-w-[460px] space-y-5">
              <div className="surface-card rounded-[22px] border border-card-border-strong bg-card p-6 sm:p-8">
                {/* Mode switcher tabs */}
                <div
                  role="tablist"
                  aria-label={t("Tip acces", "Auth mode")}
                  className="mb-6 grid grid-cols-2 gap-1 rounded-[12px] border border-card-border bg-inner p-1"
                >
                  <Link
                    href="/login"
                    role="tab"
                    aria-selected={isLogin}
                    className={cx(
                      "flex h-9 items-center justify-center gap-1.5 rounded-[9px] text-[13px] font-semibold transition-all",
                      isLogin
                        ? "border border-card-border-strong bg-card text-foreground shadow-xs"
                        : "border border-transparent text-muted hover:text-foreground",
                    )}
                  >
                    {isLogin && <span className="size-1.5 rounded-full bg-lime" />}
                    {t("Autentificare", "Sign in")}
                  </Link>
                  <Link
                    href="/register"
                    role="tab"
                    aria-selected={!isLogin}
                    className={cx(
                      "flex h-9 items-center justify-center gap-1.5 rounded-[9px] text-[13px] font-semibold transition-all",
                      !isLogin
                        ? "border border-card-border-strong bg-card text-foreground shadow-xs"
                        : "border border-transparent text-muted hover:text-foreground",
                    )}
                  >
                    {!isLogin && <span className="size-1.5 rounded-full bg-lime" />}
                    {t("Cont nou", "Create account")}
                  </Link>
                </div>

                {/* Card title block */}
                <div className="mb-6 space-y-1.5">
                  <p className="font-mono text-[10.5px] font-bold uppercase tracking-[0.12em] text-lime-text">
                    {t(eyebrowRo, eyebrowEn)}
                  </p>
                  <h1 className="text-[26px] font-extrabold leading-tight tracking-[-0.035em] sm:text-[28px]">
                    {t(titleRo, titleEn)}
                  </h1>
                  <p className="text-[13.5px] leading-relaxed text-soft">
                    {t(subtitleRo, subtitleEn)}
                  </p>
                </div>

                {/* Form slot */}
                {children}

                {/* Privacy & self-hosted reassurance strip */}
                <div className="mt-6 flex items-start gap-2.5 rounded-[12px] border border-card-border bg-inner/70 px-3.5 py-2.5 text-[12px] leading-relaxed text-muted">
                  <ShieldCheck className="mt-0.5 size-4 shrink-0 text-lime-text" />
                  <span>
                    {t(
                      "Datele tale rămân pe serverul tău. Sesiune securizată prin cookie HttpOnly, fără tracking extern.",
                      "Your data stays on your own server. Secured via HttpOnly cookies with zero third-party tracking.",
                    )}
                  </span>
                </div>
              </div>

              {/* Mobile-friendly quick links under the card */}
              <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-[12.5px] font-medium text-muted lg:hidden">
                <Link href="/" className="inline-flex items-center gap-1 transition-colors hover:text-foreground">
                  <ArrowLeft className="size-3.5" />
                  {t("Prezentare", "Overview")}
                </Link>
                <a
                  href={LINKS.androidReleases}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 transition-colors hover:text-lime-text"
                >
                  <Download className="size-3.5 text-lime-text" />
                  APK Android
                </a>
                <span className="inline-flex items-center gap-1 font-mono text-[11px] text-gold-text">
                  <Clock className="size-3" />
                  {t("iOS în lucru", "iOS in progress")}
                </span>
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

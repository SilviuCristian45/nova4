"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  BookOpen,
  Check,
  Clock,
  Copy,
  Download,
  Dumbbell,
  ExternalLink,
  Flame,
  HeartPulse,
  Lock,
  RefreshCw,
  Server,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Terminal,
  Timer,
  Trophy,
  Utensils,
  WifiOff,
  type LucideIcon,
} from "lucide-react";
import { BrandMark } from "./brand-mark";
import { LanguageSelector, useLanguage } from "./language-provider";
import { ThemeToggle } from "./theme-toggle";
import { buttonClass, cx } from "./ui";

function Github({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.69-3.87-1.54-3.87-1.54-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.47.11-3.05 0 0 .97-.31 3.17 1.18a11.03 11.03 0 0 1 5.78 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.58.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.42-2.69 5.39-5.26 5.68.41.36.78 1.06.78 2.14 0 1.54-.01 2.79-.01 3.17 0 .31.21.67.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
    </svg>
  );
}

const LINKS = {
  githubWeb: "https://github.com/SilviuCristian45/nova4",
  githubMobile: "https://github.com/SilviuCristian45/nova3",
  androidReleases: "https://github.com/SilviuCristian45/nova3/releases",
  opsRunbook: "https://github.com/SilviuCristian45/nova4/blob/main/docs/ops-runbook.md",
  nativeGuide: "https://github.com/SilviuCristian45/nova4/blob/main/docs/vps-native-deploy.md",
} as const;

type ShowcaseTab = "training" | "nutrition" | "coaching";
type DeployTab = "native" | "docker";

const DEPLOY_SNIPPETS: Record<DeployTab, { labelRo: string; labelEn: string; command: string; noteRo: string; noteEn: string }> = {
  native: {
    labelRo: "VPS 1 GB RAM (0 Docker)",
    labelEn: "1 GB RAM VPS (0 Docker)",
    command: `git clone https://github.com/SilviuCristian45/nova4.git && cd nova4
cp .env.deploy.example .env.deploy   # set VPS_HOST & VPS_DOMAIN
npm run vps:native:release           # build on PC -> atomic deploy + HTTPS`,
    noteRo: "Rulează nativ cu PostgreSQL + Node.js + Caddy (~400 MB RAM total), backup automat săptămânal și 0 compilare pe server.",
    noteEn: "Runs natively on PostgreSQL + Node.js + Caddy (~400 MB total RAM), weekly automated backups, and zero server-side compilation.",
  },
  docker: {
    labelRo: "Docker Compose",
    labelEn: "Docker Compose",
    command: `git clone https://github.com/SilviuCristian45/nova4.git && cd nova4
node scripts/gen-secrets.mjs
cp .env.example .env && docker compose up -d --build`,
    noteRo: "Stack complet în 5 servicii (PostgreSQL 17, MinIO S3, NestJS API, Next.js Web, Caddy HTTPS) sau mod All-in-One într-un singur container.",
    noteEn: "Full 5-service stack (PostgreSQL 17, MinIO S3, NestJS API, Next.js Web, Caddy HTTPS) or single-container All-in-One mode.",
  },
};

export function LandingPage() {
  const { t } = useLanguage();
  const [activeTab, setActiveTab] = useState<ShowcaseTab>("training");
  const [deployTab, setDeployTab] = useState<DeployTab>("native");
  const [copied, setCopied] = useState(false);

  async function copyCommand() {
    try {
      await navigator.clipboard.writeText(DEPLOY_SNIPPETS[deployTab].command);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable in insecure context.
    }
  }

  const tabs: Array<{
    id: ShowcaseTab;
    icon: LucideIcon;
    labelRo: string;
    labelEn: string;
    titleRo: string;
    titleEn: string;
    descRo: string;
    descEn: string;
    points: Array<{ ro: string; en: string }>;
    accent: "lime" | "coral" | "lilac";
  }> = [
    {
      id: "training",
      icon: Dumbbell,
      labelRo: "Forță + Cardio",
      labelEn: "Strength + Cardio",
      titleRo: "Un singur flux pentru greutăți, cardio și recorduri personale",
      titleEn: "One unified flow for weights, cardio, and personal records",
      descRo:
        "Construiește sesiuni combinate Forță + Cardio fără să pierzi seturi, cu cronometru care continuă în fundal, detecție instant de PR, estimare 1RM și librărie cu demonstrații GIF.",
      descEn:
        "Log combined Strength + Cardio sessions without losing sets, with a background-safe stopwatch, instant PR & 1RM detection, and an animated exercise GIF library.",
      points: [
        { ro: "Sesiuni mixte Forță + Cardio salvate și sincronizate împreună", en: "Combined Strength + Cardio sessions saved and synced together" },
        { ro: "Butoane rapide ±2.5 kg, „Copiază ultimul set” și 1-tap Duplică", en: "Quick ±2.5 kg steppers, Copy last set, and 1-tap Duplicate" },
        { ro: "Detectare automată PR, stagnare (plateau) și recomandări de progresie", en: "Automatic PR detection, plateau alerts, and progression targets" },
        { ro: "Carduri de rezumat stil Strava gata de partajat după fiecare sesiune", en: "Strava-style summary cards ready to share right after finishing" },
      ],
      accent: "lime",
    },
    {
      id: "nutrition",
      icon: Utensils,
      labelRo: "Nutriție & Check-in",
      labelEn: "Nutrition & Check-in",
      titleRo: "Jurnal alimentar rapid, obiective adaptive și recuperare zilnică",
      titleEn: "Fast food logging, adaptive targets, and daily readiness",
      descRo:
        "Scanează coduri de bare din Open Food Facts, calculează calorii și macro-uri adaptate la trendul real al greutății și corelează performanța cu somnul, hidratarea și oboseala.",
      descEn:
        "Scan barcodes via Open Food Facts, adapt calorie & macro targets to your real weight trend, and correlate training output with sleep, hydration, and fatigue.",
      points: [
        { ro: "Scanner coduri de bare + catalog offline + șabloane rapide de mese", en: "Barcode scanner + offline food catalog + reusable meal templates" },
        { ro: "Calorii & macro-uri recalculate automat după trendul greutății tale", en: "Adaptive calorie & macro targets driven by real weight trends" },
        { ro: "Check-in zilnic complet: apă (L), energie, sațietate, somn, oboseală, febră musculară, stres", en: "Full daily check-in: water (L), energy, satiety, sleep, fatigue, soreness, stress" },
        { ro: "Grafice multi-serie pentru progresie forță, greutate, pași și recuperare", en: "Multi-series charts for strength, body weight, steps, and recovery" },
      ],
      accent: "coral",
    },
    {
      id: "coaching",
      icon: Award,
      labelRo: "Coaching & Săli QR",
      labelEn: "Coaching & QR Gyms",
      titleRo: "De la sportiv solo la studio de antrenor și sală de fitness",
      titleEn: "From solo lifter to coaching studio and QR gym desk",
      descRo:
        "Activează rolul de antrenor cu un singur click pentru a crea programe multi-săptămână, planuri alimentare PDF și check-in-uri săptămânale cu poze criptate — plus modul complet de recepție sală cu QR.",
      descEn:
        "Activate the coach role in one click to build multi-week programs, PDF meal plans, and encrypted weekly photo check-ins — plus a complete QR gym check-in desk.",
      points: [
        { ro: "Programe pe săptămâni și zile pre-încărcate direct în logger-ul clientului", en: "Multi-week programs pre-loaded straight into the client's workout logger" },
        { ro: "Planuri alimentare structurate cu link public de share și export PDF", en: "Structured meal plans with revocable share links and PDF export" },
        { ro: "Check-in săptămânal cu poze criptate AES-256-GCM și feedback direct", en: "Weekly check-ins with AES-256-GCM encrypted photos and coach replies" },
        { ro: "Modul Sală de Fitness: poster QR rotativ, abonamente, înghețare și feed live", en: "Gym module: rotating QR check-in poster, subscriptions, freezes, and live feed" },
      ],
      accent: "lilac",
    },
  ];

  const currentTab = tabs.find((tab) => tab.id === activeTab) ?? tabs[0];

  const bentoCards: Array<{
    icon: LucideIcon;
    tone: "lime" | "coral" | "ice" | "lilac" | "gold";
    eyebrowRo: string;
    eyebrowEn: string;
    titleRo: string;
    titleEn: string;
    descRo: string;
    descEn: string;
  }> = [
    {
      icon: WifiOff,
      tone: "lime",
      eyebrowRo: "Zero semnal la subsol",
      eyebrowEn: "Zero gym signal",
      titleRo: "100% Offline-First",
      titleEn: "100% Offline-First",
      descRo: "Fiecare set se scrie întâi în SQLite local (Android) sau IndexedDB (PWA). Când revine netul, sync-ul bidirecțional împinge totul automat.",
      descEn: "Every set writes to local SQLite (Android) or IndexedDB (PWA) first. When signal returns, bidirectional sync reconciles automatically.",
    },
    {
      icon: Lock,
      tone: "ice",
      eyebrowRo: "Confidențialitate reală",
      eyebrowEn: "Real privacy",
      titleRo: "Poze criptate AES-256-GCM",
      titleEn: "AES-256-GCM Encrypted Photos",
      descRo: "Pozele de progres și check-in sunt criptate pe server cu chei derivate per obiect (HKDF) și nu sunt expuse niciodată prin URL-uri publice.",
      descEn: "Progress and check-in photos are encrypted at rest with per-object HKDF keys and never exposed through public URLs.",
    },
    {
      icon: Timer,
      tone: "gold",
      eyebrowRo: "Gândit pentru sală",
      eyebrowEn: "Built for the gym floor",
      titleRo: "Cronometru & Pauză fără întreruperi",
      titleEn: "Background-Proof Timers",
      descRo: "Treci în Spotify, blochezi ecranul sau schimbi ecranele — cronometrul pe bază de timestamp continuă exact, iar pauza notifică și vibrează la timp.",
      descEn: "Switch to Spotify, lock your phone, or jump tabs — timestamp-based timers never pause, and rest alerts vibrate right on schedule.",
    },
    {
      icon: Server,
      tone: "coral",
      eyebrowRo: "Ultra-ușor",
      eyebrowEn: "Ultra-lightweight",
      titleRo: "Rulează pe un VPS de 1 GB RAM",
      titleEn: "Runs on a 1 GB RAM VPS",
      descRo: "Mod nativ Linux fără Docker și fără compilare pe server (~400 MB RAM total) cu HTTPS automat Caddy și backup săptămânal integrat.",
      descEn: "Native Linux mode with zero Docker and zero server-side builds (~400 MB total RAM), automatic Caddy HTTPS, and weekly backups.",
    },
    {
      icon: BookOpen,
      tone: "lilac",
      eyebrowRo: "Tehnică clară",
      eyebrowEn: "Clear form",
      titleRo: "Librărie exerciții cu GIF-uri",
      titleEn: "Animated Exercise GIF Library",
      descRo: "Caută rapid după grupă musculară sau echipament și vezi demonstrația animată direct din logger, atât pe web cât și pe telefon.",
      descEn: "Filter by muscle group or equipment and preview animated form demonstrations right inside the logger on both web and mobile.",
    },
    {
      icon: RefreshCw,
      tone: "lime",
      eyebrowRo: "Portabilitate totală",
      eyebrowEn: "Zero lock-in",
      titleRo: "Export JSON & Google Drive",
      titleEn: "JSON Export & Google Drive",
      descRo: "Export și import complet într-un singur JSON deschis, plus backup automat opțional în Google Drive. Datele rămân ale tale pentru totdeauna.",
      descEn: "Full open JSON export/import plus optional automated Google Drive backups. Your training history stays yours forever.",
    },
  ];

  const toneBadgeClass = {
    lime: "bg-lime-soft text-lime-text border-lime-border",
    coral: "bg-coral-soft text-coral-text border-coral-border",
    ice: "bg-ice-soft text-ice-text border-ice-border",
    lilac: "bg-lilac-soft text-lilac-text border-lilac-border",
    gold: "bg-gold-soft text-gold-text border-gold-border",
  } as const;

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      {/* Sticky Glass Navigation Bar */}
      <header className="sticky top-0 z-40 border-b border-card-border bg-surface-glass backdrop-blur-md">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-5 lg:px-8">
          <Link href="/" className="inline-flex items-center gap-2.5 text-foreground transition-opacity hover:opacity-85">
            <BrandMark size="sm" />
            <span className="text-[17px] font-extrabold tracking-[-0.035em]">RepLog</span>
            <span className="hidden rounded-full border border-lime-border bg-lime-soft px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-lime-text sm:inline-flex">
              Open Source
            </span>
          </Link>

          <nav aria-label={t("Navigare principală", "Primary navigation")} className="hidden items-center gap-6 text-[13.5px] font-medium text-soft md:flex">
            <a href="#features" className="transition-colors hover:text-foreground">
              {t("Funcționalități", "Features")}
            </a>
            <a href="#mobile" className="transition-colors hover:text-foreground">
              {t("Aplicația Android", "Android APK")}
            </a>
            <a href="#self-hosted" className="transition-colors hover:text-foreground">
              {t("Self-Hosted", "Self-Hosted")}
            </a>
            <a
              href={LINKS.githubWeb}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 transition-colors hover:text-foreground"
            >
              <Github className="size-4" />
              GitHub
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <div className="hidden items-center gap-1.5 sm:flex">
              <LanguageSelector compact />
              <ThemeToggle compact />
            </div>
            <Link
              href="/login"
              className={buttonClass({ variant: "outline", small: true, className: "px-3 text-[13px]" })}
            >
              {t("Autentificare", "Sign in")}
            </Link>
            <Link
              href="/register"
              className={buttonClass({ small: true, className: "px-3.5 text-[13px]" })}
            >
              {t("Creează cont", "Get started")}
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* HERO SECTION */}
        <section className="relative overflow-hidden border-b border-card-border">
          {/* Subtle ambient radial glow */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 left-1/2 h-[420px] w-[760px] -translate-x-1/2 rounded-full bg-lime-soft blur-[110px]"
          />

          <div className="relative mx-auto flex w-full max-w-6xl flex-col gap-10 px-5 pt-12 pb-16 sm:pt-16 sm:pb-20 lg:px-8 lg:pt-20">
            {/* Mobile language & theme quick controls */}
            <div className="flex items-center justify-between gap-2 sm:hidden">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-lime-border bg-lime-soft px-2.5 py-1 font-mono text-[10.5px] font-bold uppercase tracking-[0.08em] text-lime-text">
                <span className="size-1.5 rounded-full bg-lime" />
                Open-Source · Self-Hosted
              </span>
              <div className="flex items-center gap-1.5">
                <LanguageSelector compact />
                <ThemeToggle compact />
              </div>
            </div>

            <div className="mx-auto flex max-w-3xl flex-col items-center gap-5 text-center">
              <span className="hidden items-center gap-2 rounded-full border border-lime-border bg-lime-soft px-3.5 py-1 font-mono text-[11px] font-bold uppercase tracking-[0.09em] text-lime-text sm:inline-flex">
                <span className="size-2 rounded-full bg-lime" />
                {t(
                  "Open-Source · Self-Hosted · Offline-First Android + Web",
                  "Open-Source · Self-Hosted · Offline-First Android + Web",
                )}
              </span>

              <h1 className="text-[36px] font-extrabold leading-[1.06] tracking-[-0.04em] sm:text-[52px] lg:text-[60px]">
                {t(
                  "Sistemul tău complet pentru forță, nutriție și progres.",
                  "Your complete operating system for strength, nutrition, and progress.",
                )}{" "}
                <span className="text-lime-text">
                  {t("100% deschis și al tău.", "100% open and yours.")}
                </span>
              </h1>

              <p className="max-w-2xl text-[15.5px] leading-relaxed text-soft sm:text-[17px]">
                {t(
                  "RepLog combină antrenamente Forță + Cardio, PR-uri automate, jurnal alimentar cu scanner de coduri de bare, check-in zilnic, poze criptate și Coaching Hub — rulat pe propriul tău server sau offline pe Android, fără abonamente și fără tracking.",
                  "RepLog unites Strength + Cardio logging, automatic PRs, barcode nutrition tracking, daily readiness check-ins, encrypted progress photos, and a Coaching Hub — self-hosted on your own server or offline on Android, with zero subscriptions and zero tracking.",
                )}
              </p>

              {/* Primary Auth CTAs */}
              <div className="mt-1 flex w-full flex-col justify-center gap-2.5 sm:w-auto sm:flex-row">
                <Link href="/register" className={buttonClass({ large: true, className: "px-6" })}>
                  {t("Creează cont gratuit", "Create free account")}
                  <ArrowRight className="size-4" />
                </Link>
                <Link href="/login" className={buttonClass({ variant: "secondary", large: true, className: "px-6" })}>
                  {t("Am deja cont · Autentificare", "Sign in to your account")}
                </Link>
              </div>

              {/* Open Source & APK Direct Action Pills */}
              <div className="mt-1 flex flex-wrap items-center justify-center gap-2 text-[12.5px] font-semibold">
                <a
                  href={LINKS.androidReleases}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-card-border bg-card px-3.5 py-2 text-foreground transition-colors hover:border-lime-border hover:bg-lime-soft"
                >
                  <Download className="size-3.5 text-lime-text" />
                  {t("Descarcă APK Android (Releases)", "Download Android APK (Releases)")}
                  <ExternalLink className="size-3 text-muted" />
                </a>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-gold-border bg-gold-soft px-3.5 py-2 text-gold-text">
                  <Clock className="size-3.5" />
                  {t("iOS · În lucru", "iOS · In progress")}
                </span>
                <a
                  href={LINKS.githubWeb}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-card-border bg-card px-3.5 py-2 text-soft transition-colors hover:border-card-border-strong hover:text-foreground"
                >
                  <Github className="size-3.5" />
                  {t("GitHub Web & API", "GitHub Web & API")}
                  <span className="font-mono text-[11px] text-muted">nova4</span>
                </a>
                <a
                  href={LINKS.githubMobile}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-card-border bg-card px-3.5 py-2 text-soft transition-colors hover:border-card-border-strong hover:text-foreground"
                >
                  <Smartphone className="size-3.5" />
                  {t("GitHub Android", "GitHub Android")}
                  <span className="font-mono text-[11px] text-muted">nova3</span>
                </a>
              </div>
            </div>

            {/* Hero Showcase Visual */}
            <div className="relative mx-auto w-full max-w-5xl">
              <div className="surface-card overflow-hidden rounded-[22px] border border-card-border-strong bg-black p-1.5 sm:p-2">
                <div className="relative overflow-hidden rounded-[16px] bg-black">
                  <img
                    src="/landing/hero-showcase.jpg"
                    alt={t(
                      "RepLog Web Dashboard și aplicația Android cu grafice de progres, antrenament Push + Cardio și cronometru live",
                      "RepLog Web Dashboard and Android app showing strength charts, Push + Cardio session, and live stopwatch",
                    )}
                    className="aspect-video w-full object-cover"
                  />
                  {/* Bottom subtle gradient with telemetry highlights */}
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
                  <div className="absolute inset-x-3 bottom-3 flex flex-wrap items-center justify-between gap-2 sm:inset-x-5 sm:bottom-4">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/75 px-2.5 py-1 font-mono text-[11px] font-semibold text-white backdrop-blur-md">
                        <span className="size-1.5 rounded-full bg-lime" />
                        Web + Android Sync
                      </span>
                      <span className="hidden items-center gap-1.5 rounded-full border border-white/15 bg-black/75 px-2.5 py-1 font-mono text-[11px] font-semibold text-white/90 backdrop-blur-md sm:inline-flex">
                        <ShieldCheck className="size-3 text-lime" />
                        AES-256-GCM
                      </span>
                    </div>
                    <span className="rounded-full border border-white/15 bg-black/75 px-2.5 py-1 font-mono text-[11px] font-semibold text-lime backdrop-blur-md">
                      0 € / {t("lună", "mo")} · Self-Hosted
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* 4-column Telemetry Proof Strip */}
            <div className="mx-auto grid w-full max-w-5xl grid-cols-2 gap-3 lg:grid-cols-4">
              {[
                {
                  val: "100%",
                  labelRo: "Open-Source & Self-Hosted",
                  labelEn: "Open-Source & Self-Hosted",
                  subRo: "Cod complet pe GitHub",
                  subEn: "Full source on GitHub",
                },
                {
                  val: "~400 MB",
                  labelRo: "RAM total pe VPS nativ",
                  labelEn: "Total RAM on native VPS",
                  subRo: "Rulează pe 1 GB VPS fără Docker",
                  subEn: "Runs on 1 GB VPS without Docker",
                },
                {
                  val: "AES-256",
                  labelRo: "Criptare poze progres",
                  labelEn: "Progress photo encryption",
                  subRo: "Chei HKDF per obiect la rest",
                  subEn: "Per-object HKDF keys at rest",
                },
                {
                  val: "Offline",
                  labelRo: "SQLite local + Cloud Sync",
                  labelEn: "Local SQLite + Cloud Sync",
                  subRo: "Zero semnal necesar în sală",
                  subEn: "Zero signal needed in the gym",
                },
              ].map((stat) => (
                <div
                  key={stat.val}
                  className="surface-card flex flex-col gap-1 rounded-[16px] border border-card-border bg-card p-4"
                >
                  <span className="font-mono text-[24px] font-extrabold tracking-[-0.03em] text-lime-text sm:text-[26px]">
                    {stat.val}
                  </span>
                  <span className="text-[13.5px] font-bold tracking-[-0.015em] text-foreground">
                    {t(stat.labelRo, stat.labelEn)}
                  </span>
                  <span className="text-[12px] text-muted">{t(stat.subRo, stat.subEn)}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* INTERACTIVE FEATURE SHOWCASE + BENTO GRID */}
        <section id="features" className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-5 py-16 lg:px-8 lg:py-20">
          <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div className="max-w-2xl space-y-2">
              <p className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-lime-text">
                {t("Construit pentru antrenament real", "Engineered for real training")}
              </p>
              <h2 className="text-[28px] font-extrabold leading-tight tracking-[-0.035em] sm:text-[36px]">
                {t(
                  "Tot ce ai nevoie într-o singură platformă — fără reclame, fără paywall.",
                  "Everything you need in one platform — no ads, no paywalls.",
                )}
              </h2>
            </div>

            {/* Interactive Tab Switcher */}
            <div className="inline-flex self-start rounded-[12px] border border-card-border bg-inner p-1">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const active = tab.id === activeTab;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={cx(
                      "inline-flex items-center gap-1.5 rounded-[8px] px-3 py-2 text-[12.5px] font-semibold transition-all",
                      active
                        ? "bg-card text-foreground shadow-sm"
                        : "text-muted hover:text-foreground",
                    )}
                  >
                    <Icon className={cx("size-3.5", active && "text-lime-text")} />
                    <span>{t(tab.labelRo, tab.labelEn)}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Pillar Spotlight Card */}
          <div className="surface-card grid grid-cols-1 gap-6 rounded-[20px] border border-card-border bg-card p-6 sm:p-8 lg:grid-cols-12 lg:items-center">
            <div className="space-y-4 lg:col-span-6">
              <span
                className={cx(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[11px] font-bold uppercase tracking-[0.08em]",
                  toneBadgeClass[currentTab.accent],
                )}
              >
                <currentTab.icon className="size-3.5" />
                {t(currentTab.labelRo, currentTab.labelEn)}
              </span>
              <h3 className="text-[22px] font-bold leading-snug tracking-[-0.03em] sm:text-[26px]">
                {t(currentTab.titleRo, currentTab.titleEn)}
              </h3>
              <p className="text-[14.5px] leading-relaxed text-soft">
                {t(currentTab.descRo, currentTab.descEn)}
              </p>
              <div className="pt-1">
                <Link href="/register" className={buttonClass({ small: true })}>
                  {t("Testează acum gratuit", "Try it free now")}
                  <ArrowRight className="size-3.5" />
                </Link>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 lg:col-span-6">
              {currentTab.points.map((point, idx) => (
                <div
                  key={idx}
                  className="flex items-start gap-3 rounded-[12px] border border-card-border bg-inner px-4 py-3.5"
                >
                  <span className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-lime text-on-solid">
                    <Check className="size-3" strokeWidth={3} />
                  </span>
                  <span className="text-[13.5px] font-medium leading-snug text-foreground">
                    {t(point.ro, point.en)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* 6-card Bento Feature Grid */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {bentoCards.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.titleEn}
                  className="surface-card flex flex-col gap-3 rounded-[18px] border border-card-border bg-card p-5 transition-colors hover:border-card-border-strong"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={cx(
                        "inline-flex size-10 items-center justify-center rounded-[11px] border",
                        toneBadgeClass[item.tone],
                      )}
                    >
                      <Icon className="size-5" />
                    </span>
                    <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">
                      {t(item.eyebrowRo, item.eyebrowEn)}
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="text-[16px] font-bold tracking-[-0.02em] text-foreground">
                      {t(item.titleRo, item.titleEn)}
                    </h3>
                    <p className="text-[13.5px] leading-relaxed text-soft">
                      {t(item.descRo, item.descEn)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* ANDROID APP SPOTLIGHT */}
        <section id="mobile" className="border-y border-card-border bg-card/55">
          <div className="mx-auto grid w-full max-w-6xl grid-cols-1 items-center gap-10 px-5 py-16 lg:grid-cols-12 lg:px-8 lg:py-20">
            <div className="lg:col-span-6">
              <div className="surface-card overflow-hidden rounded-[22px] border border-card-border-strong bg-black p-1.5">
                <div className="relative overflow-hidden rounded-[16px]">
                  <img
                    src="/landing/mobile-gym.jpg"
                    alt={t(
                      "Aplicația Android RepLog (nova3) în sală, cu cronometru live, seturi și timer de pauză",
                      "RepLog Android app (nova3) in the gym with live stopwatch, sets, and rest timer",
                    )}
                    className="aspect-[4/3] w-full object-cover"
                  />
                  <span className="absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/75 px-3 py-1 font-mono text-[11px] font-semibold text-lime backdrop-blur-md">
                    <Smartphone className="size-3.5" />
                    Android APK · nova3
                  </span>
                  <span className="absolute top-3 right-3 inline-flex items-center gap-1.5 rounded-full border border-gold/40 bg-black/75 px-3 py-1 font-mono text-[11px] font-semibold text-gold backdrop-blur-md">
                    <Clock className="size-3" />
                    {t("iOS · În lucru", "iOS · In progress")}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-5 lg:col-span-6">
              <div className="space-y-2">
                <p className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-coral-text">
                  {t("Aplicație mobilă · Android Live · iOS în lucru", "Mobile App · Android Live · iOS in progress")}
                </p>
                <h2 className="text-[28px] font-extrabold leading-tight tracking-[-0.035em] sm:text-[34px]">
                  {t(
                    "Concepută pentru sala de forță. Funcționează fără semnal, sincronizează instant.",
                    "Built for the gym floor. Works with zero signal, syncs instantly.",
                  )}
                </h2>
                <p className="text-[14.5px] leading-relaxed text-soft">
                  {t(
                    "Aplicația mobilă RepLog (nova3) rulează 100% nativ pe SQLite: poți să o folosești complet offline fără cont sau să o conectezi cu 1 click la serverul tău RepLog pentru sincronizare bidirecțională cu web-ul.",
                    "RepLog Mobile (nova3) runs 100% natively on SQLite: use it completely offline with no account, or link it to your RepLog server in one tap for seamless two-way web sync.",
                  )}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {[
                  { icon: Flame, ro: "Forță + Cardio în aceeași sesiune", en: "Strength + Cardio in one session" },
                  { icon: Timer, ro: "Cronometru care nu se oprește în fundal", en: "Background-safe stopwatch & rest timer" },
                  { icon: Trophy, ro: "Detecție PR + 1-tap Duplică set", en: "PR celebrations + 1-tap Duplicate set" },
                  { icon: HeartPulse, ro: "Check-in zilnic complet & scanner coduri", en: "Full daily check-in & barcode scanner" },
                ].map((feat) => (
                  <div
                    key={feat.en}
                    className="flex items-center gap-2.5 rounded-[12px] border border-card-border bg-card px-3.5 py-2.5 text-[13px] font-medium"
                  >
                    <feat.icon className="size-4 shrink-0 text-lime-text" />
                    <span>{t(feat.ro, feat.en)}</span>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <a
                  href={LINKS.androidReleases}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonClass({ large: true })}
                >
                  <Download className="size-4" />
                  {t("Descarcă APK (GitHub Releases)", "Download APK (GitHub Releases)")}
                </a>
                <a
                  href={LINKS.githubMobile}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonClass({ variant: "secondary", large: true })}
                >
                  <Github className="size-4" />
                  {t("Vezi codul nova3", "View nova3 source")}
                </a>
              </div>

              <div className="flex items-start gap-2.5 rounded-[14px] border border-gold-border bg-gold-soft px-3.5 py-3 text-[12.5px] leading-relaxed text-foreground">
                <Clock className="mt-0.5 size-4 shrink-0 text-gold-text" />
                <p>
                  <span className="font-semibold text-gold-text">
                    {t("iOS este încă în lucru: ", "iOS is still in progress: ")}
                  </span>
                  <span className="text-soft">
                    {t(
                      "build-ul nativ pentru iPhone/iPad este în dezvoltare. Până la lansare, poți instala RepLog Web (PWA) direct pe ecranul principal din Safari.",
                      "the native iPhone/iPad build is currently in development. In the meantime, you can install RepLog Web (PWA) straight to your home screen from Safari.",
                    )}
                  </span>
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* SELF-HOSTED & OPEN SOURCE ARCHITECTURE */}
        <section id="self-hosted" className="mx-auto grid w-full max-w-6xl grid-cols-1 items-center gap-10 px-5 py-16 lg:grid-cols-12 lg:px-8 lg:py-20">
          <div className="order-2 flex flex-col gap-5 lg:order-1 lg:col-span-6">
            <div className="space-y-2">
              <p className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-ice-text">
                {t("Deschis, Transparent & Self-Hosted", "Open-Source, Transparent & Self-Hosted")}
              </p>
              <h2 className="text-[28px] font-extrabold leading-tight tracking-[-0.035em] sm:text-[34px]">
                {t(
                  "Găzduiește-ți propria instanță în 5 minute. Chiar și pe un VPS gratuit de 1 GB RAM.",
                  "Self-host your own instance in 5 minutes. Even on a free 1 GB RAM VPS.",
                )}
              </h2>
              <p className="text-[14.5px] leading-relaxed text-soft">
                {t(
                  "Fără cloud-uri opace, fără Firebase, fără Supabase. Tot codul — backend NestJS 11, PostgreSQL, Next.js 16, aplicația Android și scripturile de deploy/backup/migrare — este public pe GitHub.",
                  "No opaque clouds, no Firebase, no Supabase lock-in. The entire stack — NestJS 11 API, PostgreSQL, Next.js 16 Web, Android app, and ops/backup/migration scripts — is open on GitHub.",
                )}
              </p>
            </div>

            {/* Interactive Copyable Deploy Terminal */}
            <div className="surface-card overflow-hidden rounded-[16px] border border-card-border bg-card">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-card-border bg-inner px-3.5 py-2.5">
                <div className="flex items-center gap-1.5">
                  <Terminal className="size-3.5 text-lime-text" />
                  {(["native", "docker"] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setDeployTab(mode)}
                      className={cx(
                        "rounded-[7px] px-2.5 py-1 font-mono text-[11px] font-semibold transition-colors",
                        deployTab === mode
                          ? "bg-card text-foreground shadow-sm"
                          : "text-muted hover:text-foreground",
                      )}
                    >
                      {t(DEPLOY_SNIPPETS[mode].labelRo, DEPLOY_SNIPPETS[mode].labelEn)}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => void copyCommand()}
                  className="inline-flex items-center gap-1 rounded-[7px] border border-card-border bg-card px-2.5 py-1 font-mono text-[11px] font-semibold text-soft transition-colors hover:text-foreground"
                >
                  {copied ? <Check className="size-3 text-lime-text" /> : <Copy className="size-3" />}
                  {copied ? t("Copiat!", "Copied!") : t("Copiază", "Copy")}
                </button>
              </div>
              <pre className="overflow-x-auto bg-black px-4 py-3.5 font-mono text-[12px] leading-relaxed text-white/90">
                <code>{DEPLOY_SNIPPETS[deployTab].command}</code>
              </pre>
              <div className="border-t border-card-border bg-inner/60 px-4 py-2.5 text-[12px] text-muted">
                {t(DEPLOY_SNIPPETS[deployTab].noteRo, DEPLOY_SNIPPETS[deployTab].noteEn)}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <a
                href={LINKS.githubWeb}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonClass({ variant: "secondary" })}
              >
                <Github className="size-4" />
                {t("Repository GitHub (nova4)", "GitHub Repository (nova4)")}
              </a>
              <a
                href={LINKS.opsRunbook}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonClass({ variant: "outline" })}
              >
                <BookOpen className="size-4" />
                {t("Documentație Self-Hosting & Ops", "Self-Hosting & Ops Docs")}
                <ExternalLink className="size-3.5 text-muted" />
              </a>
            </div>
          </div>

          <div className="order-1 lg:order-2 lg:col-span-6">
            <div className="surface-card overflow-hidden rounded-[22px] border border-card-border-strong bg-black p-1.5">
              <div className="relative overflow-hidden rounded-[16px]">
                <img
                  src="/landing/selfhosted-vault.jpg"
                  alt={t(
                    "Arhitectura privată self-hosted RepLog: PostgreSQL, stocare criptată AES-256-GCM, sync mobil SQLite și Caddy HTTPS",
                    "RepLog private self-hosted architecture: PostgreSQL, AES-256-GCM encrypted vault, SQLite mobile sync, and Caddy HTTPS",
                  )}
                  className="aspect-[4/3] w-full object-cover"
                />
                <div className="absolute inset-x-3 bottom-3 flex flex-wrap gap-1.5">
                  {["PostgreSQL", "NestJS 11", "Next.js 16", "Caddy HTTPS", "Zero Lock-in"].map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full border border-white/15 bg-black/75 px-2.5 py-1 font-mono text-[10.5px] font-semibold text-white/90 backdrop-blur-md"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* FINAL CTA BANNER */}
        <section className="mx-auto w-full max-w-6xl px-5 pb-16 lg:px-8 lg:pb-20">
          <div className="relative overflow-hidden rounded-[24px] border border-card-border-strong bg-black px-6 py-12 text-center text-white sm:px-12 sm:py-14">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-24 left-1/2 h-64 w-[520px] -translate-x-1/2 rounded-full bg-lime/25 blur-[90px]"
            />
            <div className="relative mx-auto flex max-w-2xl flex-col items-center gap-4">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-lime">
                <Sparkles className="size-3.5" />
                {t("Începe azi, fără card bancar", "Start today, no credit card")}
              </span>
              <h2 className="text-[28px] font-extrabold leading-tight tracking-[-0.035em] sm:text-[38px]">
                {t(
                  "Fiecare set contează. Păstrează-ți progresul sub control total.",
                  "Every set counts. Keep your progress under your own roof.",
                )}
              </h2>
              <p className="text-[14.5px] leading-relaxed text-white/75">
                {t(
                  "Creează-ți un cont pe această instanță, descarcă aplicația Android APK sau pornește propriul tău server RepLog direct din GitHub.",
                  "Create an account on this instance, download the Android APK, or deploy your own RepLog server straight from GitHub.",
                )}
              </p>
              <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
                <Link href="/register" className={buttonClass({ large: true, className: "px-6" })}>
                  {t("Creează cont acum", "Create account now")}
                  <ArrowRight className="size-4" />
                </Link>
                <Link
                  href="/login"
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-[12px] border border-white/20 bg-white/10 px-5 text-[14px] font-semibold text-white transition-colors hover:bg-white/15"
                >
                  {t("Autentificare", "Sign in")}
                </Link>
                <a
                  href={LINKS.androidReleases}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-[12px] border border-white/20 bg-transparent px-5 text-[14px] font-semibold text-white transition-colors hover:border-lime/60 hover:text-lime"
                >
                  <Download className="size-4" />
                  {t("APK Android", "Android APK")}
                </a>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* FOOTER */}
      <footer className="border-t border-card-border bg-card/50">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-5 py-8 sm:flex-row sm:items-center sm:justify-between lg:px-8">
          <div className="flex items-center gap-3">
            <BrandMark size="sm" />
            <div>
              <p className="text-[14px] font-bold tracking-[-0.02em]">RepLog OS</p>
              <p className="text-[12px] text-muted">
                {t("Open-source, self-hosted & offline-first fitness tracker.", "Open-source, self-hosted & offline-first fitness tracker.")}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] font-medium text-soft">
            <Link href="/login" className="transition-colors hover:text-foreground">
              {t("Autentificare", "Sign in")}
            </Link>
            <Link href="/register" className="transition-colors hover:text-foreground">
              {t("Înregistrare", "Register")}
            </Link>
            <a href={LINKS.githubWeb} target="_blank" rel="noopener noreferrer" className="transition-colors hover:text-foreground">
              GitHub Web
            </a>
            <a href={LINKS.githubMobile} target="_blank" rel="noopener noreferrer" className="transition-colors hover:text-foreground">
              GitHub Android
            </a>
            <a href={LINKS.androidReleases} target="_blank" rel="noopener noreferrer" className="transition-colors hover:text-foreground">
              APK Releases
            </a>
            <span className="inline-flex items-center gap-1 font-mono text-[11.5px] text-gold-text">
              <Clock className="size-3" />
              {t("iOS în lucru", "iOS in progress")}
            </span>
            <a href={LINKS.nativeGuide} target="_blank" rel="noopener noreferrer" className="transition-colors hover:text-foreground">
              Self-Hosting
            </a>
            <Link href="/privacy" className="transition-colors hover:text-foreground">
              {t("Confidențialitate", "Privacy")}
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

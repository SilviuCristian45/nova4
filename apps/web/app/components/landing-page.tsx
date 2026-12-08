"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Code2,
  Copy,
  Database,
  Download,
  Dumbbell,
  ExternalLink,
  Flame,
  HeartPulse,
  Layers,
  Lock,
  Maximize2,
  Pause,
  Play,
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
  X,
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
  mobileOpsGuide: "https://github.com/SilviuCristian45/nova3/blob/main/docs/ops-mobile.md",
} as const;

type PageTab = "product" | "dev";
type ShowcaseTab = "training" | "nutrition" | "coaching";
type DeployTab = "native" | "docker";

interface ProductSlide {
  id: string;
  src: string;
  route: string;
  tabRo: string;
  tabEn: string;
  titleRo: string;
  titleEn: string;
  descRo: string;
  descEn: string;
  chipsRo: string[];
  chipsEn: string[];
  icon: LucideIcon;
  tone: "lime" | "coral" | "ice" | "gold";
}

const PRODUCT_SLIDES: ProductSlide[] = [
  {
    id: "dashboard",
    src: "/landing/screens/screen-dashboard.png",
    route: "replog / overview",
    tabRo: "Dashboard",
    tabEn: "Dashboard",
    titleRo: "Tot progresul zilei dintr-o singură privire",
    titleEn: "Your entire training day at a single glance",
    descRo:
      "Vezi ritmul săptămânal, volumul ridicat, caloriile rămase, check-in-ul zilnic (somn, greutate, apă, pași) și următorul antrenament din program.",
    descEn:
      "See your weekly rhythm, lifted volume, remaining calories, daily check-in (sleep, bodyweight, water, steps), and next scheduled workout.",
    chipsRo: ["Ritm 7 zile", "Streak săptămânal", "Check-in zilnic"],
    chipsEn: ["7-day rhythm", "Weekly streak", "Daily readiness"],
    icon: Sparkles,
    tone: "lime",
  },
  {
    id: "workout",
    src: "/landing/screens/screen-workout.png",
    route: "replog / workouts / active",
    tabRo: "Forță + Cardio",
    tabEn: "Strength + Cardio",
    titleRo: "Greutăți + Cardio în aceeași sesiune, fără compromisuri",
    titleEn: "Weights + Cardio in one unified session",
    descRo:
      "Loghează rapid seturile cu steppere ±2.5 kg, RIR, detecție automată de PR și adaugă blocul de cardio la final fără să pierzi niciun set. Cronometrul continuă și în fundal.",
    descEn:
      "Log sets fast with ±2.5 kg steppers, RIR, automatic PR badges, and attach your cardio finisher in the same session. Timers keep running even in background.",
    chipsRo: ["Forță + Cardio", "PR automat", "Timer în fundal"],
    chipsEn: ["Strength + Cardio", "Auto PRs", "Background timer"],
    icon: Dumbbell,
    tone: "coral",
  },
  {
    id: "nutrition",
    src: "/landing/screens/screen-nutrition.png",
    route: "replog / nutrition",
    tabRo: "Nutriție & Macro",
    tabEn: "Nutrition & Macros",
    titleRo: "Calorii, macro-uri și mese repetate la un singur tap",
    titleEn: "Calories, macros, and 1-tap meal logging",
    descRo:
      "Urmărește proteinele, carbohidrații și grăsimile în timp real, scanează coduri de bare pe mobil și sincronizează automat planurile alimentare de la antrenor.",
    descEn:
      "Track protein, carbs, and fats in real time, scan food barcodes on mobile, and automatically sync coach-assigned meal plans.",
    chipsRo: ["Scanner coduri", "Ținte macro", "Planuri alimentare"],
    chipsEn: ["Barcode scan", "Macro targets", "Meal plans"],
    icon: Utensils,
    tone: "ice",
  },
  {
    id: "progress",
    src: "/landing/screens/screen-progress.png",
    route: "replog / progress & records",
    tabRo: "Progres & PR-uri",
    tabEn: "Progress & PRs",
    titleRo: "Evoluție clară pe e1RM, recorduri și volum pe grupe musculare",
    titleEn: "Clear e1RM trends, personal records, and muscle balance",
    descRo:
      "Grafice curate pentru estimarea 1RM pe fiecare exercițiu, perete de recorduri personale actualizat automat și distribuția seturilor săptămânale pe grupe musculare.",
    descEn:
      "Clean estimated-1RM progression charts per lift, an automatically updated Personal Records wall, and weekly set balance per muscle group.",
    chipsRo: ["Curbă e1RM", "Perete PR-uri", "Seturi / grupă"],
    chipsEn: ["e1RM curve", "PR wall", "Sets per muscle"],
    icon: Trophy,
    tone: "gold",
  },
];

const DEPLOY_SNIPPETS: Record<
  DeployTab,
  { labelRo: string; labelEn: string; command: string; noteRo: string; noteEn: string }
> = {
  native: {
    labelRo: "Server Linux nativ (1 GB RAM · 0 Docker)",
    labelEn: "Native Linux Server (1 GB RAM · 0 Docker)",
    command: `git clone https://github.com/SilviuCristian45/nova4.git && cd nova4
cp .env.deploy.example .env.deploy   # set VPS_HOST & VPS_DOMAIN (orice provider)
npm run vps:native:release           # build local -> deploy atomic + HTTPS automat`,
    noteRo:
      "Rulează nativ pe orice VPS Ubuntu/Debian, server dedicat sau homelab (~380 MB RAM total), cu PostgreSQL + Node.js + Caddy HTTPS și backup săptămânal integrat.",
    noteEn:
      "Runs natively on any Ubuntu/Debian VPS, dedicated box, or homelab (~380 MB total RAM) with PostgreSQL + Node.js + Caddy HTTPS and built-in weekly backups.",
  },
  docker: {
    labelRo: "Docker Compose (oriunde)",
    labelEn: "Docker Compose (anywhere)",
    command: `git clone https://github.com/SilviuCristian45/nova4.git && cd nova4
cp .env.example .env
docker compose up -d --build`,
    noteRo:
      "Ideal pentru servere cu Docker, homelab, Raspberry Pi sau dezvoltare locală — PostgreSQL, API NestJS, Web Next.js și proxy pornite dintr-o singură comandă.",
    noteEn:
      "Ideal for any Docker host, homelab, Raspberry Pi, or local development — PostgreSQL, NestJS API, Next.js Web, and reverse proxy in one command.",
  },
};

export function LandingPage() {
  const { t } = useLanguage();
  const [pageTab, setPageTab] = useState<PageTab>("product");
  const [activeTab, setActiveTab] = useState<ShowcaseTab>("training");
  const [deployTab, setDeployTab] = useState<DeployTab>("native");
  const [copied, setCopied] = useState(false);

  // Interactive Product Screenshot Slider state
  const [slideIdx, setSlideIdx] = useState(0);
  const [autoPlay, setAutoPlay] = useState(true);
  const [sliderHovered, setSliderHovered] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const touchStartX = useRef<number | null>(null);

  // Sync page tab with URL hash (#dev) so deep links open the Dev tab directly
  useEffect(() => {
    const syncHash = () => {
      if (window.location.hash === "#dev" || window.location.hash === "#self-hosted") {
        setPageTab("dev");
      }
    };
    syncHash();
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
  }, []);

  // Auto-advance screenshot slider gently when on Product tab and not paused/hovered/zoomed
  useEffect(() => {
    if (pageTab !== "product" || !autoPlay || sliderHovered || lightboxOpen) return;
    const id = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % PRODUCT_SLIDES.length);
    }, 6000);
    return () => window.clearInterval(id);
  }, [pageTab, autoPlay, sliderHovered, lightboxOpen]);

  // Keyboard navigation when lightbox is open
  useEffect(() => {
    if (!lightboxOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxOpen(false);
      if (e.key === "ArrowRight") setSlideIdx((prev) => (prev + 1) % PRODUCT_SLIDES.length);
      if (e.key === "ArrowLeft") setSlideIdx((prev) => (prev - 1 + PRODUCT_SLIDES.length) % PRODUCT_SLIDES.length);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightboxOpen]);

  function switchPageTab(next: PageTab) {
    setPageTab(next);
    if (typeof window !== "undefined") {
      const nextUrl = next === "dev" ? "/#dev" : "/";
      window.history.replaceState(null, "", nextUrl);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  function stepSlide(delta: number) {
    setSlideIdx((prev) => (prev + delta + PRODUCT_SLIDES.length) % PRODUCT_SLIDES.length);
  }

  async function copyDeployCommand() {
    try {
      await navigator.clipboard.writeText(DEPLOY_SNIPPETS[deployTab].command);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  }

  const currentSlide = PRODUCT_SLIDES[slideIdx];

  const showcaseItems: Record<
    ShowcaseTab,
    {
      labelRo: string;
      labelEn: string;
      icon: LucideIcon;
      badgeRo: string;
      badgeEn: string;
      titleRo: string;
      titleEn: string;
      descRo: string;
      descEn: string;
      bullets: { ro: string; en: string }[];
      metrics: { value: string; labelRo: string; labelEn: string }[];
    }
  > = {
    training: {
      labelRo: "Forță + Cardio",
      labelEn: "Strength + Cardio",
      icon: Dumbbell,
      badgeRo: "Sesiuni hibride fără compromisuri",
      badgeEn: "Hybrid sessions without compromise",
      titleRo: "Un singur flux pentru greutăți, cardio și recorduri personale",
      titleEn: "One unified flow for weights, cardio, and personal records",
      descRo:
        "Loghează seturile cu greutate, repetări, RIR și tipul setului (încălzire, lucru, drop-set), apoi adaugă banda sau bicicleta în aceeași sesiune — cu detecție automată de PR și cronometru care nu se oprește în fundal.",
      descEn:
        "Log sets with weight, reps, RIR, and set tags (warm-up, working, drop-set), then add treadmill or cycling in the exact same session — with automatic PR detection and background-proof timers.",
      bullets: [
        { ro: "Mod combinat Forță + Cardio salvat integral într-o singură sesiune", en: "Combined Strength + Cardio saved together in one session" },
        { ro: "Cronometru & timer de pauză exact chiar și când schimbi aplicația", en: "Stopwatch & rest timer stay accurate even when switching apps" },
        { ro: "Steppere ±2.5 kg, duplicare set la 1 tap și GIF-uri animate la exerciții", en: "±2.5 kg steppers, 1-tap duplicate set, and animated exercise GIFs" },
      ],
      metrics: [
        { value: "e1RM", labelRo: "Grafice progres & PR-uri automate", labelEn: "Progression charts & auto PRs" },
        { value: "1-tap", labelRo: "Duplică sau copiază ultimul set", labelEn: "Duplicate or copy last set" },
        { value: "Offline", labelRo: "Funcționează în sală fără semnal", labelEn: "Works in the gym with zero signal" },
      ],
    },
    nutrition: {
      labelRo: "Nutriție & Check-in",
      labelEn: "Nutrition & Check-in",
      icon: Utensils,
      badgeRo: "Calorii, macro-uri & recuperare",
      badgeEn: "Calories, macros & recovery",
      titleRo: "Jurnal alimentar rapid, ținte clare și check-in zilnic",
      titleEn: "Fast food logging, clear targets, and daily readiness",
      descRo:
        "Urmărește caloriile, proteinele, carbohidrații și grăsimile din câteva atingeri, repetă mesele favorite din istoric, scanează coduri de bare pe Android și corelează nutriția cu greutatea, somnul, apa și energia.",
      descEn:
        "Track calories, protein, carbs, and fats in seconds, repeat favorite meals, scan product barcodes on Android, and correlate intake with weight, sleep, hydration, and energy.",
      bullets: [
        { ro: "Scanner de coduri de bare integrat + bază deschisă de alimente", en: "Built-in barcode scanner + open nutrition database" },
        { ro: "Check-in zilnic (greutate, somn, hidratare, energie, pași) + săptămânal", en: "Daily check-in (weight, sleep, water, energy, steps) + weekly review" },
        { ro: "Jurnal privat de poze de progres cu comparare înainte / după", en: "Private progress photo timeline with side-by-side comparison" },
      ],
      metrics: [
        { value: "4 macro", labelRo: "Kcal · Proteine · Carbo · Grăsimi", labelEn: "Kcal · Protein · Carbs · Fat" },
        { value: "Privat", labelRo: "Poze de progres strict personale", labelEn: "Strictly private progress photos" },
        { value: "Sync", labelRo: "Web & Android mereu aliniate", labelEn: "Web & Android always in sync" },
      ],
    },
    coaching: {
      labelRo: "Coaching, Săli & Admin",
      labelEn: "Coaching, Gyms & Admin",
      icon: Award,
      badgeRo: "Pentru sportivi, antrenori, săli & administratori",
      badgeEn: "For athletes, coaches, gyms & admins",
      titleRo: "De la antrenament solo la coaching, săli QR și conturi de Admin cu control complet",
      titleEn: "From solo lifting to coaching, QR gyms, and full-access Admin accounts",
      descRo:
        "Antrenorii construiesc programe pe săptămâni și planuri alimentare, sălile au check-in QR și abonamente, iar conturile de Admin au acces complet la administrarea utilizatorilor, resetări de parole, roluri și săli.",
      descEn:
        "Coaches build multi-week workout and meal plans, gyms get QR front-desk check-ins and memberships, and Admin accounts get full control over user accounts, password resets, roles, and gym management.",
      bullets: [
        { ro: "Conturi de Admin cu acces complet la conturi, resetare parole, roluri și gestionare săli", en: "Admin accounts with full access to users, password resets, roles, and gym management" },
        { ro: "Programe pe săptămâni și planuri alimentare asignate clienților + review săptămânal", en: "Multi-week workout programs & meal plans assigned to clients + weekly review" },
        { ro: "Modul Sală & Recepție cu scanare QR, abonamente și prezențe live", en: "Gym & Front-Desk module with QR scanning, memberships & live visits" },
      ],
      metrics: [
        { value: "Admin", labelRo: "Control complet conturi & resetare parole", labelEn: "Full account control & password resets" },
        { value: "Coach", labelRo: "Studio complet de clienți & planuri", labelEn: "Full client & plan studio" },
        { value: "QR Desk", labelRo: "Check-in instant la recepția sălii", labelEn: "Instant front-desk QR check-in" },
      ],
    },
  };

  const productBentoCards: {
    icon: LucideIcon;
    tone: "lime" | "coral" | "ice" | "lilac" | "gold";
    eyebrowRo: string;
    eyebrowEn: string;
    titleRo: string;
    titleEn: string;
    descRo: string;
    descEn: string;
  }[] = [
    {
      icon: WifiOff,
      tone: "lime",
      eyebrowRo: "Fără stres la sală",
      eyebrowEn: "Zero gym stress",
      titleRo: "100% Offline-First",
      titleEn: "100% Offline-First",
      descRo: "Antrenează-te la subsol sau fără semnal: fiecare set se salvează instant pe dispozitiv și se sincronizează automat când revine conexiunea.",
      descEn: "Train in basement gyms with zero signal: every set saves locally first and syncs automatically the moment you're back online.",
    },
    {
      icon: Timer,
      tone: "gold",
      eyebrowRo: "Gândit pentru sală",
      eyebrowEn: "Built for the gym floor",
      titleRo: "Cronometru & Pauză în fundal",
      titleEn: "Background-Proof Timers",
      descRo: "Intri în Spotify, răspunzi la un mesaj sau blochezi ecranul — cronometrul antrenamentului nu se oprește niciodată, iar pauza te anunță la secundă.",
      descEn: "Switch to Spotify, reply to a text, or lock your screen — your session clock never pauses, and rest alerts fire right on time.",
    },
    {
      icon: BookOpen,
      tone: "lilac",
      eyebrowRo: "Tehnică clară",
      eyebrowEn: "Clear form",
      titleRo: "Librărie exerciții cu GIF-uri",
      titleEn: "Animated Exercise Library",
      descRo: "Caută rapid după grupă musculară sau echipament și vezi demonstrația animată direct din logger, atât pe web cât și pe telefon.",
      descEn: "Filter by muscle group or equipment and preview animated form demonstrations right inside the logger on both web and mobile.",
    },
    {
      icon: Lock,
      tone: "ice",
      eyebrowRo: "Confidențialitate reală",
      eyebrowEn: "Real privacy",
      titleRo: "Poze de progres 100% private",
      titleEn: "100% Private Progress Photos",
      descRo: "Pozele tale de evoluție și check-in sunt protejate prin criptare de nivel bancar și nu sunt expuse niciodată public sau folosite pentru reclame.",
      descEn: "Your progress and check-in photos are protected with strong encryption and are never exposed publicly or mined for ads.",
    },
    {
      icon: Trophy,
      tone: "coral",
      eyebrowRo: "Motivație reală",
      eyebrowEn: "Real momentum",
      titleRo: "PR-uri & Progres automat",
      titleEn: "Automatic PRs & Progression",
      descRo: "RepLog calculează automat estimarea 1RM, marchează fiecare record nou chiar în timpul sesiunii și îți arată clar evoluția pe ultimele luni.",
      descEn: "RepLog automatically calculates estimated 1RM, celebrates every new personal record mid-session, and charts your multi-month progress.",
    },
    {
      icon: RefreshCw,
      tone: "lime",
      eyebrowRo: "Control total",
      eyebrowEn: "Zero lock-in",
      titleRo: "Export complet & Google Drive",
      titleEn: "Full JSON Export & Google Drive",
      descRo: "Îți poți descărca oricând tot istoricul într-un singur fișier JSON deschis sau activa backup automat în Google Drive. Datele rămân ale tale.",
      descEn: "Export your entire history anytime as one open JSON file or enable automated Google Drive backups. Your data stays yours forever.",
    },
  ];

  const devStackCards: {
    icon: LucideIcon;
    tone: "lime" | "coral" | "ice" | "lilac" | "gold";
    eyebrowRo: string;
    eyebrowEn: string;
    titleRo: string;
    titleEn: string;
    descRo: string;
    descEn: string;
  }[] = [
    {
      icon: Server,
      tone: "lime",
      eyebrowRo: "Backend & Bază de date",
      eyebrowEn: "Backend & Database",
      titleRo: "NestJS 11 + TypeORM + PostgreSQL",
      titleEn: "NestJS 11 + TypeORM + PostgreSQL",
      descRo: "API modular, migrări versiunate, rate-limiting configurabil, validare strictă DTO și zero dependențe de cloud-uri proprietare (fără Supabase/Firebase).",
      descEn: "Modular API, versioned migrations, configurable throttling, strict DTO validation, and zero proprietary cloud lock-in (no Supabase/Firebase).",
    },
    {
      icon: Layers,
      tone: "ice",
      eyebrowRo: "Web & PWA",
      eyebrowEn: "Web & PWA",
      titleRo: "Next.js 16 + Tailwind v4 + IndexedDB",
      titleEn: "Next.js 16 + Tailwind v4 + IndexedDB",
      descRo: "Server-side rendering rapid, proxy de autentificare cu refresh automat, design system strict pe token-uri și suport offline PWA cu IndexedDB.",
      descEn: "Fast SSR, transparent auth refresh proxy, strict token-based design system, and offline-capable PWA storage via IndexedDB.",
    },
    {
      icon: Smartphone,
      tone: "coral",
      eyebrowRo: "Mobil (nova3)",
      eyebrowEn: "Mobile (nova3)",
      titleRo: "Expo / React Native + SQLite local",
      titleEn: "Expo / React Native + Local SQLite",
      descRo: "Scriere locală instant în SQLite, coadă de sincronizare bidirecțională rezistentă la conflicte, APK Android release gata de build (iOS în lucru).",
      descEn: "Instant local SQLite writes, conflict-resilient bidirectional sync queue, release Android APK pipeline ready (iOS build in progress).",
    },
    {
      icon: ShieldCheck,
      tone: "gold",
      eyebrowRo: "Securitate & Criptografie",
      eyebrowEn: "Security & Cryptography",
      titleRo: "AES-256-GCM (HKDF) + HttpOnly JWT",
      titleEn: "AES-256-GCM (HKDF) + HttpOnly JWT",
      descRo: "Pozele de progres sunt criptate per obiect cu chei derivate HKDF; autentificarea folosește cookie-uri HttpOnly, refresh-token rotation și hashing scrypt/Argon2id.",
      descEn: "Progress photos encrypted per object with HKDF-derived keys; auth uses HttpOnly cookies, refresh-token rotation, and scrypt/Argon2id password hashing.",
    },
    {
      icon: Terminal,
      tone: "lilac",
      eyebrowRo: "Ops & Deploy oriunde",
      eyebrowEn: "Ops & Deploy anywhere",
      titleRo: "Build local -> Deploy atomic (~380 MB RAM)",
      titleEn: "Local build -> Atomic deploy (~380 MB RAM)",
      descRo: "Scripturi gata făcute pentru orice server Linux (Ubuntu/Debian, 1 GB RAM+, homelab, Raspberry Pi) sau Docker Compose, plus CLI `replog` și backup automat.",
      descEn: "Turnkey scripts for any Linux host (Ubuntu/Debian, 1 GB RAM+, homelab, Raspberry Pi) or Docker Compose, plus `replog` CLI and automated backups.",
    },
    {
      icon: Database,
      tone: "lime",
      eyebrowRo: "Panou Admin & Runbook",
      eyebrowEn: "Admin Panel & Runbook",
      titleRo: "Conturi Admin cu acces complet + Ops Docs",
      titleEn: "Full-Access Admin Accounts + Ops Docs",
      descRo: "Creează conturi de Admin / Super-Admin cu acces total la utilizatori, resetări parole, roluri (Client/Antrenor/Sală) și săli, plus runbook complet pentru backup, restore și rollback.",
      descEn: "Create Admin / Super-Admin accounts with full access to users, password resets, roles (Client/Coach/Gym), and gyms, plus complete Markdown runbooks for backup, restore, and rollback.",
    },
  ];

  const toneBadgeClass = {
    lime: "bg-lime-soft text-lime-text border-lime-border",
    coral: "bg-coral-soft text-coral-text border-coral-border",
    ice: "bg-ice-soft text-ice-text border-ice-border",
    lilac: "bg-lilac-soft text-lilac-text border-lilac-border",
    gold: "bg-gold-soft text-gold-text border-gold-border",
  } as const;

  const activeShowcase = showcaseItems[activeTab];

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      {/* Sticky Glass Navigation Bar */}
      <header className="sticky top-0 z-40 border-b border-card-border bg-surface-glass backdrop-blur-xl">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-5 lg:px-8">
          <button
            type="button"
            onClick={() => switchPageTab("product")}
            className="inline-flex items-center gap-2.5 text-left text-foreground transition-opacity hover:opacity-85"
          >
            <BrandMark size="sm" />
            <span className="text-[17px] font-bold tracking-[-0.03em]">RepLog</span>
            <span className="hidden rounded-full border border-lime-border bg-lime-soft px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-lime-text sm:inline-flex">
              Open Source
            </span>
          </button>

          {/* Primary Top-Level View Tabs: Product vs Dev & Self-Hosting */}
          <div
            role="tablist"
            aria-label={t("Secțiune prezentare", "Presentation view")}
            className="hidden items-center gap-1 rounded-full border border-card-border bg-inner p-1 md:inline-flex"
          >
            <button
              type="button"
              role="tab"
              aria-selected={pageTab === "product"}
              onClick={() => switchPageTab("product")}
              className={cx(
                "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold transition-all",
                pageTab === "product"
                  ? "border border-card-border-strong bg-card text-foreground shadow-xs"
                  : "border border-transparent text-soft hover:text-foreground",
              )}
            >
              <Sparkles className={cx("size-3.5", pageTab === "product" ? "text-lime-text" : "text-muted")} />
              {t("Produs", "Product")}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={pageTab === "dev"}
              onClick={() => switchPageTab("dev")}
              className={cx(
                "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold transition-all",
                pageTab === "dev"
                  ? "border border-card-border-strong bg-card text-foreground shadow-xs"
                  : "border border-transparent text-soft hover:text-foreground",
              )}
            >
              <Code2 className={cx("size-3.5", pageTab === "dev" ? "text-lime-text" : "text-muted")} />
              {t("Self-Hosting & Dev", "Self-Hosting & Dev")}
            </button>
          </div>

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

        {/* Mobile sub-bar for Product / Dev tab switcher + Language & Theme */}
        <div className="flex items-center justify-between gap-2 border-t border-card-border/70 px-5 py-2 md:hidden">
          <div
            role="tablist"
            aria-label={t("Secțiune prezentare mobilă", "Mobile presentation view")}
            className="inline-flex items-center gap-1 rounded-full border border-card-border bg-inner p-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={pageTab === "product"}
              onClick={() => switchPageTab("product")}
              className={cx(
                "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-semibold transition-all",
                pageTab === "product"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-soft hover:text-foreground",
              )}
            >
              <Sparkles className={cx("size-3", pageTab === "product" ? "text-lime-text" : "text-muted")} />
              {t("Produs", "Product")}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={pageTab === "dev"}
              onClick={() => switchPageTab("dev")}
              className={cx(
                "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-semibold transition-all",
                pageTab === "dev"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-soft hover:text-foreground",
              )}
            >
              <Code2 className={cx("size-3", pageTab === "dev" ? "text-lime-text" : "text-muted")} />
              {t("Dev & Self-Host", "Dev & Self-Host")}
            </button>
          </div>

          <div className="flex items-center gap-1.5 sm:hidden">
            <LanguageSelector compact />
            <ThemeToggle compact />
          </div>
        </div>
      </header>

      {pageTab === "product" ? (
        <main className="flex-1">
          {/* PRODUCT HERO SECTION */}
          <section className="relative overflow-hidden border-b border-card-border">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-36 left-1/2 h-[420px] w-[780px] -translate-x-1/2 rounded-full bg-lime/15 blur-[120px] dark:bg-lime/12"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-44 right-1/4 h-[260px] w-[360px] rounded-full bg-ice/10 blur-[100px]"
            />

            <div className="relative mx-auto flex w-full max-w-6xl flex-col gap-10 px-5 pt-10 pb-14 lg:px-8 lg:pt-16 lg:pb-20">
              <div className="mx-auto flex max-w-3xl flex-col items-center gap-5 text-center">
                <span className="inline-flex items-center gap-2 rounded-full border border-lime-border bg-lime-soft px-3.5 py-1 font-mono text-[11px] font-bold uppercase tracking-[0.09em] text-lime-text">
                  <span className="size-2 rounded-full bg-lime" />
                  {t(
                    "Forță · Cardio · Nutriție · Coaching · Web & Android",
                    "Strength · Cardio · Nutrition · Coaching · Web & Android",
                  )}
                </span>

                <h1 className="text-[36px] font-extrabold leading-[1.06] tracking-[-0.04em] sm:text-[52px] lg:text-[60px]">
                  {t(
                    "Antrenamentele, nutriția și progresul tău — într-o singură aplicație",
                    "Your workouts, nutrition, and progress — in one fast app",
                  )}{" "}
                  <span className="text-lime-text">
                    {t("fără abonamente.", "with zero subscriptions.")}
                  </span>
                </h1>

                <p className="max-w-2xl text-[15.5px] leading-relaxed text-soft sm:text-[17px]">
                  {t(
                    "RepLog îți adună într-un singur loc sesiunile Forță + Cardio, PR-urile automate, jurnalul alimentar cu scanner de coduri de bare, check-in-ul zilnic, pozele private de progres și programele de coaching — rapid, gratuit și 100% privat.",
                    "RepLog brings together Strength + Cardio logging, automatic PRs, barcode nutrition tracking, daily readiness check-ins, private progress photos, and coaching programs — fast, free, and 100% private.",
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

                {/* App Download + iOS status + Dev tab shortcut */}
                <div className="mt-1 flex flex-wrap items-center justify-center gap-2 text-[12.5px] font-semibold">
                  <a
                    href={LINKS.androidReleases}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full border border-card-border bg-card px-3.5 py-2 text-foreground transition-colors hover:border-lime-border hover:bg-lime-soft"
                  >
                    <Download className="size-3.5 text-lime-text" />
                    {t("Descarcă APK Android", "Download Android APK")}
                    <ExternalLink className="size-3 text-muted" />
                  </a>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-gold-border bg-gold-soft px-3.5 py-2 text-gold-text">
                    <Clock className="size-3.5" />
                    {t("iOS · În lucru", "iOS · In progress")}
                  </span>
                  <button
                    type="button"
                    onClick={() => switchPageTab("dev")}
                    className="inline-flex items-center gap-1.5 rounded-full border border-card-border bg-card px-3.5 py-2 text-soft transition-colors hover:border-card-border-strong hover:text-foreground"
                  >
                    <Code2 className="size-3.5 text-muted" />
                    {t("Open-Source & Self-Hosting", "Open-Source & Self-Hosting")}
                    <ArrowRight className="size-3 text-muted" />
                  </button>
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
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
                    <div className="absolute inset-x-3 bottom-3 flex flex-wrap items-center justify-between gap-2 sm:inset-x-5 sm:bottom-4">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/75 px-2.5 py-1 font-mono text-[11px] font-semibold text-white backdrop-blur-md">
                          <span className="size-1.5 rounded-full bg-lime" />
                          Web + Android Sync
                        </span>
                        <span className="hidden items-center gap-1.5 rounded-full border border-gold/40 bg-black/75 px-2.5 py-1 font-mono text-[11px] font-semibold text-gold backdrop-blur-md sm:inline-flex">
                          <Clock className="size-3" />
                          {t("iOS · În lucru", "iOS · In progress")}
                        </span>
                      </div>
                      <span className="rounded-full border border-white/15 bg-black/75 px-2.5 py-1 font-mono text-[11px] font-semibold text-lime backdrop-blur-md">
                        0 € / {t("lună", "mo")} · {t("Fără reclame", "Zero ads")}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Product Proof Strip */}
              <div className="mx-auto grid w-full max-w-5xl grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  {
                    value: "0 €",
                    labelRo: "Fără abonamente ascunse",
                    labelEn: "Zero paywalls or subs",
                    subRo: "Toate funcțiile incluse din ziua 1",
                    subEn: "Every feature unlocked from day 1",
                  },
                  {
                    value: "Forță + Cardio",
                    labelRo: "În aceeași sesiune",
                    labelEn: "In the same session",
                    subRo: "Salvează greutățile și cardio-ul împreună",
                    subEn: "Log weights & cardio together seamlessly",
                  },
                  {
                    value: "Offline",
                    labelRo: "Merge în sală fără semnal",
                    labelEn: "Zero-signal gym mode",
                    subRo: "Sincronizare automată Web + Android",
                    subEn: "Automatic Web + Android sync",
                  },
                  {
                    value: "100% Privat",
                    labelRo: "Datele rămân ale tale",
                    labelEn: "Your data stays yours",
                    subRo: "Fără reclame, export JSON oricând",
                    subEn: "No tracking, export JSON anytime",
                  },
                ].map((stat) => (
                  <div
                    key={stat.labelEn}
                    className="flex flex-col gap-1 rounded-[16px] border border-card-border bg-card/80 px-4 py-3.5"
                  >
                    <span className="font-mono text-[19px] font-extrabold tracking-[-0.03em] text-lime-text sm:text-[21px]">
                      {stat.value}
                    </span>
                    <span className="text-[13px] font-semibold text-foreground">{t(stat.labelRo, stat.labelEn)}</span>
                    <span className="text-[11.5px] text-muted">{t(stat.subRo, stat.subEn)}</span>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* INTERACTIVE PRODUCT SCREENSHOTS SLIDER */}
          <section id="screens" className="mx-auto flex w-full max-w-6xl flex-col gap-7 px-5 py-16 lg:px-8 lg:py-20">
            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
              <div className="max-w-2xl space-y-2">
                <p className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-lime-text">
                  {t("Capturi din aplicație", "Inside the product")}
                </p>
                <h2 className="text-[28px] font-extrabold leading-tight tracking-[-0.035em] sm:text-[36px]">
                  {t(
                    "Explorează ecranele reale ale platformei RepLog.",
                    "Explore the real RepLog workspace.",
                  )}
                </h2>
                <p className="text-[14.5px] text-soft">
                  {t(
                    "Interfață curată, contrast impecabil pentru sală și informații utile fără zgomot vizual. Dă click pe orice captură pentru zoom pe tot ecranul.",
                    "Clean layout, crisp gym-ready contrast, and signal without visual clutter. Click any screenshot to inspect it full-screen.",
                  )}
                </p>
              </div>

              {/* Slide quick selector pills */}
              <div
                role="tablist"
                aria-label={t("Capturi de ecran RepLog", "RepLog product screenshots")}
                className="flex flex-wrap gap-1.5"
              >
                {PRODUCT_SLIDES.map((slide, idx) => {
                  const Icon = slide.icon;
                  const active = idx === slideIdx;
                  return (
                    <button
                      key={slide.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setSlideIdx(idx)}
                      className={cx(
                        "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-[12.5px] font-semibold transition-all",
                        active
                          ? "border-lime-border bg-lime-soft text-lime-text"
                          : "border-card-border bg-card text-soft hover:border-card-border-strong hover:text-foreground",
                      )}
                    >
                      <Icon className="size-3.5" />
                      <span>{t(slide.tabRo, slide.tabEn)}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Browser-window interactive slider */}
            <div
              onMouseEnter={() => setSliderHovered(true)}
              onMouseLeave={() => setSliderHovered(false)}
              onTouchStart={(e) => {
                touchStartX.current = e.touches[0]?.clientX ?? null;
              }}
              onTouchEnd={(e) => {
                if (touchStartX.current === null) return;
                const dx = (e.changedTouches[0]?.clientX ?? 0) - touchStartX.current;
                if (Math.abs(dx) > 45) stepSlide(dx < 0 ? 1 : -1);
                touchStartX.current = null;
              }}
              className="surface-card overflow-hidden rounded-[24px] border border-card-border-strong bg-card"
            >
              {/* Window chrome top bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-card-border bg-inner/80 px-4 py-2.5 sm:px-5">
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    <span className="size-2.5 rounded-full bg-coral/80" />
                    <span className="size-2.5 rounded-full bg-gold/80" />
                    <span className="size-2.5 rounded-full bg-lime/80" />
                  </div>
                  <span className="rounded-md border border-card-border bg-card px-2.5 py-0.5 font-mono text-[11px] font-medium text-muted">
                    {currentSlide.route}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] font-semibold text-muted">
                    0{slideIdx + 1} / 0{PRODUCT_SLIDES.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => setAutoPlay((v) => !v)}
                    aria-label={autoPlay ? t("Oprește auto-play", "Pause auto-play") : t("Pornește auto-play", "Resume auto-play")}
                    title={autoPlay ? t("Oprește auto-play", "Pause auto-play") : t("Pornește auto-play", "Resume auto-play")}
                    className="inline-flex size-8 items-center justify-center rounded-md border border-card-border bg-card text-soft transition-colors hover:border-card-border-strong hover:text-foreground"
                  >
                    {autoPlay ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setLightboxOpen(true)}
                    aria-label={t("Mărește captura", "Zoom screenshot")}
                    title={t("Mărește captura", "Zoom screenshot")}
                    className="inline-flex items-center gap-1.5 rounded-md border border-card-border bg-card px-2.5 py-1.5 text-[11.5px] font-semibold text-soft transition-colors hover:border-lime-border hover:text-lime-text"
                  >
                    <Maximize2 className="size-3.5" />
                    <span className="hidden sm:inline">{t("Mărește", "Zoom")}</span>
                  </button>
                </div>
              </div>

              {/* Screenshot viewport with prev/next arrows */}
              <div className="relative bg-black">
                <button
                  type="button"
                  onClick={() => setLightboxOpen(true)}
                  aria-label={t("Deschide captura pe tot ecranul", "Open screenshot full-screen")}
                  className="group block w-full overflow-hidden focus:outline-none"
                >
                  <img
                    key={currentSlide.id}
                    src={currentSlide.src}
                    alt={t(currentSlide.titleRo, currentSlide.titleEn)}
                    className="aspect-[16/10] w-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.006]"
                  />
                </button>

                {/* Floating Prev / Next controls */}
                <button
                  type="button"
                  onClick={() => stepSlide(-1)}
                  aria-label={t("Captura anterioară", "Previous screenshot")}
                  className="absolute top-1/2 left-3 inline-flex size-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-black/75 text-white backdrop-blur-md transition-all hover:scale-105 hover:border-lime/60 hover:text-lime sm:left-4 sm:size-11"
                >
                  <ChevronLeft className="size-5" />
                </button>
                <button
                  type="button"
                  onClick={() => stepSlide(1)}
                  aria-label={t("Captura următoare", "Next screenshot")}
                  className="absolute top-1/2 right-3 inline-flex size-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-black/75 text-white backdrop-blur-md transition-all hover:scale-105 hover:border-lime/60 hover:text-lime sm:right-4 sm:size-11"
                >
                  <ChevronRight className="size-5" />
                </button>
              </div>

              {/* Slide caption, highlight chips & progress indicators */}
              <div className="flex flex-col gap-4 border-t border-card-border bg-card px-5 py-5 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
                <div className="max-w-2xl space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={cx(
                        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[10.5px] font-bold uppercase tracking-[0.06em]",
                        toneBadgeClass[currentSlide.tone],
                      )}
                    >
                      {t(currentSlide.tabRo, currentSlide.tabEn)}
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {(t("ro", "en") === "ro" ? currentSlide.chipsRo : currentSlide.chipsEn).map((chip) => (
                        <span
                          key={chip}
                          className="rounded-full border border-card-border bg-inner px-2 py-0.5 text-[11px] font-medium text-soft"
                        >
                          {chip}
                        </span>
                      ))}
                    </div>
                  </div>
                  <h3 className="text-[18px] font-bold tracking-[-0.025em] sm:text-[20px]">
                    {t(currentSlide.titleRo, currentSlide.titleEn)}
                  </h3>
                  <p className="text-[13.5px] leading-relaxed text-soft">
                    {t(currentSlide.descRo, currentSlide.descEn)}
                  </p>
                </div>

                {/* Progress pill dots + Prev/Next compact */}
                <div className="flex items-center justify-between gap-3 lg:justify-end">
                  <div className="flex items-center gap-1.5">
                    {PRODUCT_SLIDES.map((s, idx) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setSlideIdx(idx)}
                        aria-label={t(`Vezi ${s.tabRo}`, `View ${s.tabEn}`)}
                        className={cx(
                          "h-2 rounded-full transition-all",
                          idx === slideIdx ? "w-8 bg-lime" : "w-2 bg-control hover:bg-muted",
                        )}
                      />
                    ))}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => stepSlide(-1)}
                      aria-label={t("Anterior", "Previous")}
                      className="inline-flex size-9 items-center justify-center rounded-md border border-card-border bg-inner text-soft transition-colors hover:border-card-border-strong hover:text-foreground"
                    >
                      <ChevronLeft className="size-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => stepSlide(1)}
                      aria-label={t("Următor", "Next")}
                      className="inline-flex size-9 items-center justify-center rounded-md border border-card-border bg-inner text-soft transition-colors hover:border-card-border-strong hover:text-foreground"
                    >
                      <ChevronRight className="size-4" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* INTERACTIVE PRODUCT FEATURE SHOWCASE + 6-CARD PRODUCT BENTO */}
          <section id="features" className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-5 pb-16 lg:px-8 lg:pb-20">
            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
              <div className="max-w-2xl space-y-2">
                <p className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-lime-text">
                  {t("Construit pentru consecvență", "Built for consistency")}
                </p>
                <h2 className="text-[28px] font-extrabold leading-tight tracking-[-0.035em] sm:text-[36px]">
                  {t(
                    "Tot ecosistemul tău de fitness, fără 5 aplicații separate.",
                    "Your entire fitness workflow, without juggling 5 separate apps.",
                  )}
                </h2>
              </div>

              {/* 3 Interactive Feature Tabs */}
              <div
                role="tablist"
                aria-label={t("Module RepLog", "RepLog modules")}
                className="inline-flex flex-wrap gap-1 rounded-[14px] border border-card-border bg-inner p-1"
              >
                {(Object.keys(showcaseItems) as ShowcaseTab[]).map((key) => {
                  const item = showcaseItems[key];
                  const Icon = item.icon;
                  const active = activeTab === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveTab(key)}
                      className={cx(
                        "inline-flex items-center gap-2 rounded-[10px] px-3.5 py-2 text-[13px] font-semibold transition-all",
                        active
                          ? "bg-card text-foreground shadow-xs border border-card-border-strong"
                          : "text-soft hover:text-foreground border border-transparent",
                      )}
                    >
                      <Icon className={cx("size-4", active ? "text-lime-text" : "text-muted")} />
                      <span>{t(item.labelRo, item.labelEn)}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Active Tab Spotlight Card */}
            <div className="surface-card grid grid-cols-1 gap-8 rounded-[22px] border border-card-border bg-card p-6 sm:p-8 lg:grid-cols-12 lg:items-center">
              <div className="flex flex-col gap-4 lg:col-span-7">
                <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-lime-border bg-lime-soft px-3 py-1 font-mono text-[11px] font-bold uppercase tracking-[0.07em] text-lime-text">
                  <Sparkles className="size-3.5" />
                  {t(activeShowcase.badgeRo, activeShowcase.badgeEn)}
                </span>
                <h3 className="text-[24px] font-bold leading-snug tracking-[-0.03em] sm:text-[28px]">
                  {t(activeShowcase.titleRo, activeShowcase.titleEn)}
                </h3>
                <p className="text-[14.5px] leading-relaxed text-soft">
                  {t(activeShowcase.descRo, activeShowcase.descEn)}
                </p>
                <ul className="mt-1 flex flex-col gap-2.5">
                  {activeShowcase.bullets.map((b) => (
                    <li key={b.en} className="flex items-start gap-2.5 text-[14px] text-foreground">
                      <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border border-lime-border bg-lime-soft text-lime-text">
                        <Check className="size-3" strokeWidth={3} />
                      </span>
                      <span>{t(b.ro, b.en)}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:col-span-5 lg:grid-cols-1">
                {activeShowcase.metrics.map((m) => (
                  <div
                    key={m.value}
                    className="flex items-center justify-between gap-4 rounded-[16px] border border-card-border bg-inner px-4 py-4"
                  >
                    <div>
                      <p className="font-mono text-[20px] font-extrabold tracking-[-0.03em] text-lime-text">
                        {m.value}
                      </p>
                      <p className="mt-0.5 text-[13px] font-medium text-soft">
                        {t(m.labelRo, m.labelEn)}
                      </p>
                    </div>
                    <activeShowcase.icon className="size-5 shrink-0 text-muted" />
                  </div>
                ))}
              </div>
            </div>

            {/* 6-Card Product Bento Grid */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {productBentoCards.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.titleEn}
                    className="surface-card flex flex-col gap-3 rounded-[18px] border border-card-border bg-card p-5 transition-colors hover:border-card-border-strong"
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={cx(
                          "inline-flex size-10 items-center justify-center rounded-[12px] border",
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

          {/* MOBILE APP SPOTLIGHT */}
          <section id="mobile" className="border-y border-card-border bg-card/55">
            <div className="mx-auto grid w-full max-w-6xl grid-cols-1 items-center gap-10 px-5 py-16 lg:grid-cols-12 lg:px-8 lg:py-20">
              <div className="lg:col-span-6">
                <div className="surface-card overflow-hidden rounded-[22px] border border-card-border-strong bg-black p-1.5">
                  <div className="relative overflow-hidden rounded-[16px]">
                    <img
                      src="/landing/mobile-gym.jpg"
                      alt={t(
                        "Aplicația mobilă RepLog în sală, cu cronometru live, seturi și timer de pauză",
                        "RepLog mobile app in the gym with live stopwatch, sets, and rest timer",
                      )}
                      className="aspect-[4/3] w-full object-cover"
                    />
                    <span className="absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/75 px-3 py-1 font-mono text-[11px] font-semibold text-lime backdrop-blur-md">
                      <Smartphone className="size-3.5" />
                      Android APK · Live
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
                      "Concepută pentru sala de forță. Rapidă cu o singură mână, chiar și fără semnal.",
                      "Built for the gym floor. One-handed speed, even with zero signal.",
                    )}
                  </h2>
                  <p className="text-[14.5px] leading-relaxed text-soft">
                    {t(
                      "Folosește aplicația mobilă direct offline, fără cont obligatoriu, sau conecteaz-o la contul tău RepLog pentru sincronizare automată cu dashboard-ul web.",
                      "Use the mobile app completely offline with no account required, or link it to your RepLog account for effortless two-way web sync.",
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
                    {t("Descarcă APK Android", "Download Android APK")}
                  </a>
                  <Link href="/register" className={buttonClass({ variant: "secondary", large: true })}>
                    {t("Folosește pe Web (PWA)", "Use on Web (PWA)")}
                  </Link>
                </div>

                <div className="flex items-start gap-2.5 rounded-[14px] border border-gold-border bg-gold-soft px-3.5 py-3 text-[12.5px] leading-relaxed text-foreground">
                  <Clock className="mt-0.5 size-4 shrink-0 text-gold-text" />
                  <p>
                    <span className="font-semibold text-gold-text">
                      {t("iOS este încă în lucru: ", "iOS is still in progress: ")}
                    </span>
                    <span className="text-soft">
                      {t(
                        "versiunea nativă pentru iPhone/iPad este în dezvoltare. Între timp, pe iOS poți instala RepLog Web (PWA) direct pe ecranul principal din Safari.",
                        "the native iPhone/iPad build is currently in development. In the meantime, iOS users can install RepLog Web (PWA) straight to their home screen from Safari.",
                      )}
                    </span>
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* COMPACT OPEN-SOURCE / SELF-HOSTING BRIDGE TO DEV TAB */}
          <section className="mx-auto w-full max-w-6xl px-5 pt-14 pb-6 lg:px-8">
            <div className="surface-card flex flex-col items-start justify-between gap-4 rounded-[20px] border border-card-border bg-card p-5 sm:p-6 md:flex-row md:items-center">
              <div className="flex items-start gap-3.5">
                <span className="mt-0.5 inline-flex size-10 shrink-0 items-center justify-center rounded-[12px] border border-ice-border bg-ice-soft text-ice-text">
                  <Code2 className="size-5" />
                </span>
                <div className="space-y-1">
                  <p className="text-[15.5px] font-bold tracking-[-0.02em]">
                    {t(
                      "100% Open-Source & Self-Hosted — vrei să-l instalezi pe propriul tău server?",
                      "100% Open-Source & Self-Hosted — want to run it on your own server?",
                    )}
                  </p>
                  <p className="text-[13.5px] text-soft">
                    {t(
                      "Vezi arhitectura, codul sursă pe GitHub (nova4 & nova3) și ghidul de deploy pe orice VPS, server de acasă sau Docker.",
                      "Explore the architecture, GitHub repositories (nova4 & nova3), and deploy guides for any VPS, home server, or Docker host.",
                    )}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => switchPageTab("dev")}
                className={buttonClass({ variant: "secondary", className: "shrink-0" })}
              >
                <Terminal className="size-4 text-lime-text" />
                {t("Deschide tab-ul Dev & Self-Hosting", "Open Dev & Self-Hosting tab")}
                <ArrowRight className="size-4" />
              </button>
            </div>
          </section>

          {/* FINAL PRODUCT CTA BANNER */}
          <section className="mx-auto w-full max-w-6xl px-5 pt-6 pb-16 lg:px-8 lg:pb-20">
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
                    "Fiecare set contează. Intră în sală cu un sistem pe care te poți baza.",
                    "Every set counts. Walk into the gym with a system built to last.",
                  )}
                </h2>
                <p className="text-[14.5px] leading-relaxed text-white/75">
                  {t(
                    "Creează-ți un cont gratuit în 15 secunde, descarcă aplicația Android APK sau instalează Web PWA direct pe telefon.",
                    "Create a free account in 15 seconds, download the Android APK, or install the Web PWA straight to your phone.",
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
      ) : (
        /* DEDICATED DEVELOPERS & SELF-HOSTING TAB */
        <main className="flex-1">
          {/* DEV HERO */}
          <section className="relative overflow-hidden border-b border-card-border">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-32 left-1/2 h-[380px] w-[720px] -translate-x-1/2 rounded-full bg-ice/14 blur-[120px]"
            />
            <div className="relative mx-auto flex w-full max-w-6xl flex-col gap-6 px-5 pt-12 pb-14 lg:px-8 lg:pt-16 lg:pb-16">
              <div className="flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-end">
                <div className="max-w-3xl space-y-4">
                  <span className="inline-flex items-center gap-2 rounded-full border border-ice-border bg-ice-soft px-3.5 py-1 font-mono text-[11px] font-bold uppercase tracking-[0.09em] text-ice-text">
                    <Code2 className="size-3.5" />
                    {t("Open-Source · Self-Hosted · Provider-Agnostic", "Open-Source · Self-Hosted · Provider-Agnostic")}
                  </span>
                  <h1 className="text-[34px] font-extrabold leading-[1.08] tracking-[-0.04em] sm:text-[48px]">
                    {t(
                      "Rulează RepLog pe orice server dorești.",
                      "Deploy RepLog anywhere you want.",
                    )}{" "}
                    <span className="text-lime-text">
                      {t("Zero vendor lock-in.", "Zero vendor lock-in.")}
                    </span>
                  </h1>
                  <p className="max-w-2xl text-[15px] leading-relaxed text-soft sm:text-[16.5px]">
                    {t(
                      "Tot codul — backend NestJS 11, PostgreSQL, frontend Next.js 16, aplicația mobilă Expo/SQLite și scripturile de deploy, backup & migrare — este public pe GitHub. Îl poți găzdui pe orice VPS Linux (chiar și de 1 GB RAM), pe un server dedicat, într-un homelab sau cu Docker Compose.",
                      "Everything — NestJS 11 backend, PostgreSQL, Next.js 16 web app, Expo/SQLite mobile app, plus deploy, backup, and migration scripts — is public on GitHub. Host it on any Linux VPS (even 1 GB RAM), a dedicated server, a homelab, or Docker Compose.",
                    )}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => switchPageTab("product")}
                  className={buttonClass({ variant: "outline", className: "shrink-0" })}
                >
                  <ChevronLeft className="size-4" />
                  {t("Înapoi la produs", "Back to product")}
                </button>
              </div>

              {/* Repo & Docs Quick Buttons */}
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <a
                  href={LINKS.githubWeb}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonClass({ large: true })}
                >
                  <Github className="size-4" />
                  {t("GitHub Web & API (nova4)", "GitHub Web & API (nova4)")}
                </a>
                <a
                  href={LINKS.githubMobile}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonClass({ variant: "secondary", large: true })}
                >
                  <Smartphone className="size-4" />
                  {t("GitHub Mobile (nova3)", "GitHub Mobile (nova3)")}
                </a>
                <a
                  href={LINKS.androidReleases}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonClass({ variant: "outline", large: true })}
                >
                  <Download className="size-4 text-lime-text" />
                  {t("APK Releases", "APK Releases")}
                </a>
                <a
                  href={LINKS.opsRunbook}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonClass({ variant: "outline", large: true })}
                >
                  <BookOpen className="size-4" />
                  {t("Ops Runbook", "Ops Runbook")}
                  <ExternalLink className="size-3.5 text-muted" />
                </a>
              </div>
            </div>
          </section>

          {/* INTERACTIVE DEPLOY TERMINAL + ARCHITECTURE VISUAL */}
          <section id="self-hosted" className="mx-auto grid w-full max-w-6xl grid-cols-1 items-center gap-10 px-5 py-14 lg:grid-cols-12 lg:px-8 lg:py-16">
            <div className="order-2 flex flex-col gap-5 lg:order-1 lg:col-span-6">
              <div className="space-y-2">
                <p className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-lime-text">
                  {t("Ghid rapid de instalare", "Quick self-host deploy")}
                </p>
                <h2 className="text-[26px] font-extrabold leading-tight tracking-[-0.035em] sm:text-[32px]">
                  {t(
                    "Orice provider VPS, homelab sau Docker — gata în câteva minute.",
                    "Any VPS provider, homelab, or Docker host — live in minutes.",
                  )}
                </h2>
                <p className="text-[14.5px] leading-relaxed text-soft">
                  {t(
                    "Alege între deploy nativ Linux (build pe PC-ul tău și swap atomic pe server, ~380 MB RAM total fără Docker) sau Docker Compose standard pe orice mașină.",
                    "Choose between native Linux deploy (built on your PC and atomically swapped onto any Linux server, ~380 MB total RAM with zero Docker) or standard Docker Compose anywhere.",
                  )}
                </p>
              </div>

              {/* Interactive Deploy Mode Snippet */}
              <div className="overflow-hidden rounded-[18px] border border-card-border-strong bg-card">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-card-border bg-inner px-3 py-2">
                  <div className="flex items-center gap-1">
                    {(["native", "docker"] as DeployTab[]).map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => {
                          setDeployTab(tab);
                          setCopied(false);
                        }}
                        className={cx(
                          "inline-flex items-center gap-1.5 rounded-[8px] px-2.5 py-1.5 font-mono text-[11.5px] font-semibold transition-colors",
                          deployTab === tab
                            ? "bg-card text-foreground border border-card-border-strong"
                            : "text-muted hover:text-foreground border border-transparent",
                        )}
                      >
                        <Terminal className="size-3.5 text-lime-text" />
                        {t(DEPLOY_SNIPPETS[tab].labelRo, DEPLOY_SNIPPETS[tab].labelEn)}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={copyDeployCommand}
                    className="inline-flex items-center gap-1.5 rounded-[8px] border border-card-border bg-card px-2.5 py-1 font-mono text-[11px] font-semibold text-soft transition-colors hover:border-lime-border hover:text-lime-text"
                  >
                    {copied ? <Check className="size-3.5 text-lime-text" /> : <Copy className="size-3.5" />}
                    {copied ? t("Copiat", "Copied") : t("Copiază", "Copy")}
                  </button>
                </div>
                <pre className="overflow-x-auto bg-black px-4 py-4 font-mono text-[12px] leading-relaxed text-white/90">
                  <code>{DEPLOY_SNIPPETS[deployTab].command}</code>
                </pre>
                <div className="border-t border-card-border bg-card px-4 py-2.5 text-[12.5px] text-muted">
                  {t(DEPLOY_SNIPPETS[deployTab].noteRo, DEPLOY_SNIPPETS[deployTab].noteEn)}
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5">
                <a
                  href={LINKS.nativeGuide}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonClass({ variant: "secondary" })}
                >
                  <Server className="size-4" />
                  {t("Ghid Linux Nativ (0 Docker)", "Native Linux Guide (0 Docker)")}
                  <ExternalLink className="size-3.5 text-muted" />
                </a>
                <a
                  href={LINKS.mobileOpsGuide}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonClass({ variant: "outline" })}
                >
                  <Smartphone className="size-4" />
                  {t("Ghid Build APK (nova3)", "APK Build Guide (nova3)")}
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
                    {["PostgreSQL", "NestJS 11", "Next.js 16", "Caddy HTTPS", "Any Linux Host"].map((tag) => (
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

          {/* ARCHITECTURE & STACK GRID */}
          <section className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-5 pb-16 lg:px-8 lg:pb-20">
            <div className="space-y-1.5">
              <p className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-lime-text">
                {t("Arhitectură & Operațiuni", "Architecture & Operations")}
              </p>
              <h2 className="text-[26px] font-extrabold tracking-[-0.035em] sm:text-[32px]">
                {t("Stack transparent, ușor de auditat și de întreținut.", "Transparent stack, easy to audit and operate.")}
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {devStackCards.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.titleEn}
                    className="surface-card flex flex-col gap-3 rounded-[18px] border border-card-border bg-card p-5 transition-colors hover:border-card-border-strong"
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={cx(
                          "inline-flex size-10 items-center justify-center rounded-[12px] border",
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
        </main>
      )}

      {/* FOOTER */}
      <footer className="border-t border-card-border bg-card/50">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-5 py-8 sm:flex-row sm:items-center sm:justify-between lg:px-8">
          <div className="flex items-center gap-3">
            <BrandMark size="sm" />
            <div>
              <p className="text-[14px] font-bold tracking-[-0.02em]">RepLog OS</p>
              <p className="text-[12px] text-muted">
                {t(
                  "Open-source, self-hosted & offline-first fitness tracker.",
                  "Open-source, self-hosted & offline-first fitness tracker.",
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] font-medium text-soft">
            <button
              type="button"
              onClick={() => switchPageTab("product")}
              className="transition-colors hover:text-foreground"
            >
              {t("Produs", "Product")}
            </button>
            <button
              type="button"
              onClick={() => switchPageTab("dev")}
              className="transition-colors hover:text-foreground"
            >
              {t("Dev & Self-Hosting", "Dev & Self-Hosting")}
            </button>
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
            <Link href="/privacy" className="transition-colors hover:text-foreground">
              {t("Confidențialitate", "Privacy")}
            </Link>
          </div>
        </div>
      </footer>

      {/* FULLSCREEN SCREENSHOT LIGHTBOX */}
      {lightboxOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t(currentSlide.titleRo, currentSlide.titleEn)}
          onClick={() => setLightboxOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/88 p-4 backdrop-blur-md sm:p-8"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative flex w-full max-w-6xl flex-col overflow-hidden rounded-[20px] border border-white/15 bg-black shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3 text-white">
              <div className="flex items-center gap-2.5">
                <span className="rounded-full border border-lime/40 bg-lime/15 px-2.5 py-0.5 font-mono text-[11px] font-bold text-lime">
                  0{slideIdx + 1} / 0{PRODUCT_SLIDES.length}
                </span>
                <span className="text-[13.5px] font-semibold">
                  {t(currentSlide.titleRo, currentSlide.titleEn)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setLightboxOpen(false)}
                aria-label={t("Închide", "Close")}
                className="inline-flex size-8 items-center justify-center rounded-md border border-white/15 bg-white/10 text-white transition-colors hover:bg-white/20"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="relative bg-black">
              <img
                src={currentSlide.src}
                alt={t(currentSlide.titleRo, currentSlide.titleEn)}
                className="max-h-[78dvh] w-full object-contain"
              />
              <button
                type="button"
                onClick={() => stepSlide(-1)}
                aria-label={t("Captura anterioară", "Previous screenshot")}
                className="absolute top-1/2 left-3 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-black/80 text-white transition-colors hover:border-lime hover:text-lime"
              >
                <ChevronLeft className="size-5" />
              </button>
              <button
                type="button"
                onClick={() => stepSlide(1)}
                aria-label={t("Captura următoare", "Next screenshot")}
                className="absolute top-1/2 right-3 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-black/80 text-white transition-colors hover:border-lime hover:text-lime"
              >
                <ChevronRight className="size-5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

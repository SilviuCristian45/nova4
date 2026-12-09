"use client";

// Instrument Public Landing Page (Section 4.1):
// The product itself is the hero — zero illustrations, stock photos, mockups, gradients, blurs, or glows.
// Live client-side Demo Instrument (stopwatch pauses when tab hidden, zero network requests),
// Hardware Spec Sheet, Four Feature Bands separated by 1px rules, and quiet footer.

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { useLanguage } from "./language-provider";
import { ThemeToggle } from "./theme-toggle";
import {
  Badge,
  Button,
  Card,
  Eyebrow,
  ProgressBar,
  Readout,
  Segmented,
  buttonClass,
  cx,
} from "./ui";
import { getPlateVisualSpec } from "@/lib/plates";

const LINKS = {
  githubWeb: "https://github.com/SilviuCristian45/nova4",
  githubMobile: "https://github.com/SilviuCristian45/nova3",
} as const;

interface DemoExercise {
  code: string;
  nameRo: string;
  nameEn: string;
  weight: number;
  reps: number;
}

const DEMO_SUPERSET: DemoExercise[] = [
  { code: "A1", nameRo: "Împins piept", nameEn: "Bench Press", weight: 100, reps: 8 },
  { code: "A2", nameRo: "Ramat cu bara", nameEn: "Barbell Row", weight: 90, reps: 10 },
  { code: "A3", nameRo: "Extensii triceps", nameEn: "Triceps Press", weight: 35, reps: 12 },
];

function formatClock(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function formatThinThousands(value: number): string {
  return Math.round(value)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, "\u202F");
}

function DemoWorkoutInstrument() {
  const { t, language } = useLanguage();
  const [elapsed, setElapsed] = useState(0);
  const [round, setRound] = useState(2);
  const [activeIdx, setActiveIdx] = useState(1); // Starts on A2 · ROUND 2/4
  const [setsLogged, setSetsLogged] = useState(14);
  const [volumeKg, setVolumeKg] = useState(12480);

  // Live stopwatch starting from 00:00 — pauses automatically when tab is hidden.
  useEffect(() => {
    let intervalId: number | null = null;

    const start = () => {
      if (intervalId !== null || document.hidden) return;
      intervalId = window.setInterval(() => {
        if (!document.hidden) {
          setElapsed((sec) => sec + 1);
        }
      }, 1000);
    };

    const stop = () => {
      if (intervalId !== null) {
        window.clearInterval(intervalId);
        intervalId = null;
      }
    };

    const onVisibility = () => {
      if (document.hidden) stop();
      else start();
    };

    start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  const currentEx = DEMO_SUPERSET[activeIdx] ?? DEMO_SUPERSET[0];
  const nextIdx = (activeIdx + 1) % DEMO_SUPERSET.length;
  const nextEx = DEMO_SUPERSET[nextIdx] ?? DEMO_SUPERSET[0];

  function handleLogDemoSet() {
    setSetsLogged((count) => count + 1);
    setVolumeKg((vol) => vol + currentEx.weight * currentEx.reps);
    if (nextIdx === 0) {
      setRound((r) => (r >= 4 ? 1 : r + 1));
    }
    setActiveIdx(nextIdx);
  }

  return (
    <Card variant="plate" pad="none" className="w-full overflow-hidden">
      {/* Session header */}
      <div className="flex h-14 items-center justify-between border-b border-line bg-float px-4">
        <div className="flex items-center gap-2.5">
          <span aria-hidden="true" className="size-1.5 rounded-full bg-accent animate-blink" />
          <span className="type-readout font-semibold text-text">{formatClock(elapsed)}</span>
        </div>
        <Badge tone="outline">{t("DEMO INTERACTIV", "LIVE DEMO")}</Badge>
      </div>

      <div className="flex flex-col gap-4 p-4 lg:p-5">
        {/* Telemetry strip */}
        <Card variant="well" pad="none">
          <div className="grid grid-cols-2 divide-y divide-line sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            <div className="px-3 py-2.5">
              <Readout label={t("VOLUM", "VOLUME")} value={formatThinThousands(volumeKg)} unit="KG" size="m" />
            </div>
            <div className="px-3 py-2.5">
              <Readout label={t("SERII", "SETS")} value={setsLogged} size="m" />
            </div>
            <div className="px-3 py-2.5">
              <Readout label="PR" value={2} size="m" tone="accent" />
            </div>
            <div className="px-3 py-2.5">
              <Readout label="EX" value={5} size="m" />
            </div>
          </div>
        </Card>

        {/* Superset strip with 3px coral group bar */}
        <div className="flex flex-col gap-3 rounded-lg border border-line border-l-coral border-l-4 bg-plate p-3.5 shadow-plate">
          <div className="flex items-center justify-between gap-2">
            <Eyebrow>SUPERSET A</Eyebrow>
            <span className="type-micro text-text-2">
              {t("RUNDA", "ROUND")} {round} / 4
            </span>
          </div>
          <ProgressBar value={round} max={4} segments={4} tone="coral" size="xs" label="Superset rounds" />

          <div className="grid grid-cols-3 gap-2">
            {DEMO_SUPERSET.map((ex, idx) => {
              const isCurrent = idx === activeIdx;
              const isDone = idx < activeIdx;
              return (
                <button
                  key={ex.code}
                  type="button"
                  onClick={() => setActiveIdx(idx)}
                  className={cx(
                    "flex min-h-12 flex-col items-start justify-center rounded-md border px-2.5 py-1.5 text-left transition-colors dur-base",
                    isCurrent
                      ? "border-accent-text bg-control"
                      : "border-line bg-well hover:border-line-strong",
                  )}
                >
                  <span className="flex w-full items-center justify-between gap-1">
                    <span
                      className={cx(
                        "type-readout-s font-semibold",
                        isCurrent ? "text-accent-text" : isDone ? "text-text-3" : "text-text-2",
                      )}
                    >
                      {ex.code}
                    </span>
                    {isDone && <Check className="size-3.5 text-text-3" strokeWidth={2} />}
                  </span>
                  <span className="type-body-s w-full truncate text-text-2">
                    {t(ex.nameRo, ex.nameEn)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Active exercise intelligence line */}
        <div className="flex flex-col gap-1">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="type-heading text-text">{t(currentEx.nameRo, currentEx.nameEn)}</h2>
            <span className="type-readout-s text-text-2">
              {language === "ro" ? String(currentEx.weight).replace(".", ",") : currentEx.weight} × {currentEx.reps}
            </span>
          </div>
          <p className="type-micro text-text-3">
            {t("ULTIMA", "LAST")} {currentEx.weight}×{currentEx.reps} · {t("ȚINTĂ", "TARGET")}{" "}
            <span className="text-accent-text">{currentEx.weight + 2.5}×{currentEx.reps}</span>
          </p>
        </div>

        {/* Interactive LOG SET demo key (secondary so Hero CTA stays the single lime primary) */}
        <Button variant="secondary" size="lg" block onClick={handleLogDemoSet}>
          <span>{t("Salvează seria", "Log set")}</span>
          <span className="type-micro text-accent-text">
            {currentEx.code} → {nextEx.code}
          </span>
        </Button>
      </div>
    </Card>
  );
}

function BarbellPreviewInstrument() {
  const { t } = useLanguage();
  const perSide = [20, 20, 2.5, 1.25];
  const barHeight = 140;
  const centerY = barHeight / 2;

  return (
    <Card variant="plate" pad="md" className="gap-4">
      <div className="flex items-center justify-between gap-2">
        <Eyebrow>{t("CALCULATOR DISCURI · BARĂ OLIMPICĂ 20 KG", "PLATE CALCULATOR · 20 KG OLYMPIC BAR")}</Eyebrow>
        <Badge tone="outline">AUTO</Badge>
      </div>

      <Card variant="well" pad="md" className="items-center justify-center">
        <svg
          viewBox="0 0 420 140"
          role="img"
          aria-label={t("Bară încărcată cu 107,5 kg: 20, 20, 2,5 și 1,25 kg pe fiecare parte", "Barbell loaded to 107.5 kg: 20, 20, 2.5 and 1.25 kg per side")}
          className="h-36 w-full"
        >
          {/* Shaft */}
          <rect x="20" y={centerY - 3} width="380" height="6" rx="2" fill="var(--text-3)" />
          {/* Sleeves */}
          <rect x="20" y={centerY - 5} width="108" height="10" rx="2" fill="var(--text-2)" />
          <rect x="292" y={centerY - 5} width="108" height="10" rx="2" fill="var(--text-2)" />
          {/* Inner collars */}
          <rect x="124" y={centerY - 12} width="6" height="24" rx="1" fill="var(--text-2)" />
          <rect x="290" y={centerY - 12} width="6" height="24" rx="1" fill="var(--text-2)" />

          {/* Symmetrical plates */}
          {(() => {
            const elements = [];
            let rightX = 298;
            let leftX = 122;
            for (let i = 0; i < perSide.length; i++) {
              const kg = perSide[i];
              const spec = getPlateVisualSpec(kg, "kg");
              const h = Math.round(spec.heightRatio * 108);
              const w = Math.max(10, Math.round(spec.widthRatio * 22));
              const y = centerY - h / 2;
              leftX -= w;
              elements.push(
                <g key={`l-${i}`}>
                  <rect
                    x={leftX}
                    y={y}
                    width={w}
                    height={h}
                    rx="2"
                    fill={spec.fill}
                    stroke={spec.bordered ? "var(--line-strong)" : undefined}
                    strokeWidth={spec.bordered ? 1 : 0}
                  />
                </g>,
                <g key={`r-${i}`}>
                  <rect
                    x={rightX}
                    y={y}
                    width={w}
                    height={h}
                    rx="2"
                    fill={spec.fill}
                    stroke={spec.bordered ? "var(--line-strong)" : undefined}
                    strokeWidth={spec.bordered ? 1 : 0}
                  />
                </g>,
              );
              rightX += w + 2;
              leftX -= 2;
            }
            return elements;
          })()}
        </svg>
      </Card>

      <div className="grid grid-cols-2 divide-x divide-line rounded-lg border border-line bg-well">
        <div className="p-3">
          <Readout label={t("PE FIECARE PARTE", "PER SIDE")} value="20 + 20 + 2.5 + 1.25" unit="KG" size="s" />
        </div>
        <div className="p-3">
          <Readout label="TOTAL" value="107.5" unit="KG" size="m" />
        </div>
      </div>
    </Card>
  );
}

function ProgressPreviewInstrument() {
  const { t } = useLanguage();
  const muscles = [
    { nameRo: "Piept", nameEn: "Chest", sets: 14, recovery: 52 },
    { nameRo: "Cvadriceps", nameEn: "Quadriceps", sets: 12, recovery: 64 },
    { nameRo: "Spate sus", nameEn: "Upper back", sets: 16, recovery: 78 },
    { nameRo: "Biceps femural", nameEn: "Hamstrings", sets: 8, recovery: 91 },
  ];

  return (
    <Card variant="plate" pad="md" className="gap-4">
      <div className="flex items-center justify-between gap-2">
        <Eyebrow>{t("VOLUM & RECUPERARE · 7 ZILE", "VOLUME & RECOVERY · 7 DAYS")}</Eyebrow>
        <Badge tone="ice">7D</Badge>
      </div>

      <Card variant="well" pad="none">
        <div className="grid grid-cols-3 divide-x divide-line">
          <div className="p-3">
            <Readout label="BENCH E1RM" value="129.0" unit="KG" delta="▲ 2.5 KG" size="m" />
          </div>
          <div className="p-3">
            <Readout label={t("SERII 7Z", "7D SETS")} value="50" size="m" />
          </div>
          <div className="p-3">
            <Readout label={t("RECUPERARE", "RECOVERY")} value="74" unit="%" size="m" />
          </div>
        </div>
      </Card>

      <div className="flex flex-col gap-3">
        {muscles.map((m) => (
          <div key={m.nameEn} className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <span className="type-body-s font-medium text-text">{t(m.nameRo, m.nameEn)}</span>
              <span className="type-micro text-text-3">
                {m.sets} {t("SERII", "SETS")} · {m.recovery}% REC
              </span>
            </div>
            <ProgressBar
              value={m.recovery}
              max={100}
              tone={m.recovery < 60 ? "coral" : "ice"}
              size="sm"
              label={t(m.nameRo, m.nameEn)}
            />
          </div>
        ))}
      </div>
    </Card>
  );
}

function NutritionPreviewInstrument() {
  const { t } = useLanguage();
  // 270° SVG arc gauge (Section 4.6)
  const size = 140;
  const stroke = 8;
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const arcLen = circumference * 0.75; // 270 deg
  const pct = 1640 / 2450;
  const fillLen = arcLen * pct;

  return (
    <Card variant="plate" pad="md" className="gap-4">
      <div className="flex items-center justify-between gap-2">
        <Eyebrow>{t("INSTRUMENT MACRO · TDEE ADAPTIV", "MACRO INSTRUMENT · ADAPTIVE TDEE")}</Eyebrow>
        <Badge tone="outline">2 450 KCAL</Badge>
      </div>

      <Card variant="well" pad="md">
        <div className="flex flex-col items-center gap-6 sm:flex-row">
          <div className="relative flex size-36 shrink-0 items-center justify-center">
            <svg viewBox={`0 0 ${size} ${size}`} className="size-full rotate-135" aria-hidden="true">
              <circle
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke="var(--control)"
                strokeWidth={stroke}
                strokeDasharray={`${arcLen} ${circumference}`}
                strokeLinecap="butt"
              />
              <circle
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke="var(--accent-text)"
                strokeWidth={stroke}
                strokeDasharray={`${fillLen} ${circumference}`}
                strokeLinecap="butt"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="type-readout font-semibold text-text">1 640</span>
              <span className="type-micro-s text-text-3">/ 2 450 KCAL</span>
            </div>
          </div>

          <div className="flex w-full min-w-0 flex-1 flex-col gap-3">
            {[
              { code: t("PROTEINE", "PROTEIN"), val: 142, max: 180, tone: "coral" as const },
              { code: t("CARBOHIDRAȚI", "CARBS"), val: 184, max: 260, tone: "ice" as const },
              { code: t("GRĂSIMI", "FAT"), val: 52, max: 72, tone: "lilac" as const },
            ].map((macro) => (
              <div key={macro.code} className="flex flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="type-micro text-text-3">{macro.code}</span>
                  <span className="type-readout-s text-text">
                    {macro.val} <span className="text-text-3">/ {macro.max} G</span>
                  </span>
                </div>
                <ProgressBar value={macro.val} max={macro.max} target={macro.max} tone={macro.tone} size="md" />
              </div>
            ))}
          </div>
        </div>
      </Card>
    </Card>
  );
}

function GymReceptionPreviewInstrument() {
  const { t } = useLanguage();
  const feed = [
    { time: "18:42", name: "Andrei M.", status: "ACTIVE" as const },
    { time: "18:39", name: "Elena P.", status: "ACTIVE" as const },
    { time: "18:31", name: "Radu C.", status: "EXPIRING" as const },
  ];

  return (
    <Card variant="plate" pad="md" className="gap-4">
      <div className="flex items-center justify-between gap-2">
        <Eyebrow>{t("RECEPȚIE QR · STREAM LIVE", "QR RECEPTION · LIVE STREAM")}</Eyebrow>
        <Badge tone="accent" live>
          LIVE
        </Badge>
      </div>

      <Card variant="well" pad="none">
        <div className="grid grid-cols-3 divide-x divide-line">
          <div className="p-3">
            <Readout label={t("AZI", "IN TODAY")} value="84" size="m" />
          </div>
          <div className="p-3">
            <Readout label={t("ACUM", "IN NOW")} value="27" size="m" />
          </div>
          <div className="p-3">
            <Readout label={t("EXPIRĂ", "EXPIRING")} value="4" size="m" tone="gold" />
          </div>
        </div>
      </Card>

      <div className="flex flex-col">
        {feed.map((row, idx) => (
          <div
            key={`${row.time}-${row.name}`}
            className={cx("flex h-12 items-center justify-between gap-3", idx > 0 && "border-t border-line")}
          >
            <div className="flex items-center gap-3">
              <span className={cx("type-readout-s", idx === 0 ? "text-accent-text" : "text-text-3")}>
                {row.time}
              </span>
              <span className="type-body font-medium text-text">{row.name}</span>
            </div>
            <Badge tone={row.status === "ACTIVE" ? "accent" : "gold"}>
              {row.status === "ACTIVE" ? t("ACTIV", "ACTIVE") : t("3 ZILE", "3 DAYS")}
            </Badge>
          </div>
        ))}
      </div>
    </Card>
  );
}

export function LandingPage() {
  const { language, setLanguage, t } = useLanguage();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const specRows = [
    {
      code: "OFFLINE",
      descRo: "Logare completă fără conexiune la internet; coada locală se sincronizează automat la reconectare.",
      descEn: "Full workout and metric logging without a connection; queued entries sync automatically on reconnect.",
    },
    {
      code: "PRIVACY",
      descRo: "Pozele de progres sunt criptate local și pot fi comparate side-by-side cu slider Before/After.",
      descEn: "Progress photos stay encrypted and compare side-by-side with a calibrated Before/After slider.",
    },
    {
      code: "SUPERSETS",
      descRo: "Grupare A1–A4 round-robin cu contor de runde și declanșare inteligentă a pauzei.",
      descEn: "A1–A4 round-robin grouping with round tracking and configurable per-set or per-round rest.",
    },
    {
      code: "PLATES",
      descRo: "Calculator vizual de discuri calibrate pe bară cu inventar propriu și preset-uri 20 / 15 / EZ / Smith.",
      descEn: "Visual barbell plate calculator with custom plate inventory and Olympic, EZ, Trap, and Smith presets.",
    },
    {
      code: "HEATMAP",
      descRo: "Hartă musculară 2D față/spate cu volum și recuperare calculate pe ferestre 7D / 14D / 30D.",
      descEn: "Front and back 2D anatomical heatmap tracking weekly volume and muscle recovery across 7D / 14D / 30D.",
    },
    {
      code: "NUTRITION",
      descRo: "Scanare coduri de bare, șabloane de mese, TDEE adaptiv și planuri alimentare exportabile PDF.",
      descEn: "Barcode scanning, meal templates, adaptive TDEE targets, and print-ready PDF meal plans.",
    },
    {
      code: "COACH",
      descRo: "Programe pe săptămâni, planuri alimentare, check-in săptămânal și monitorizare aderență clienți.",
      descEn: "Multi-week program builder, meal plans, weekly check-in reviews, and client adherence tracking.",
    },
    {
      code: "GYM",
      descRo: "Check-in QR pentru membri și panou live de recepție SSE cu prezență orară și expirări abonamente.",
      descEn: "Member QR check-in scanner and live SSE reception desk with hourly occupancy and expiry alerts.",
    },
  ];

  const featureBands = [
    {
      id: "floor",
      eyebrowRo: "01 · SALĂ DE FORȚĂ",
      eyebrowEn: "01 · GYM FLOOR",
      titleRo: "Rapid între serii, calibrat la disc",
      titleEn: "Fast between sets, calibrated to the plate",
      bodyRo:
        "Steppere mari, superset-uri fără scroll și calculator automat de discuri — totul în zona degetului mare.",
      bodyEn:
        "Large numeric wells, zero-scroll superset transitions, and instant barbell plate math built for the gym floor.",
      facts: [
        { k: "TARGETS", v: "≥ 48 PX" },
        { k: "UNITS", v: "KG / LB" },
        { k: "OFFLINE", v: "100%" },
      ],
      visual: <BarbellPreviewInstrument />,
    },
    {
      id: "progress",
      eyebrowRo: "02 · PROGRES & ANALITICĂ",
      eyebrowEn: "02 · PROGRESS & ANALYTICS",
      titleRo: "Volum, recuperare și recorduri clare",
      titleEn: "Volume, recovery, and clear records",
      bodyRo:
        "Vezi exact ce grupe musculare sunt încărcate vs. recuperate, urmărește e1RM și exportă carduri PNG de PR.",
      bodyEn:
        "See which muscle groups are fatigued versus recovered, track estimated 1RM, and export flat PNG PR cards.",
      facts: [
        { k: "WINDOWS", v: "7 / 14 / 30D" },
        { k: "EXPORT", v: "9:16 & 4:5 PNG" },
        { k: "PHOTOS", v: "ENCRYPTED" },
      ],
      visual: <ProgressPreviewInstrument />,
    },
    {
      id: "nutrition",
      eyebrowRo: "03 · NUTRIȚIE",
      eyebrowEn: "03 · NUTRITION",
      titleRo: "Calorii și macro fără zgomot vizual",
      titleEn: "Calories and macros without clutter",
      bodyRo:
        "Un singur instrument de calorii cu bare clare P/C/F, scaner de coduri de bare și ținte TDEE calibrate din datele tale.",
      bodyEn:
        "One calorie gauge with crisp P/C/F bars, barcode lookup, and TDEE targets derived from your real intake and weight.",
      facts: [
        { k: "BARCODE", v: "OPEN FOOD FACTS" },
        { k: "TARGETS", v: "ADAPTIVE TDEE" },
        { k: "PLANS", v: "PRINT & PDF" },
      ],
      visual: <NutritionPreviewInstrument />,
    },
    {
      id: "coach-gym",
      eyebrowRo: "04 · COACHING & SĂLI QR",
      eyebrowEn: "04 · COACHING & QR GYMS",
      titleRo: "Același sistem pentru antrenori și recepție",
      titleEn: "One system for coaches and live reception",
      bodyRo:
        "Construiește programe cu aceleași superset-uri pe care le vede clientul și scanează abonamente QR în recepție.",
      bodyEn:
        "Build programs with the exact superset structure clients train from and run live QR check-in at the front desk.",
      facts: [
        { k: "STREAM", v: "SSE LIVE" },
        { k: "CHECK-IN", v: "WEEKLY + SLIDER" },
        { k: "SELF-HOST", v: "POSTGRESQL" },
      ],
      visual: <GymReceptionPreviewInstrument />,
    },
  ];

  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-text">
      {/* Top bar (64px, canvas, bottom hairline on scroll) */}
      <header
        className={cx(
          "sticky top-0 z-40 h-16 bg-canvas transition-[border-color] dur-fast",
          scrolled ? "border-b border-line" : "border-b border-transparent",
        )}
      >
        <div className="mx-auto flex h-full w-full screen-wide items-center justify-between gap-3 px-4 lg:px-8">
          <Link href="/" className="wordmark-mono text-text">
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
            <span className="hidden sm:inline-flex">
              <Link href="/login" className={buttonClass({ variant: "ghost", size: "sm" })}>
                {t("Autentificare", "Log in")}
              </Link>
            </span>
            <Link href="/register" className={buttonClass({ variant: "secondary", size: "sm" })}>
              {t("Creează cont", "Create account")}
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full screen-wide flex-1 flex-col px-4 lg:px-8">
        {/* Hero: 7 + 5 desktop grid, live Demo Instrument right */}
        <section className="grid grid-cols-1 items-center gap-10 py-12 lg:grid-cols-12 lg:gap-12 lg:py-20">
          <div className="flex flex-col gap-6 lg:col-span-7">
            <Eyebrow>OFFLINE-FIRST · PRIVATE · RO / EN</Eyebrow>
            <h1 className="type-display max-w-2xl text-text">
              {t("Antrenament, măsurat la gram.", "Training, measured to the gram.")}
            </h1>
            <p className="type-body max-w-xl text-text-2">
              {t(
                "Jurnal open-source de forță, cardio, nutriție și coaching. Proiectat ca un instrument de laborator — rapid pe podeaua sălii, funcțional offline.",
                "Open-source training, nutrition, and coaching instrument. Engineered for the gym floor, private by default, built to run offline.",
              )}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link href="/register" className={buttonClass({ variant: "primary", size: "lg" })}>
                <span>{t("Începe gratuit", "Create account")}</span>
                <ArrowRight className="size-4.5" strokeWidth={1.75} />
              </Link>
              <Link href="/login" className={buttonClass({ variant: "secondary", size: "lg" })}>
                {t("Autentificare", "Log in")}
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5">
            <DemoWorkoutInstrument />
          </div>
        </section>

        {/* Hardware Spec Sheet (signature) */}
        <section aria-labelledby="spec-sheet-heading" className="border-t border-line py-12 lg:py-16">
          <div className="mb-6 flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="spec-sheet-heading" className="type-title text-text">
              {t("Specificații sistem", "System specification")}
            </h2>
            <Eyebrow>WEB PWA · ANDROID · SELF-HOSTED</Eyebrow>
          </div>

          <div className="flex flex-col border-t border-line">
            {specRows.map((row) => (
              <div
                key={row.code}
                className="grid grid-cols-1 gap-1.5 border-b border-line py-4 sm:grid-cols-12 sm:items-baseline sm:gap-6"
              >
                <span className="type-micro text-text-3 sm:col-span-3">{row.code}</span>
                <p className="type-body text-text sm:col-span-9">{t(row.descRo, row.descEn)}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Four Feature Bands separated by 1px rules, alternating 5/7 split */}
        {featureBands.map((band, index) => {
          const reversed = index % 2 === 1;
          return (
            <section
              key={band.id}
              className="grid grid-cols-1 items-center gap-8 border-t border-line py-12 lg:grid-cols-12 lg:gap-12 lg:py-16"
            >
              <div
                className={cx(
                  "flex flex-col gap-4 lg:col-span-5",
                  reversed && "lg:order-2",
                )}
              >
                <Eyebrow>{t(band.eyebrowRo, band.eyebrowEn)}</Eyebrow>
                <h2 className="type-title-l text-text">{t(band.titleRo, band.titleEn)}</h2>
                <p className="type-body text-text-2">{t(band.bodyRo, band.bodyEn)}</p>
                <div className="mt-2 grid grid-cols-3 gap-3 border-t border-line pt-4">
                  {band.facts.map((fact) => (
                    <div key={fact.k} className="flex flex-col gap-1">
                      <span className="type-micro-s text-text-3">{fact.k}</span>
                      <span className="type-readout-s text-text">{fact.v}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className={cx("lg:col-span-7", reversed && "lg:order-1")}>
                {band.visual}
              </div>
            </section>
          );
        })}
      </main>

      {/* Footer */}
      <footer className="border-t border-line bg-canvas">
        <div className="mx-auto flex w-full screen-wide flex-wrap items-center justify-between gap-4 px-4 py-8 lg:px-8">
          <div className="flex items-center gap-4">
            <span className="wordmark-mono text-text">REPLOG</span>
            <span className="type-micro-s text-text-3">INSTRUMENT · 2030.1</span>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <Link href="/privacy" className="type-body-s text-text-2 transition-colors dur-fast hover:text-text">
              {t("Confidențialitate", "Privacy")}
            </Link>
            <a
              href={LINKS.githubWeb}
              target="_blank"
              rel="noopener noreferrer"
              className="type-body-s text-text-2 transition-colors dur-fast hover:text-text"
            >
              GitHub Web
            </a>
            <a
              href={LINKS.githubMobile}
              target="_blank"
              rel="noopener noreferrer"
              className="type-body-s text-text-2 transition-colors dur-fast hover:text-text"
            >
              GitHub Mobile
            </a>
            <Segmented
              size="sm"
              label={t("Limbă footer", "Footer language")}
              value={language}
              onChange={(val) => setLanguage(val as "ro" | "en")}
              options={[
                { value: "ro", label: "RO" },
                { value: "en", label: "EN" },
              ]}
            />
          </div>
        </div>
      </footer>
    </div>
  );
}

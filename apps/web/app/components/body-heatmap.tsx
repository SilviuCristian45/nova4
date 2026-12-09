"use client";

import { useMemo, useState } from "react";
import { Activity, Flame } from "lucide-react";
import {
  computeMuscleHeatmap,
  MUSCLE_META,
  type AnatomicalMuscle,
  type HeatmapSetInput,
  type MuscleHeatmapEntry,
} from "@replog/shared";
import { useLanguage } from "./language-provider";
import { ExerciseName } from "./exercise-name";
import { Badge, Card, Eyebrow, Segmented, cx } from "./ui";

type LayerMode = "recovery" | "volume";

function muscleFill(entry: MuscleHeatmapEntry, layer: LayerMode): string {
  if (entry.effectiveSets <= 0) return "var(--inner)";
  if (layer === "recovery") {
    if (entry.status === "fatigued") return "var(--coral)";
    if (entry.status === "recovering") return "var(--gold)";
    return "var(--lime)";
  }
  switch (entry.volumeLevel) {
    case 1:
      return "rgba(200, 240, 49, 0.30)";
    case 2:
      return "rgba(200, 240, 49, 0.62)";
    case 3:
      return "var(--lime)";
    case 4:
      return "var(--coral)";
    default:
      return "var(--inner)";
  }
}

function muscleStroke(selected: boolean, active: boolean): string {
  if (selected) return "var(--foreground)";
  return active ? "rgba(0,0,0,0.45)" : "var(--card-border-strong)";
}

function FrontBodySvg({
  muscles,
  layer,
  selected,
  onSelect,
}: {
  muscles: Record<AnatomicalMuscle, MuscleHeatmapEntry>;
  layer: LayerMode;
  selected: AnatomicalMuscle | null;
  onSelect: (m: AnatomicalMuscle) => void;
}) {
  const partProps = (m: AnatomicalMuscle) => ({
    fill: muscleFill(muscles[m], layer),
    stroke: muscleStroke(selected === m, muscles[m].effectiveSets > 0),
    strokeWidth: selected === m ? 2 : 1,
    onClick: () => onSelect(m),
    className: "cursor-pointer transition-opacity hover:opacity-85",
  });

  return (
    <svg viewBox="0 0 180 340" className="h-[268px] w-auto select-none" role="img" aria-label="Front body muscle map">
      {/* Head & neck silhouette */}
      <circle cx="90" cy="24" r="15" fill="var(--inner)" stroke="var(--card-border)" strokeWidth="1" />
      <rect x="82" y="38" width="16" height="12" rx="4" fill="var(--inner)" stroke="var(--card-border)" strokeWidth="1" />
      {/* Traps collar */}
      <path d="M68 50 L82 44 L98 44 L112 50 L108 58 L72 58 Z" {...partProps("traps")} />
      {/* Shoulders */}
      <ellipse cx="52" cy="68" rx="13" ry="15" {...partProps("shoulders")} />
      <ellipse cx="128" cy="68" rx="13" ry="15" {...partProps("shoulders")} />
      {/* Chest */}
      <path d="M64 58 Q77 56 89 62 L89 92 Q74 96 63 86 Z" {...partProps("chest")} />
      <path d="M116 58 Q103 56 91 62 L91 92 Q106 96 117 86 Z" {...partProps("chest")} />
      {/* Biceps */}
      <rect x="40" y="84" width="16" height="38" rx="7" {...partProps("biceps")} />
      <rect x="124" y="84" width="16" height="38" rx="7" {...partProps("biceps")} />
      {/* Forearms */}
      <rect x="36" y="125" width="14" height="44" rx="6" {...partProps("forearms")} />
      <rect x="130" y="125" width="14" height="44" rx="6" {...partProps("forearms")} />
      {/* Abs */}
      <rect x="74" y="96" width="32" height="58" rx="8" {...partProps("abs")} />
      <line x1="90" y1="98" x2="90" y2="152" stroke="var(--background)" strokeWidth="1.2" opacity="0.45" className="pointer-events-none" />
      <line x1="76" y1="115" x2="104" y2="115" stroke="var(--background)" strokeWidth="1.2" opacity="0.45" className="pointer-events-none" />
      <line x1="76" y1="133" x2="104" y2="133" stroke="var(--background)" strokeWidth="1.2" opacity="0.45" className="pointer-events-none" />
      {/* Quads */}
      <path d="M62 162 L84 162 L81 242 L64 242 Z" {...partProps("quads")} />
      <path d="M96 162 L118 162 L116 242 L99 242 Z" {...partProps("quads")} />
      {/* Adductors */}
      <path d="M84 164 L89 164 L88 220 L82 220 Z" {...partProps("adductors")} />
      <path d="M91 164 L96 164 L98 220 L92 220 Z" {...partProps("adductors")} />
      {/* Calves (front tibia/calf outline) */}
      <path d="M66 250 L82 250 L80 318 L68 318 Z" {...partProps("calves")} />
      <path d="M98 250 L114 250 L112 318 L100 318 Z" {...partProps("calves")} />
    </svg>
  );
}

function BackBodySvg({
  muscles,
  layer,
  selected,
  onSelect,
}: {
  muscles: Record<AnatomicalMuscle, MuscleHeatmapEntry>;
  layer: LayerMode;
  selected: AnatomicalMuscle | null;
  onSelect: (m: AnatomicalMuscle) => void;
}) {
  const partProps = (m: AnatomicalMuscle) => ({
    fill: muscleFill(muscles[m], layer),
    stroke: muscleStroke(selected === m, muscles[m].effectiveSets > 0),
    strokeWidth: selected === m ? 2 : 1,
    onClick: () => onSelect(m),
    className: "cursor-pointer transition-opacity hover:opacity-85",
  });

  return (
    <svg viewBox="0 0 180 340" className="h-[268px] w-auto select-none" role="img" aria-label="Back body muscle map">
      {/* Head & neck */}
      <circle cx="90" cy="24" r="15" fill="var(--inner)" stroke="var(--card-border)" strokeWidth="1" />
      <rect x="82" y="38" width="16" height="12" rx="4" fill="var(--inner)" stroke="var(--card-border)" strokeWidth="1" />
      {/* Traps diamond */}
      <path d="M70 50 L90 42 L110 50 L102 82 L90 92 L78 82 Z" {...partProps("traps")} />
      {/* Rear shoulders */}
      <ellipse cx="52" cy="68" rx="13" ry="15" {...partProps("shoulders")} />
      <ellipse cx="128" cy="68" rx="13" ry="15" {...partProps("shoulders")} />
      {/* Lats / Upper back */}
      <path d="M62 66 L76 72 L86 96 L86 122 L66 116 Z" {...partProps("back")} />
      <path d="M118 66 L104 72 L94 96 L94 122 L114 116 Z" {...partProps("back")} />
      {/* Lower back */}
      <rect x="74" y="122" width="32" height="32" rx="6" {...partProps("lower_back")} />
      {/* Triceps */}
      <rect x="40" y="84" width="16" height="38" rx="7" {...partProps("triceps")} />
      <rect x="124" y="84" width="16" height="38" rx="7" {...partProps("triceps")} />
      {/* Forearms */}
      <rect x="36" y="125" width="14" height="44" rx="6" {...partProps("forearms")} />
      <rect x="130" y="125" width="14" height="44" rx="6" {...partProps("forearms")} />
      {/* Glutes */}
      <path d="M64 156 Q77 154 89 162 L89 194 Q74 198 63 184 Z" {...partProps("glutes")} />
      <path d="M116 156 Q103 154 91 162 L91 194 Q106 198 117 184 Z" {...partProps("glutes")} />
      {/* Abductors (outer hip) */}
      <rect x="57" y="164" width="6" height="24" rx="3" {...partProps("abductors")} />
      <rect x="117" y="164" width="6" height="24" rx="3" {...partProps("abductors")} />
      {/* Hamstrings */}
      <path d="M64 196 L86 196 L83 246 L66 246 Z" {...partProps("hamstrings")} />
      <path d="M94 196 L116 196 L114 246 L97 246 Z" {...partProps("hamstrings")} />
      {/* Calves */}
      <path d="M65 252 Q74 248 83 254 L80 318 L68 318 Z" {...partProps("calves")} />
      <path d="M97 254 Q106 248 115 252 L112 318 L100 318 Z" {...partProps("calves")} />
    </svg>
  );
}

export function BodyHeatmapCard({
  sets,
  today,
  maxWindowDays = 30,
}: {
  sets: readonly HeatmapSetInput[];
  today: string;
  maxWindowDays?: number;
}) {
  const { t, language, locale } = useLanguage();
  const [layer, setLayer] = useState<LayerMode>("recovery");
  const [windowDays, setWindowDays] = useState<number>(7);
  const [selected, setSelected] = useState<AnatomicalMuscle | null>(null);

  const effectiveWindow = maxWindowDays < windowDays ? maxWindowDays : windowDays;

  const heatmap = useMemo(
    () => computeMuscleHeatmap(sets, { today, windowDays: effectiveWindow }),
    [sets, today, effectiveWindow],
  );

  const activeSelection = selected ?? heatmap.ranked.find((m) => m.effectiveSets > 0)?.muscle ?? "chest";
  const detail = heatmap.muscles[activeSelection];
  const meta = MUSCLE_META[activeSelection];

  const statusText = (entry: MuscleHeatmapEntry) => {
    if (entry.status === "fatigued") return { label: t("Obosit", "Fatigued"), tone: "coral" as const };
    if (entry.status === "recovering") return { label: t("În recuperare", "Recovering"), tone: "gold" as const };
    if (entry.status === "recovered") return { label: t("Recuperat", "Recovered"), tone: "lime" as const };
    return { label: t("Neantrenat", "Untrained"), tone: undefined };
  };

  return (
    <Card className="gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <Eyebrow>{t("Hartă musculară 2D", "2D Body Heatmap")}</Eyebrow>
          <h2 className="text-[18px] font-bold tracking-[-0.02em] text-foreground">
            {layer === "recovery"
              ? t("Recuperare & oboseală musculară", "Muscle recovery & fatigue")
              : t("Volum efectiv per grupă musculară", "Effective sets per muscle group")}
          </h2>
          <p className="text-[12.5px] text-muted">
            {t(
              `${heatmap.totalWorkingSets} seturi de lucru în ultimele ${effectiveWindow} zile (mușchi primar +1, secundar +0.5).`,
              `${heatmap.totalWorkingSets} working sets in the last ${effectiveWindow} days (primary +1, secondary +0.5).`,
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            inCard
            label={t("Strat hartă", "Heatmap layer")}
            value={layer}
            onChange={(v) => setLayer(v as LayerMode)}
            options={[
              { value: "recovery", label: t("Recuperare", "Recovery"), icon: Activity },
              { value: "volume", label: t("Volum", "Volume"), icon: Flame },
            ]}
          />
          {maxWindowDays >= 14 && (
            <Segmented
              inCard
              label={t("Fereastră zile", "Day window")}
              value={String(effectiveWindow)}
              onChange={(v) => setWindowDays(Number(v))}
              options={[
                { value: "7", label: t("7Z", "7D") },
                { value: "14", label: t("14Z", "14D") },
                ...(maxWindowDays >= 30 ? [{ value: "30", label: t("30Z", "30D") }] : []),
              ]}
            />
          )}
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-3 text-[11.5px] text-soft">
        {layer === "recovery" ? (
          <>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-coral" />
              {t("Obosit (<24h)", "Fatigued (<24h)")}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-gold" />
              {t("În recuperare", "Recovering")}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-lime" />
              {t("Recuperat", "Recovered")}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full border border-card-border-strong bg-inner" />
              {t("Neantrenat", "Untrained")}
            </span>
          </>
        ) : (
          <>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full border border-card-border-strong bg-inner" />
              0 {t("seturi", "sets")}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full" style={{ background: "rgba(200,240,49,0.35)" }} />
              1–4
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full" style={{ background: "rgba(200,240,49,0.68)" }} />
              5–9
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-lime" />
              10–16 ({t("optim", "optimal")})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-coral" />
              &gt;16 ({t("încărcare mare", "high load")})
            </span>
          </>
        )}
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,0.95fr)] md:items-start">
        {/* Front & Back SVGs */}
        <div className="flex items-center justify-around gap-2 rounded-lg border border-card-border bg-background/60 px-3 py-4">
          <div className="flex flex-col items-center gap-1.5">
            <FrontBodySvg muscles={heatmap.muscles} layer={layer} selected={activeSelection} onSelect={setSelected} />
            <span className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-muted">
              {t("Față", "Front")}
            </span>
          </div>
          <div className="flex flex-col items-center gap-1.5">
            <BackBodySvg muscles={heatmap.muscles} layer={layer} selected={activeSelection} onSelect={setSelected} />
            <span className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-muted">
              {t("Spate", "Back")}
            </span>
          </div>
        </div>

        {/* Selected muscle detail + quick pills */}
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-2.5 rounded-md border border-card-border bg-inner p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[16px] font-bold text-foreground">
                {language === "ro" ? meta.ro : meta.en}
              </h3>
              <Badge tone={statusText(detail).tone}>{statusText(detail).label}</Badge>
            </div>

            <div className="grid grid-cols-3 gap-2 border-y border-line py-2.5">
              <div className="flex flex-col gap-0.5">
                <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-muted">
                  {t("Seturi efective", "Effective sets")}
                </span>
                <span className="font-mono text-lg font-bold text-foreground tabular-nums">
                  {detail.effectiveSets.toLocaleString(locale)}
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-muted">
                  {t("Recuperare", "Recovery")}
                </span>
                <span className="font-mono text-lg font-bold text-lime-text tabular-nums">
                  {detail.recoveryPct === null ? "—" : `${detail.recoveryPct}%`}
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-muted">
                  {t("Ultima dată", "Last worked")}
                </span>
                <span className="font-mono text-sm font-semibold text-soft tabular-nums">
                  {detail.daysSinceWorked === null
                    ? "—"
                    : detail.daysSinceWorked === 0
                      ? t("Azi", "Today")
                      : t(`acum ${detail.daysSinceWorked}z`, `${detail.daysSinceWorked}d ago`)}
                </span>
              </div>
            </div>

            {detail.exercises.length > 0 ? (
              <div className="flex flex-col gap-1">
                <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-muted">
                  {t("Exerciții care au contribuit", "Contributing exercises")}
                </span>
                <ul className="flex flex-col gap-1 text-[12.5px]">
                  {detail.exercises.slice(0, 4).map((ex) => (
                    <li key={ex.exercise} className="flex items-center justify-between gap-2">
                      <span className="truncate text-soft">
                        <ExerciseName id={ex.exercise} />
                      </span>
                      <span className="shrink-0 font-mono text-[11.5px] font-semibold text-foreground tabular-nums">
                        {ex.sets} {t(ex.sets === 1 ? "set" : "seturi", ex.sets === 1 ? "set" : "sets")}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="text-xs text-muted">
                {t(
                  `Niciun set lucrat în ultimele ${effectiveWindow} zile pentru această grupă.`,
                  `No working sets in the last ${effectiveWindow} days for this muscle group.`,
                )}
              </p>
            )}
          </div>

          {/* Ranked muscle chips */}
          <div className="flex flex-wrap gap-1.5">
            {heatmap.ranked.map((entry) => {
              const m = MUSCLE_META[entry.muscle];
              const isSelected = activeSelection === entry.muscle;
              return (
                <button
                  key={entry.muscle}
                  type="button"
                  onClick={() => setSelected(entry.muscle)}
                  className={cx(
                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] font-semibold transition-colors",
                    isSelected
                      ? "border-lime-border bg-lime-soft text-lime-text"
                      : "border-card-border bg-inner text-soft hover:border-card-border-strong",
                  )}
                >
                  <span
                    className="size-2 rounded-full"
                    style={{ backgroundColor: muscleFill(entry, layer) }}
                  />
                  <span>{language === "ro" ? m.ro : m.en}</span>
                  <span className="font-mono text-[10.5px] opacity-80 tabular-nums">
                    {entry.effectiveSets}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </Card>
  );
}

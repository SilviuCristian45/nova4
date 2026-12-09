"use client";

// Instrument 2D Body Heatmap (Section 4.4):
// Desktop: Front & Back figures side-by-side (320px tall) in one L2 well + breakdown list right (5/7 split).
// Mobile: Front/Back Segmented sm toggle + breakdown list below.
// Volume = 5-step ice ramp, Recovery = 5-step coral fatigue ramp (100% recovered = control, >=3:1 step 1 vs control).
// Every muscle is keyboard-focusable in top-to-bottom order with descriptive aria-label.

import { useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import {
  computeMuscleHeatmap,
  MUSCLE_META,
  type AnatomicalMuscle,
  type HeatmapSetInput,
  type MuscleHeatmapEntry,
} from "@replog/shared";
import { useLanguage } from "./language-provider";
import {
  Card,
  Eyebrow,
  ProgressBar,
  Segmented,
  cx,
} from "./ui";

type LayerMode = "volume" | "recovery";

const ICE_RAMP = [
  "var(--heat-ice-1)",
  "var(--heat-ice-2)",
  "var(--heat-ice-3)",
  "var(--heat-ice-4)",
  "var(--heat-ice-5)",
] as const;

const CORAL_RAMP = [
  "var(--heat-coral-1)",
  "var(--heat-coral-2)",
  "var(--heat-coral-3)",
  "var(--heat-coral-4)",
  "var(--heat-coral-5)",
] as const;

// 5-step volume ice ramp (0 sets -> control; 1-2, 3-5, 6-9, 10-14, 15+ -> steps 1..5).
// 5-step recovery coral fatigue ramp (100% recovered / untrained -> control; 85-99, 70-84, 55-69, 40-54, <40 -> steps 1..5).
function muscleFill(entry: MuscleHeatmapEntry, layer: LayerMode): string {
  if (entry.effectiveSets <= 0) return "var(--control)";
  if (layer === "volume") {
    const s = entry.effectiveSets;
    if (s <= 2) return ICE_RAMP[0];
    if (s <= 5) return ICE_RAMP[1];
    if (s <= 9) return ICE_RAMP[2];
    if (s <= 14) return ICE_RAMP[3];
    return ICE_RAMP[4];
  }
  const rec = entry.recoveryPct ?? 100;
  if (rec >= 95) return "var(--control)";
  if (rec >= 80) return CORAL_RAMP[0];
  if (rec >= 65) return CORAL_RAMP[1];
  if (rec >= 50) return CORAL_RAMP[2];
  if (rec >= 35) return CORAL_RAMP[3];
  return CORAL_RAMP[4];
}

function buildMuscleAriaLabel(
  muscle: AnatomicalMuscle,
  entry: MuscleHeatmapEntry,
  language: "ro" | "en",
): string {
  const name = language === "ro" ? MUSCLE_META[muscle].ro : MUSCLE_META[muscle].en;
  const sets = entry.effectiveSets;
  const rec = entry.recoveryPct === null ? 100 : entry.recoveryPct;
  return language === "ro"
    ? `${name}, ${sets} seturi, ${rec}% recuperat`
    : `${name}, ${sets} sets, ${rec}% recovered`;
}

function BodyFigureSvg({
  side,
  muscles,
  layer,
  selected,
  language,
  onSelect,
}: {
  side: "front" | "back";
  muscles: Record<AnatomicalMuscle, MuscleHeatmapEntry>;
  layer: LayerMode;
  selected: AnatomicalMuscle | null;
  language: "ro" | "en";
  onSelect: (m: AnatomicalMuscle) => void;
}) {
  const handleKey = (m: AnatomicalMuscle) => (event: ReactKeyboardEvent<SVGGElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onSelect(m);
    }
  };

  const groupProps = (m: AnatomicalMuscle) => {
    const isSelected = selected === m;
    const dimmed = selected !== null && !isSelected;
    return {
      role: "button" as const,
      tabIndex: 0,
      "aria-label": buildMuscleAriaLabel(m, muscles[m], language),
      "aria-pressed": isSelected,
      onClick: () => onSelect(m),
      onKeyDown: handleKey(m),
      fill: muscleFill(muscles[m], layer),
      stroke: isSelected ? "var(--text)" : "var(--canvas)",
      strokeWidth: isSelected ? 1.5 : 0.75,
      opacity: dimmed ? 0.55 : 1,
      className: "cursor-pointer outline-none transition-opacity dur-base",
    };
  };

  return (
    <svg
      viewBox="0 0 180 340"
      className="h-80 w-auto select-none"
      role="img"
      aria-label={side === "front" ? "Front anatomical heatmap" : "Back anatomical heatmap"}
    >
      {/* Head & neck silhouette (1px line-strong outline) */}
      <circle cx="90" cy="24" r="15" fill="var(--control)" stroke="var(--line-strong)" strokeWidth="1" />
      <rect x="82" y="38" width="16" height="12" rx="4" fill="var(--control)" stroke="var(--line-strong)" strokeWidth="1" />

      {side === "front" ? (
        <>
          <g {...groupProps("traps")}>
            <path d="M68 50 L82 44 L98 44 L112 50 L108 58 L72 58 Z" />
          </g>
          <g {...groupProps("shoulders")}>
            <ellipse cx="52" cy="68" rx="13" ry="15" />
            <ellipse cx="128" cy="68" rx="13" ry="15" />
          </g>
          <g {...groupProps("chest")}>
            <path d="M64 58 Q77 56 89 62 L89 92 Q74 96 63 86 Z" />
            <path d="M116 58 Q103 56 91 62 L91 92 Q106 96 117 86 Z" />
          </g>
          <g {...groupProps("biceps")}>
            <rect x="40" y="84" width="16" height="38" rx="7" />
            <rect x="124" y="84" width="16" height="38" rx="7" />
          </g>
          <g {...groupProps("abs")}>
            <rect x="74" y="96" width="32" height="58" rx="8" />
          </g>
          <g {...groupProps("forearms")}>
            <rect x="36" y="125" width="14" height="44" rx="6" />
            <rect x="130" y="125" width="14" height="44" rx="6" />
          </g>
          <g {...groupProps("quads")}>
            <path d="M62 162 L84 162 L81 242 L64 242 Z" />
            <path d="M96 162 L118 162 L116 242 L99 242 Z" />
          </g>
          <g {...groupProps("adductors")}>
            <path d="M84 164 L89 164 L88 220 L82 220 Z" />
            <path d="M91 164 L96 164 L98 220 L92 220 Z" />
          </g>
          <g {...groupProps("calves")}>
            <path d="M66 250 L82 250 L80 318 L68 318 Z" />
            <path d="M98 250 L114 250 L112 318 L100 318 Z" />
          </g>
        </>
      ) : (
        <>
          <g {...groupProps("traps")}>
            <path d="M70 50 L90 42 L110 50 L102 82 L90 92 L78 82 Z" />
          </g>
          <g {...groupProps("shoulders")}>
            <ellipse cx="52" cy="68" rx="13" ry="15" />
            <ellipse cx="128" cy="68" rx="13" ry="15" />
          </g>
          <g {...groupProps("back")}>
            <path d="M62 66 L76 72 L86 96 L86 122 L66 116 Z" />
            <path d="M118 66 L104 72 L94 96 L94 122 L114 116 Z" />
          </g>
          <g {...groupProps("triceps")}>
            <rect x="40" y="84" width="16" height="38" rx="7" />
            <rect x="124" y="84" width="16" height="38" rx="7" />
          </g>
          <g {...groupProps("lower_back")}>
            <rect x="74" y="122" width="32" height="32" rx="6" />
          </g>
          <g {...groupProps("forearms")}>
            <rect x="36" y="125" width="14" height="44" rx="6" />
            <rect x="130" y="125" width="14" height="44" rx="6" />
          </g>
          <g {...groupProps("glutes")}>
            <path d="M64 156 Q77 154 89 162 L89 194 Q74 198 63 184 Z" />
            <path d="M116 156 Q103 154 91 162 L91 194 Q106 198 117 184 Z" />
          </g>
          <g {...groupProps("abductors")}>
            <rect x="57" y="164" width="6" height="24" rx="3" />
            <rect x="117" y="164" width="6" height="24" rx="3" />
          </g>
          <g {...groupProps("hamstrings")}>
            <path d="M64 196 L86 196 L83 246 L66 246 Z" />
            <path d="M94 196 L116 196 L114 246 L97 246 Z" />
          </g>
          <g {...groupProps("calves")}>
            <path d="M65 252 Q74 248 83 254 L80 318 L68 318 Z" />
            <path d="M97 254 Q106 248 115 252 L112 318 L100 318 Z" />
          </g>
        </>
      )}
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
  const [layer, setLayer] = useState<LayerMode>("volume");
  const [windowDays, setWindowDays] = useState<number>(7);
  const [mobileSide, setMobileSide] = useState<"front" | "back">("front");
  const [selected, setSelected] = useState<AnatomicalMuscle | null>(null);
  const rowRefs = useRef<Partial<Record<AnatomicalMuscle, HTMLButtonElement | null>>>({});

  const effectiveWindow = maxWindowDays < windowDays ? maxWindowDays : windowDays;

  const heatmap = useMemo(
    () => computeMuscleHeatmap(sets, { today, windowDays: effectiveWindow }),
    [sets, today, effectiveWindow],
  );

  // Breakdown list sorted by active layer value (most sets for volume, lowest recovery / highest fatigue for recovery).
  const sortedMuscles = useMemo(() => {
    const entries = [...heatmap.ranked];
    if (layer === "volume") {
      return entries.sort((a, b) => b.effectiveSets - a.effectiveSets);
    }
    return entries.sort((a, b) => {
      const fatigueA = a.effectiveSets > 0 ? 100 - (a.recoveryPct ?? 100) : -1;
      const fatigueB = b.effectiveSets > 0 ? 100 - (b.recoveryPct ?? 100) : -1;
      return fatigueB - fatigueA;
    });
  }, [heatmap.ranked, layer]);

  const maxSets = Math.max(1, ...sortedMuscles.map((m) => m.effectiveSets));

  function handleSelectMuscle(m: AnatomicalMuscle) {
    setSelected((prev) => (prev === m ? null : m));
    window.requestAnimationFrame(() => {
      rowRefs.current[m]?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    });
  }

  const ramp = layer === "volume" ? ICE_RAMP : CORAL_RAMP;
  const legendBounds =
    layer === "volume"
      ? ["1–2", "3–5", "6–9", "10–14", "15+"]
      : ["90%", "75%", "60%", "45%", "<35%"];

  return (
    <Card
      variant="rule"
      header={{
        title: t("Hartă musculară", "Body heatmap"),
        meta: `${heatmap.totalWorkingSets} ${t("SERII", "SETS")} · ${effectiveWindow}${t("Z", "D")}`,
        action: (
          <div className="flex flex-wrap items-center gap-2">
            <Segmented
              size="sm"
              label={t("Strat hartă", "Heatmap layer")}
              value={layer}
              onChange={(v) => setLayer(v as LayerMode)}
              options={[
                { value: "volume", label: t("Volum", "Volume") },
                { value: "recovery", label: t("Recuperare", "Recovery") },
              ]}
            />
            {maxWindowDays >= 14 && (
              <Segmented
                size="sm"
                label={t("Fereastră", "Window")}
                value={String(effectiveWindow)}
                onChange={(v) => setWindowDays(Number(v))}
                options={[
                  { value: "7", label: "7D" },
                  { value: "14", label: "14D" },
                  ...(maxWindowDays >= 30 ? [{ value: "30", label: "30D" }] : []),
                ]}
              />
            )}
          </div>
        ),
      }}
    >
      <div className="grid grid-cols-1 gap-6 pt-4 lg:grid-cols-12 lg:items-start">
        {/* Figures (5 cols desktop): front + back side by side on desktop, Segmented Front/Back on mobile */}
        <div className="flex flex-col gap-3 lg:col-span-5">
          {/* Legend right-aligned above figure */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="lg:hidden">
              <Segmented
                size="sm"
                label={t("Vedere", "View")}
                value={mobileSide}
                onChange={(v) => setMobileSide(v as "front" | "back")}
                options={[
                  { value: "front", label: t("Față", "Front") },
                  { value: "back", label: t("Spate", "Back") },
                ]}
              />
            </div>
            <div className="ml-auto flex items-center gap-1.5">
              <span className="type-micro-s text-text-3">
                {layer === "volume" ? t("SERII", "SETS") : "REC"}
              </span>
              {ramp.map((colorVar, idx) => (
                <div key={colorVar} className="flex flex-col items-center gap-0.5">
                  <span
                    className="h-2.5 w-4 rounded-xs border border-line"
                    style={{ backgroundColor: colorVar }}
                  />
                  <span className="type-micro-s text-text-3">{legendBounds[idx]}</span>
                </div>
              ))}
            </div>
          </div>

          <Card variant="well" pad="md">
            {/* Mobile: single figure */}
            <div className="flex justify-center lg:hidden">
              <BodyFigureSvg
                side={mobileSide}
                muscles={heatmap.muscles}
                layer={layer}
                selected={selected}
                language={language}
                onSelect={handleSelectMuscle}
              />
            </div>

            {/* Desktop: front & back side by side */}
            <div className="hidden items-center justify-around gap-2 lg:flex">
              <div className="flex flex-col items-center gap-1.5">
                <BodyFigureSvg
                  side="front"
                  muscles={heatmap.muscles}
                  layer={layer}
                  selected={selected}
                  language={language}
                  onSelect={handleSelectMuscle}
                />
                <Eyebrow>{t("FAȚĂ", "FRONT")}</Eyebrow>
              </div>
              <div className="flex flex-col items-center gap-1.5">
                <BodyFigureSvg
                  side="back"
                  muscles={heatmap.muscles}
                  layer={layer}
                  selected={selected}
                  language={language}
                  onSelect={handleSelectMuscle}
                />
                <Eyebrow>{t("SPATE", "BACK")}</Eyebrow>
              </div>
            </div>
          </Card>
        </div>

        {/* Breakdown list (7 cols desktop): sorted by active layer value */}
        <div className="flex max-h-96 flex-col overflow-y-auto border-t border-line lg:col-span-7">
          {sortedMuscles.map((entry) => {
            const meta = MUSCLE_META[entry.muscle];
            const isSelected = selected === entry.muscle;
            const recPct = entry.recoveryPct ?? 100;
            const fatiguePct = entry.effectiveSets > 0 ? Math.max(0, 100 - recPct) : 0;

            return (
              <button
                key={entry.muscle}
                ref={(el) => {
                  rowRefs.current[entry.muscle] = el;
                }}
                type="button"
                onClick={() => setSelected((prev) => (prev === entry.muscle ? null : entry.muscle))}
                className={cx(
                  "flex min-h-12 w-full items-center gap-4 border-b border-line px-3 py-2 text-left transition-colors dur-fast",
                  isSelected ? "bg-control" : "hover:bg-control/50",
                )}
              >
                <span className="type-body-s w-32 shrink-0 truncate font-medium text-text">
                  {language === "ro" ? meta.ro : meta.en}
                </span>
                <div className="min-w-0 flex-1">
                  <ProgressBar
                    value={layer === "volume" ? entry.effectiveSets : fatiguePct}
                    max={layer === "volume" ? maxSets : 100}
                    tone={layer === "volume" ? "ice" : "coral"}
                    size="sm"
                    label={language === "ro" ? meta.ro : meta.en}
                  />
                </div>
                <span className="type-readout-s w-20 shrink-0 text-right text-text">
                  {layer === "volume"
                    ? `${entry.effectiveSets.toLocaleString(locale)} ${t("s", "s")}`
                    : entry.effectiveSets > 0
                      ? `${recPct}%`
                      : "—"}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </Card>
  );
}

"use client";

// Instrument Plate Calculator Sheet (Section 4.3):
// Full-height mobile sheet / lg desktop modal, Target NumberWell lg, scrollable Bar preset Segmented with AUTO badge,
// symmetrical barbell SVG reading calibrated plate colours & ratios from lib/plates.ts (labels only when >=14px wide),
// PER SIDE + TOTAL + gold CLOSEST readouts, persisted 40px plate inventory chips, 1-tap Apply footer.

import { useMemo, useState } from "react";
import { Disc3 } from "lucide-react";
import {
  ALL_PLATES_KG,
  ALL_PLATES_LB,
  BAR_PRESETS,
  barPresetWeight,
  calculatePlates,
  DEFAULT_PLATE_PREFS,
  parsePlatePrefs,
  suggestBarPreset,
  type BarPresetId,
  type PlateCalculatorPrefs,
} from "@replog/shared";
import { getPlateVisualSpec, PLATE_MIN_LABEL_WIDTH_PX } from "@/lib/plates";
import { useLanguage } from "./language-provider";
import { useUnits } from "./units-provider";
import {
  Badge,
  Button,
  Card,
  Eyebrow,
  IconButton,
  NumberWell,
  Readout,
  Segmented,
  Sheet,
  cx,
} from "./ui";

const PREFS_KEY = "replog_plate_prefs_v1";

export function readPlatePrefs(): PlateCalculatorPrefs {
  if (typeof window === "undefined") return DEFAULT_PLATE_PREFS;
  try {
    return parsePlatePrefs(localStorage.getItem(PREFS_KEY));
  } catch {
    return DEFAULT_PLATE_PREFS;
  }
}

// Section 3.6: Weight step = smallest available plate pair from inventory (default 2.5 kg / 5 lb).
export function readSmallestPlatePairStep(unit: "kg" | "lb"): number {
  const prefs = readPlatePrefs();
  const list = unit === "lb" ? prefs.platesLb : prefs.platesKg;
  if (!list.length) return unit === "lb" ? 5 : 2.5;
  const smallest = Math.min(...list);
  return Math.round(smallest * 2 * 100) / 100;
}

interface PlateSvgNode {
  key: string;
  leftX: number;
  rightX: number;
  y: number;
  w: number;
  h: number;
  fill: string;
  ink: string;
  bordered?: boolean;
  weight: number;
  delayMs: number;
}

function buildSymmetricalPlates(
  platesPerSide: number[],
  unit: "kg" | "lb",
  barY: number,
  maxHeight: number,
): PlateSvgNode[] {
  const maxWidth = 24;
  const gap = 2;
  const rightStart = 324;
  const leftStart = 136;

  let cursorRight = rightStart;
  let cursorLeft = leftStart;
  const nodes: PlateSvgNode[] = [];

  for (let i = 0; i < platesPerSide.length && i < 8; i++) {
    const weight = platesPerSide[i];
    const spec = getPlateVisualSpec(weight, unit);
    const h = Math.round(maxHeight * spec.heightRatio);
    const w = Math.max(8, Math.round(maxWidth * spec.widthRatio));
    const y = barY - h / 2;
    cursorLeft -= w;

    nodes.push({
      key: `${weight}-${i}`,
      leftX: cursorLeft,
      rightX: cursorRight,
      y,
      w,
      h,
      fill: spec.fill,
      ink: spec.ink,
      bordered: spec.bordered,
      weight,
      delayMs: i * 20,
    });

    cursorRight += w + gap;
    cursorLeft -= gap;
  }
  return nodes;
}

function BarbellSvgDiagram({
  platesPerSide,
  unit,
  targetKey,
}: {
  platesPerSide: number[];
  unit: "kg" | "lb";
  targetKey: string;
}) {
  const { t } = useLanguage();
  const barY = 90;
  const maxHeight = 140;
  const nodes = buildSymmetricalPlates(platesPerSide, unit, barY, maxHeight);

  return (
    <Card variant="well" pad="md" className="items-center justify-center">
      <svg
        key={targetKey}
        viewBox="0 0 460 180"
        className="h-40 w-full lg:h-52"
        role="img"
        aria-label={t("Diagramă simetrică bară și discuri", "Symmetrical barbell plate diagram")}
      >
        {/* Shaft (6px text-3) */}
        <rect x="14" y={barY - 3} width="432" height="6" rx="2" fill="var(--text-3)" />
        {/* Sleeves (10px text-2) */}
        <rect x="14" y={barY - 5} width="122" height="10" rx="2" fill="var(--text-2)" />
        <rect x="324" y={barY - 5} width="122" height="10" rx="2" fill="var(--text-2)" />
        {/* Inner collars (4px blocks) */}
        <rect x="136" y={barY - 14} width="4" height="28" rx="1" fill="var(--text-2)" />
        <rect x="320" y={barY - 14} width="4" height="28" rx="1" fill="var(--text-2)" />

        {/* Symmetrical calibrated plates */}
        {nodes.map((node) => {
          const showLabel = node.w >= PLATE_MIN_LABEL_WIDTH_PX;
          return (
            <g
              key={node.key}
              className="animate-plate-in"
              style={{ animationDelay: `${node.delayMs}ms` }}
            >
              {/* Left plate */}
              <rect
                x={node.leftX}
                y={node.y}
                width={node.w}
                height={node.h}
                rx="2"
                fill={node.fill}
                stroke={node.bordered ? "var(--line-strong)" : undefined}
                strokeWidth={node.bordered ? 1 : 0}
              />
              {/* 1px top specular line */}
              <rect x={node.leftX + 1} y={node.y} width={Math.max(0, node.w - 2)} height="1" fill="var(--specular)" />
              {showLabel && (
                <text
                  x={node.leftX + node.w / 2}
                  y={barY}
                  textAnchor="middle"
                  dominantBaseline="central"
                  transform={`rotate(-90 ${node.leftX + node.w / 2} ${barY})`}
                  fontSize="9.5"
                  fontWeight="600"
                  fill={node.ink}
                  fontFamily="var(--font-mono)"
                >
                  {node.weight}
                </text>
              )}

              {/* Right plate */}
              <rect
                x={node.rightX}
                y={node.y}
                width={node.w}
                height={node.h}
                rx="2"
                fill={node.fill}
                stroke={node.bordered ? "var(--line-strong)" : undefined}
                strokeWidth={node.bordered ? 1 : 0}
              />
              <rect x={node.rightX + 1} y={node.y} width={Math.max(0, node.w - 2)} height="1" fill="var(--specular)" />
              {showLabel && (
                <text
                  x={node.rightX + node.w / 2}
                  y={barY}
                  textAnchor="middle"
                  dominantBaseline="central"
                  transform={`rotate(-90 ${node.rightX + node.w / 2} ${barY})`}
                  fontSize="9.5"
                  fontWeight="600"
                  fill={node.ink}
                  fontFamily="var(--font-mono)"
                >
                  {node.weight}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      {platesPerSide.length > 8 && (
        <span className="type-micro-s text-text-3">+{platesPerSide.length - 8}</span>
      )}
    </Card>
  );
}

export function PlateCalculatorButton({
  exercise,
  currentWeight,
  onApply,
  compactIcon = false,
}: {
  exercise?: string | null;
  currentWeight: string;
  onApply: (weightInDisplayUnit: string) => void;
  compactIcon?: boolean;
}) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);

  return (
    <>
      {compactIcon ? (
        <IconButton
          size="sm"
          variant="ghost"
          icon={Disc3}
          label={t("Discuri", "Plates")}
          onClick={(event) => {
            event.stopPropagation();
            setOpen(true);
          }}
        />
      ) : (
        <Button variant="secondary" size="md" icon={Disc3} onClick={() => setOpen(true)}>
          {t("Discuri", "Plates")}
        </Button>
      )}
      {open && (
        <PlateCalculatorModal
          exercise={exercise}
          initialWeight={currentWeight}
          onApply={(val) => {
            onApply(val);
            setOpen(false);
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

export function PlateCalculatorModal({
  exercise,
  initialWeight,
  onApply,
  onClose,
}: {
  exercise?: string | null;
  initialWeight: string;
  onApply: (weightInDisplayUnit: string) => void;
  onClose: () => void;
}) {
  const { t, language } = useLanguage();
  const { unit } = useUnits();

  const [prefs, setPrefs] = useState<PlateCalculatorPrefs>(() => readPlatePrefs());
  const autoPreset = useMemo(() => suggestBarPreset(exercise), [exercise]);
  const [preset, setPreset] = useState<BarPresetId>(autoPreset);
  const [customBar, setCustomBar] = useState<number>(() => (unit === "lb" ? 45 : 20));
  const [targetNum, setTargetNum] = useState<number>(() => {
    const parsed = Number(initialWeight.replace(",", "."));
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
    return unit === "lb" ? 135 : 60;
  });

  function updatePrefs(next: PlateCalculatorPrefs) {
    setPrefs(next);
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }

  const barWeight = barPresetWeight(preset, unit, prefs, customBar);
  const availablePlates = unit === "lb" ? prefs.platesLb : prefs.platesKg;
  const allPlates = unit === "lb" ? ALL_PLATES_LB : ALL_PLATES_KG;
  const step = availablePlates.length > 0 ? Math.min(...availablePlates) * 2 : unit === "lb" ? 5 : 2.5;

  const result = useMemo(
    () =>
      calculatePlates({
        targetWeight: targetNum,
        barWeight,
        availablePlates,
        unit,
      }),
    [targetNum, barWeight, availablePlates, unit],
  );

  function togglePlate(plate: number) {
    const current = unit === "lb" ? prefs.platesLb : prefs.platesKg;
    const exists = current.includes(plate);
    if (exists && current.length <= 1) return;
    const updated = exists
      ? current.filter((p) => p !== plate)
      : [...current, plate].sort((a, b) => b - a);
    updatePrefs(
      unit === "lb" ? { ...prefs, platesLb: updated } : { ...prefs, platesKg: updated },
    );
  }

  function updateSmithBar(next: number) {
    const clamped = Math.max(0, Math.min(unit === "lb" ? 110 : 50, next));
    updatePrefs(
      unit === "lb" ? { ...prefs, smithWeightLb: clamped } : { ...prefs, smithWeightKg: clamped },
    );
  }

  const presetOptions = useMemo(() => {
    const base = BAR_PRESETS.map((b) => {
      const weightVal = b.id === "smith" ? barPresetWeight("smith", unit, prefs) : unit === "lb" ? b.weightLb : b.weightKg;
      const shortName =
        b.id === "olympic_20"
          ? `${t("Olimpică", "Olympic")} ${weightVal}`
          : b.id === "womens_15"
            ? `${weightVal}`
            : b.id === "ez_bar"
              ? `EZ ${weightVal}`
              : b.id === "trap_bar"
                ? `Trap ${weightVal}`
                : b.id === "smith"
                  ? `Smith ${weightVal}`
                  : `${t("Fără bară", "Plate-loaded")} 0`;
      return { value: b.id as BarPresetId, label: shortName };
    });
    return [...base, { value: "custom" as BarPresetId, label: t("Custom", "Custom") }];
  }, [unit, prefs, t]);

  const isExact = result.status === "ok" || result.status === "bar_only";
  const diff = Math.round((result.loadedTotal - result.targetWeight) * 100) / 100;

  const perSideFormatted =
    result.expandedPerSide.length > 0
      ? result.expandedPerSide
          .map((p) => (language === "ro" ? String(p).replace(".", ",") : String(p)))
          .join(" + ")
      : t("Doar bara", "Bar only");

  const loadedDisplay =
    language === "ro" ? String(result.loadedTotal).replace(".", ",") : String(result.loadedTotal);
  const diffDisplay =
    language === "ro" ? String(Math.abs(diff)).replace(".", ",") : String(Math.abs(diff));

  return (
    <Sheet
      open
      onClose={onClose}
      title={t("Calculator de discuri", "Plate calculator")}
      size="full"
      desktopSize="lg"
      footer={
        <Button
          variant="primary"
          size="lg"
          block
          onClick={() => onApply(String(result.loadedTotal))}
        >
          {t(`Folosește ${loadedDisplay} ${unit}`, `Use ${loadedDisplay} ${unit}`)}
        </Button>
      }
    >
      <div className="flex flex-col gap-5">
        {/* 1. Target NumberWell lg */}
        <NumberWell
          label={t("GREUTATE ȚINTĂ", "TARGET WEIGHT")}
          unit={unit.toUpperCase()}
          value={targetNum}
          onChange={setTargetNum}
          step={step}
          min={0}
          max={1000}
          precision={2}
          size="lg"
          onSubmit={() => onApply(String(result.loadedTotal))}
        />

        {/* 2. Bar preset row */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <Eyebrow>{t("TIP BARĂ", "BAR PRESET")}</Eyebrow>
            {preset === autoPreset && <Badge tone="outline">AUTO</Badge>}
          </div>
          <Segmented
            size="sm"
            scroll
            label={t("Tip bară", "Bar preset")}
            value={preset}
            onChange={(val) => setPreset(val as BarPresetId)}
            options={presetOptions}
          />
          {preset === "smith" && (
            <NumberWell
              label={t("GREUTATE BARĂ SMITH", "SMITH BAR WEIGHT")}
              unit={unit.toUpperCase()}
              value={unit === "lb" ? prefs.smithWeightLb : prefs.smithWeightKg}
              onChange={updateSmithBar}
              step={unit === "lb" ? 5 : 1}
              min={0}
              max={unit === "lb" ? 110 : 50}
              precision={1}
              size="md"
            />
          )}
          {preset === "custom" && (
            <NumberWell
              label={t("GREUTATE BARĂ CUSTOM", "CUSTOM BAR WEIGHT")}
              unit={unit.toUpperCase()}
              value={customBar}
              onChange={setCustomBar}
              step={unit === "lb" ? 2.5 : 1}
              min={0}
              max={unit === "lb" ? 150 : 70}
              precision={1}
              size="md"
            />
          )}
        </div>

        {/* 3. Symmetrical calibrated barbell SVG */}
        <BarbellSvgDiagram
          platesPerSide={result.expandedPerSide}
          unit={unit}
          targetKey={`${result.loadedTotal}-${barWeight}-${unit}`}
        />

        {/* 4. Readouts: PER SIDE, TOTAL, and gold CLOSEST when unreachable */}
        <Card variant="well" pad="none">
          <div className="grid grid-cols-1 divide-y divide-line sm:grid-cols-2 sm:divide-x sm:divide-y-0">
            <div className="flex flex-col gap-1 p-4">
              <Readout
                label={t("PE FIECARE PARTE", "PER SIDE")}
                value={language === "ro" ? String(result.perSideTotal).replace(".", ",") : result.perSideTotal}
                unit={unit.toUpperCase()}
                size="m"
              />
              <span className="type-readout-s text-text-2">{perSideFormatted}</span>
            </div>
            <div className="flex flex-col gap-1 p-4">
              <Readout
                label={isExact ? "TOTAL" : t("CEL MAI APROPIAT", "CLOSEST")}
                value={loadedDisplay}
                unit={unit.toUpperCase()}
                tone={isExact ? undefined : "gold"}
                delta={
                  !isExact
                    ? `${diff > 0 ? "+" : "−"}${diffDisplay} ${unit.toUpperCase()}`
                    : `${t("BARĂ", "BAR")} ${barWeight} ${unit.toUpperCase()}`
                }
                deltaTone={isExact ? "neutral" : "risk"}
                size="m"
              />
            </div>
          </div>
        </Card>

        {/* 5. Inventory: wrap grid of 40px toggle chips */}
        <div className="flex flex-col gap-2">
          <Eyebrow>{t("INVENTAR DISCURI", "PLATE INVENTORY")}</Eyebrow>
          <div className="flex flex-wrap gap-2">
            {allPlates.map((plate) => {
              const enabled = availablePlates.includes(plate);
              const label = language === "ro" ? String(plate).replace(".", ",") : String(plate);
              return (
                <button
                  key={plate}
                  type="button"
                  aria-pressed={enabled}
                  onClick={() => togglePlate(plate)}
                  className={cx(
                    "type-readout-s inline-flex h-10 min-w-12 items-center justify-center rounded-md border px-3 transition-colors dur-fast",
                    enabled
                      ? "border-accent-text bg-control text-accent-text"
                      : "border-line bg-well text-text-3 hover:border-line-strong hover:text-text-2",
                  )}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </Sheet>
  );
}

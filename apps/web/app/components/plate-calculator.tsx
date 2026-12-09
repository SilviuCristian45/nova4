"use client";

import { useEffect, useMemo, useState } from "react";
import { Calculator, Check, ChevronDown, Minus, Plus, Settings2, X } from "lucide-react";
import {
  ALL_PLATES_KG,
  ALL_PLATES_LB,
  BAR_PRESETS,
  barPresetWeight,
  calculatePlates,
  DEFAULT_PLATE_PREFS,
  parsePlatePrefs,
  plateVisualSpec,
  suggestBarPreset,
  type BarPresetId,
  type PlateCalculatorPrefs,
  type PlateVisualSpec,
} from "@replog/shared";
import { useLanguage } from "./language-provider";
import { useUnits } from "./units-provider";
import { Badge, Button, Eyebrow, Field, IconButton, Input, cx } from "./ui";

const PREFS_KEY = "replog_plate_prefs_v1";

const PLATE_FILL: Record<PlateVisualSpec["tone"], string> = {
  red: "var(--color-red)",
  ice: "var(--color-ice)",
  gold: "var(--color-gold)",
  lime: "var(--color-lime)",
  lilac: "var(--color-lilac)",
  coral: "var(--color-coral)",
  muted: "var(--color-muted)",
};

function buildPlateNodes(platesPerSide: number[], unit: "kg" | "lb", barY: number, maxHeight: number) {
  let cursorX = 78;
  const nodes: { key: string; x: number; y: number; w: number; h: number; fill: string; weight: number }[] = [];
  for (let idx = 0; idx < platesPerSide.length && idx < 10; idx++) {
    const weight = platesPerSide[idx];
    const spec = plateVisualSpec(weight, unit);
    const h = Math.round(maxHeight * spec.heightRatio);
    const w = spec.widthPx + 4;
    const y = barY - h / 2;
    nodes.push({ key: `${weight}-${idx}`, x: cursorX, y, w, h, fill: PLATE_FILL[spec.tone], weight });
    cursorX += w + 3;
  }
  return nodes;
}

function BarbellVisual({
  platesPerSide,
  unit,
}: {
  platesPerSide: number[];
  unit: "kg" | "lb";
}) {
  const maxHeight = 96;
  const barY = 58;
  const nodes = buildPlateNodes(platesPerSide, unit, barY, maxHeight);

  return (
    <div className="flex flex-col items-center gap-2 rounded-lg border border-card-border bg-inner px-3 py-4">
      <svg
        viewBox="0 0 320 116"
        className="h-[116px] w-full max-w-[320px]"
        role="img"
        aria-label="Barbell plate diagram"
      >
        {/* Center shaft */}
        <rect x="12" y={barY - 5} width="296" height="10" rx="5" fill="var(--color-control)" />
        {/* Inner collar stop */}
        <rect x="66" y={barY - 14} width="8" height="28" rx="2" fill="var(--color-muted)" />
        {/* Plates stacked outwards from collar */}
        {nodes.map((n) => (
          <g key={n.key}>
            <rect
              x={n.x}
              y={n.y}
              width={n.w}
              height={n.h}
              rx="3"
              fill={n.fill}
              stroke="var(--color-background)"
              strokeWidth="1.2"
            />
            {n.w >= 13 && n.h >= 44 && (
              <text
                x={n.x + n.w / 2}
                y={barY + 3}
                textAnchor="middle"
                fontSize="8.5"
                fontWeight="700"
                fill="#09090b"
                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
              >
                {n.weight}
              </text>
            )}
          </g>
        ))}
        {/* End sleeve cap */}
        <rect x="296" y={barY - 7} width="12" height="14" rx="3" fill="var(--color-muted)" opacity="0.55" />
      </svg>
      {platesPerSide.length > 10 && (
        <span className="font-mono text-[11px] text-muted">
          +{platesPerSide.length - 10}
        </span>
      )}
    </div>
  );
}

export function PlateCalculatorButton({
  exercise,
  currentWeight,
  onApply,
}: {
  exercise?: string | null;
  currentWeight: string;
  onApply: (weightInDisplayUnit: string) => void;
}) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t("Calculator de discuri", "Plate calculator")}
        title={t("Calculator de discuri", "Plate calculator")}
        className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-card-border bg-inner px-2.5 py-1 text-[11.5px] font-semibold text-soft transition-colors hover:border-lime-border hover:text-lime-text active:scale-[0.98]"
      >
        <Calculator className="size-3.5" aria-hidden="true" />
        <span>{t("Discuri", "Plates")}</span>
      </button>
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

  const [prefs, setPrefs] = useState<PlateCalculatorPrefs>(() => {
    try {
      return parsePlatePrefs(localStorage.getItem(PREFS_KEY));
    } catch {
      return DEFAULT_PLATE_PREFS;
    }
  });
  const [preset, setPreset] = useState<BarPresetId>(() => suggestBarPreset(exercise));
  const [customBar, setCustomBar] = useState(() => (unit === "lb" ? "45" : "20"));
  const [target, setTarget] = useState(() => {
    const parsed = Number(initialWeight);
    if (Number.isFinite(parsed) && parsed > 0) return String(parsed);
    return unit === "lb" ? "135" : "60";
  });
  const [showConfig, setShowConfig] = useState(false);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  function updatePrefs(next: PlateCalculatorPrefs) {
    setPrefs(next);
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }

  const barWeight = barPresetWeight(preset, unit, prefs, Number(customBar) || 0);
  const availablePlates = unit === "lb" ? prefs.platesLb : prefs.platesKg;
  const allPlates = unit === "lb" ? ALL_PLATES_LB : ALL_PLATES_KG;
  const numericTarget = Number(target) || 0;
  const step = unit === "lb" ? 5 : 2.5;

  const result = useMemo(
    () =>
      calculatePlates({
        targetWeight: numericTarget,
        barWeight,
        availablePlates,
        unit,
      }),
    [numericTarget, barWeight, availablePlates, unit],
  );

  function nudgeTarget(delta: number) {
    const next = Math.max(0, Math.round((numericTarget + delta) * 100) / 100);
    setTarget(String(next));
  }

  function togglePlate(plate: number) {
    const current = unit === "lb" ? prefs.platesLb : prefs.platesKg;
    const exists = current.includes(plate);
    if (exists && current.length <= 1) return;
    const updated = exists
      ? current.filter((p) => p !== plate)
      : [...current, plate].sort((a, b) => b - a);
    updatePrefs(
      unit === "lb"
        ? { ...prefs, platesLb: updated }
        : { ...prefs, platesKg: updated },
    );
  }

  function updateSmithBar(value: string) {
    const n = Number(value);
    if (!Number.isFinite(n) || n < 0 || n > (unit === "lb" ? 110 : 50)) return;
    updatePrefs(
      unit === "lb"
        ? { ...prefs, smithWeightLb: n }
        : { ...prefs, smithWeightKg: n },
    );
  }

  const presetLabel = (id: Exclude<BarPresetId, "custom">) => {
    const found = BAR_PRESETS.find((b) => b.id === id);
    if (!found) return id;
    if (id === "smith") return `Smith (${barPresetWeight("smith", unit, prefs)} ${unit})`;
    if (unit === "lb") {
      return `${found.labelEn.split("(")[0].trim()} (${found.weightLb} lb)`;
    }
    return language === "ro" ? found.labelRo : found.labelEn;
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("Calculator de discuri", "Plate calculator")}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 sm:items-center sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[90dvh] w-full max-w-md flex-col gap-4 overflow-y-auto rounded-lg border border-card-border bg-card p-5 shadow-2xl">
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-col gap-0.5">
            <Eyebrow>{t("Calculator de discuri", "Plate calculator")}</Eyebrow>
            <h2 className="text-[18px] font-bold tracking-[-0.02em] text-foreground">
              {result.loadedTotal} {unit}
            </h2>
          </div>
          <div className="flex items-center gap-1">
            <IconButton
              plain
              icon={Settings2}
              label={t("Configurează discurile", "Configure plates")}
              onClick={() => setShowConfig((v) => !v)}
            />
            <IconButton plain icon={X} label={t("Închide", "Close")} onClick={onClose} />
          </div>
        </div>

        {/* Target weight input + quick +/- */}
        <div className="flex items-end gap-2">
          <IconButton
            icon={Minus}
            label={`-${step} ${unit}`}
            onClick={() => nudgeTarget(-step)}
          />
          <Field label={`${t("Greutate țintă", "Target weight")} (${unit})`} htmlFor="plate-target" className="flex-1">
            <Input
              id="plate-target"
              big
              center
              compact
              type="number"
              inputMode="decimal"
              step="0.5"
              min={0}
              max={1000}
              value={target}
              onChange={(e) => setTarget(e.target.value)}
            />
          </Field>
          <IconButton
            icon={Plus}
            label={`+${step} ${unit}`}
            onClick={() => nudgeTarget(step)}
          />
        </div>

        {/* Bar preset selector */}
        <div className="flex flex-col gap-1.5">
          <Eyebrow>{t("Tip bară", "Bar type")}</Eyebrow>
          <div className="flex flex-wrap gap-1.5">
            {BAR_PRESETS.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => setPreset(b.id)}
                className={cx(
                  "rounded-full border px-2.5 py-1 text-[12px] font-semibold transition-colors",
                  preset === b.id
                    ? "border-lime-border bg-lime-soft text-lime-text"
                    : "border-card-border bg-inner text-soft hover:border-card-border-strong",
                )}
              >
                {presetLabel(b.id)}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setPreset("custom")}
              className={cx(
                "rounded-full border px-2.5 py-1 text-[12px] font-semibold transition-colors",
                preset === "custom"
                  ? "border-lime-border bg-lime-soft text-lime-text"
                  : "border-card-border bg-inner text-soft hover:border-card-border-strong",
              )}
            >
              {t("Altă bară", "Custom")}
            </button>
          </div>
          {preset === "custom" && (
            <div className="mt-1 flex items-center gap-2">
              <span className="text-xs text-muted">{t("Greutate bară", "Bar weight")} ({unit}):</span>
              <div className="w-24">
                <Input
                  compact
                  type="number"
                  inputMode="decimal"
                  min={0}
                  max={100}
                  step="0.5"
                  value={customBar}
                  onChange={(e) => setCustomBar(e.target.value)}
                />
              </div>
            </div>
          )}
          {preset === "smith" && (
            <div className="mt-1 flex items-center gap-2">
              <span className="text-xs text-muted">{t("Greutate bară Smith", "Smith bar weight")} ({unit}):</span>
              <div className="w-24">
                <Input
                  compact
                  type="number"
                  inputMode="decimal"
                  min={0}
                  max={unit === "lb" ? 110 : 50}
                  step="0.5"
                  value={String(unit === "lb" ? prefs.smithWeightLb : prefs.smithWeightKg)}
                  onChange={(e) => updateSmithBar(e.target.value)}
                />
              </div>
            </div>
          )}
        </div>

        {/* Visual barbell */}
        <BarbellVisual platesPerSide={result.expandedPerSide} unit={unit} />

        {/* Textual plate breakdown */}
        <div className="flex flex-col gap-2 rounded-md border border-card-border bg-inner p-3">
          {result.status === "below_bar" ? (
            <p className="text-sm font-medium text-gold-text">
              {t(
                `Greutatea țintă (${result.targetWeight} ${unit}) este mai mică decât bara (${result.barWeight} ${unit}).`,
                `Target weight (${result.targetWeight} ${unit}) is lighter than the bar (${result.barWeight} ${unit}).`,
              )}
            </p>
          ) : result.platesPerSide.length === 0 ? (
            <p className="text-sm font-medium text-soft">
              {t("Doar bara goală — fără discuri.", "Empty bar only — no plates needed.")}
            </p>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-[0.06em] text-muted">
                  {t("Pe fiecare parte", "Each side")}
                </span>
                <span className="font-mono text-xs font-semibold text-foreground tabular-nums">
                  {result.perSideTotal} {unit} / {t("parte", "side")}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {result.platesPerSide.map((p) => (
                  <Badge key={p.weight} tone={plateVisualSpec(p.weight, unit).tone === "muted" ? undefined : (plateVisualSpec(p.weight, unit).tone as "lime" | "ice" | "gold" | "lilac" | "coral" | "red")}>
                    <span className="font-mono tabular-nums">
                      {p.count} × {p.weight} {unit}
                    </span>
                  </Badge>
                ))}
              </div>
              <p className="font-mono text-[11.5px] text-muted tabular-nums">
                {t("Bară", "Bar")} {result.barWeight} + 2 × {result.perSideTotal} = {result.loadedTotal} {unit}
              </p>
            </>
          )}

          {result.status === "remainder" && (
            <div className="mt-1 flex flex-col gap-1.5 border-t border-line pt-2">
              <p className="text-xs font-medium text-gold-text">
                {t(
                  `Nu se poate obține exact ${result.targetWeight} ${unit} cu discurile selectate (rest ${result.remainderPerSide} ${unit}/parte).`,
                  `Cannot load ${result.targetWeight} ${unit} exactly with selected plates (${result.remainderPerSide} ${unit}/side short).`,
                )}
              </p>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setTarget(String(result.nearestLower))}
                  className="rounded-full border border-card-border bg-card px-2.5 py-1 font-mono text-xs font-semibold text-foreground hover:border-lime-border"
                >
                  {t("Apropie jos", "Round down")}: {result.nearestLower} {unit}
                </button>
                {result.nearestUpper !== null && (
                  <button
                    type="button"
                    onClick={() => setTarget(String(result.nearestUpper))}
                    className="rounded-full border border-card-border bg-card px-2.5 py-1 font-mono text-xs font-semibold text-foreground hover:border-lime-border"
                  >
                    {t("Apropie sus", "Round up")}: {result.nearestUpper} {unit}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Optional gym plate inventory config */}
        {showConfig && (
          <div className="flex flex-col gap-2 rounded-md border border-card-border bg-inner p-3">
            <div className="flex items-center justify-between">
              <Eyebrow>{t("Discuri disponibile în sală", "Available gym plates")}</Eyebrow>
              <button
                type="button"
                onClick={() => setShowConfig(false)}
                className="text-xs font-semibold text-lime-text"
              >
                <ChevronDown className="size-4 rotate-180" />
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {allPlates.map((plate) => {
                const active = availablePlates.includes(plate);
                return (
                  <button
                    key={plate}
                    type="button"
                    onClick={() => togglePlate(plate)}
                    className={cx(
                      "rounded-full border px-2.5 py-1 font-mono text-xs font-semibold tabular-nums transition-colors",
                      active
                        ? "border-lime-border bg-lime-soft text-lime-text"
                        : "border-card-border bg-card text-muted line-through",
                    )}
                  >
                    {plate} {unit}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex gap-2">
          <Button variant="secondary" onClick={onClose} className="flex-1">
            {t("Închide", "Close")}
          </Button>
          <Button
            icon={Check}
            onClick={() => onApply(String(result.loadedTotal))}
            className="flex-1"
          >
            {t(`Folosește ${result.loadedTotal} ${unit}`, `Use ${result.loadedTotal} ${unit}`)}
          </Button>
        </div>
      </div>
    </div>
  );
}

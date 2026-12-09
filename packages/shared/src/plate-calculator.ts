// Pure barbell / plate-loaded plate calculator shared by web and mobile.
// Works natively in either kg or lb (whatever display unit the user picked).

import { getExercise } from "./exercise-catalog.ts";
import type { WeightUnit } from "./units.ts";

export const BAR_PRESET_IDS = [
  "olympic_20",
  "womens_15",
  "ez_bar",
  "trap_bar",
  "smith",
  "plate_loaded",
  "custom",
] as const;

export type BarPresetId = (typeof BAR_PRESET_IDS)[number];

export type BarPreset = {
  id: Exclude<BarPresetId, "custom">;
  weightKg: number;
  weightLb: number;
  labelRo: string;
  labelEn: string;
};

export const BAR_PRESETS: readonly BarPreset[] = [
  { id: "olympic_20", weightKg: 20, weightLb: 45, labelRo: "Bară olimpică (20 kg)", labelEn: "Olympic bar (20 kg)" },
  { id: "womens_15", weightKg: 15, weightLb: 35, labelRo: "Bară 15 kg", labelEn: "15 kg bar" },
  { id: "ez_bar", weightKg: 10, weightLb: 20, labelRo: "Bară EZ (10 kg)", labelEn: "EZ bar (10 kg)" },
  { id: "trap_bar", weightKg: 25, weightLb: 55, labelRo: "Trap bar (25 kg)", labelEn: "Trap bar (25 kg)" },
  { id: "smith", weightKg: 10, weightLb: 20, labelRo: "Smith Machine", labelEn: "Smith Machine" },
  { id: "plate_loaded", weightKg: 0, weightLb: 0, labelRo: "Aparat cu discuri (0 kg)", labelEn: "Plate-loaded (0 kg)" },
];

export const ALL_PLATES_KG = [25, 20, 15, 10, 5, 2.5, 1.25, 0.5] as const;
export const DEFAULT_PLATES_KG = [25, 20, 15, 10, 5, 2.5, 1.25] as const;

export const ALL_PLATES_LB = [55, 45, 35, 25, 10, 5, 2.5, 1.25] as const;
export const DEFAULT_PLATES_LB = [45, 35, 25, 10, 5, 2.5] as const;

export type PlateCalculatorPrefs = {
  platesKg: number[];
  platesLb: number[];
  smithWeightKg: number;
  smithWeightLb: number;
};

export const DEFAULT_PLATE_PREFS: PlateCalculatorPrefs = {
  platesKg: [...DEFAULT_PLATES_KG],
  platesLb: [...DEFAULT_PLATES_LB],
  smithWeightKg: 10,
  smithWeightLb: 20,
};

export function barPresetWeight(
  preset: BarPresetId,
  unit: WeightUnit,
  prefs: PlateCalculatorPrefs = DEFAULT_PLATE_PREFS,
  customWeight = 20,
): number {
  if (preset === "custom") return Math.max(0, round2(customWeight));
  if (preset === "smith") return unit === "lb" ? prefs.smithWeightLb : prefs.smithWeightKg;
  const found = BAR_PRESETS.find((b) => b.id === preset);
  if (!found) return unit === "lb" ? 45 : 20;
  return unit === "lb" ? found.weightLb : found.weightKg;
}

export function suggestBarPreset(exerciseId?: string | null): BarPresetId {
  if (!exerciseId) return "olympic_20";
  const def = getExercise(exerciseId);
  if (!def) return "olympic_20";
  switch (def.equipment) {
    case "smith_machine":
      return "smith";
    case "ez_bar":
      return "ez_bar";
    case "trap_bar":
      return "trap_bar";
    case "plate_loaded":
      return "plate_loaded";
    default:
      return "olympic_20";
  }
}

export type PlateCount = { weight: number; count: number };

export type PlateCalculationStatus = "ok" | "bar_only" | "below_bar" | "remainder";

export type PlateCalculationResult = {
  status: PlateCalculationStatus;
  targetWeight: number;
  barWeight: number;
  loadedTotal: number;
  perSideTotal: number;
  platesPerSide: PlateCount[];
  expandedPerSide: number[];
  remainderPerSide: number;
  nearestLower: number;
  nearestUpper: number | null;
};

const EPS = 1e-6;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function calculatePlates(input: {
  targetWeight: number;
  barWeight: number;
  availablePlates?: readonly number[];
  unit?: WeightUnit;
}): PlateCalculationResult {
  const unit = input.unit ?? "kg";
  const targetWeight = Math.max(0, round2(Number.isFinite(input.targetWeight) ? input.targetWeight : 0));
  const barWeight = Math.max(0, round2(Number.isFinite(input.barWeight) ? input.barWeight : 0));

  const fallback = unit === "lb" ? DEFAULT_PLATES_LB : DEFAULT_PLATES_KG;
  const plates = [...new Set((input.availablePlates ?? fallback).filter((p) => Number.isFinite(p) && p > 0))]
    .sort((a, b) => b - a);

  const smallestPlate = plates.length > 0 ? plates[plates.length - 1] : null;
  const minStepTotal = smallestPlate ? round2(smallestPlate * 2) : null;

  if (targetWeight < barWeight - EPS) {
    return {
      status: "below_bar",
      targetWeight,
      barWeight,
      loadedTotal: barWeight,
      perSideTotal: 0,
      platesPerSide: [],
      expandedPerSide: [],
      remainderPerSide: 0,
      nearestLower: barWeight,
      nearestUpper: barWeight,
    };
  }

  if (Math.abs(targetWeight - barWeight) <= EPS || plates.length === 0) {
    const remainderPerSide = plates.length === 0 ? round2((targetWeight - barWeight) / 2) : 0;
    return {
      status: remainderPerSide > EPS ? "remainder" : "bar_only",
      targetWeight,
      barWeight,
      loadedTotal: barWeight,
      perSideTotal: 0,
      platesPerSide: [],
      expandedPerSide: [],
      remainderPerSide,
      nearestLower: barWeight,
      nearestUpper: null,
    };
  }

  let remainingPerSide = (targetWeight - barWeight) / 2;
  const platesPerSide: PlateCount[] = [];
  const expandedPerSide: number[] = [];

  for (const plate of plates) {
    if (remainingPerSide + EPS < plate) continue;
    const count = Math.floor((remainingPerSide + EPS) / plate);
    if (count <= 0) continue;
    platesPerSide.push({ weight: plate, count });
    for (let i = 0; i < count; i++) expandedPerSide.push(plate);
    remainingPerSide = Math.max(0, remainingPerSide - count * plate);
  }

  const perSideTotal = round2(expandedPerSide.reduce((sum, w) => sum + w, 0));
  const loadedTotal = round2(barWeight + perSideTotal * 2);
  const remainderPerSide = round2(Math.max(0, (targetWeight - loadedTotal) / 2));
  const hasRemainder = remainderPerSide > 0.001;

  return {
    status: hasRemainder ? "remainder" : "ok",
    targetWeight,
    barWeight,
    loadedTotal,
    perSideTotal,
    platesPerSide,
    expandedPerSide,
    remainderPerSide,
    nearestLower: loadedTotal,
    nearestUpper: hasRemainder && minStepTotal !== null ? round2(loadedTotal + minStepTotal) : null,
  };
}

export function parsePlatePrefs(raw: string | null | undefined): PlateCalculatorPrefs {
  if (!raw) return { ...DEFAULT_PLATE_PREFS, platesKg: [...DEFAULT_PLATES_KG], platesLb: [...DEFAULT_PLATES_LB] };
  try {
    const parsed = JSON.parse(raw) as Partial<PlateCalculatorPrefs>;
    const filterList = (list: unknown, allowed: readonly number[], fallback: readonly number[]) => {
      if (!Array.isArray(list)) return [...fallback];
      const valid = list.filter((n): n is number => typeof n === "number" && allowed.includes(n));
      return valid.length > 0 ? [...new Set(valid)].sort((a, b) => b - a) : [...fallback];
    };
    const smithWeightKg =
      typeof parsed.smithWeightKg === "number" && Number.isFinite(parsed.smithWeightKg) && parsed.smithWeightKg >= 0 && parsed.smithWeightKg <= 50
        ? round2(parsed.smithWeightKg)
        : DEFAULT_PLATE_PREFS.smithWeightKg;
    const smithWeightLb =
      typeof parsed.smithWeightLb === "number" && Number.isFinite(parsed.smithWeightLb) && parsed.smithWeightLb >= 0 && parsed.smithWeightLb <= 110
        ? round2(parsed.smithWeightLb)
        : DEFAULT_PLATE_PREFS.smithWeightLb;
    return {
      platesKg: filterList(parsed.platesKg, ALL_PLATES_KG, DEFAULT_PLATES_KG),
      platesLb: filterList(parsed.platesLb, ALL_PLATES_LB, DEFAULT_PLATES_LB),
      smithWeightKg,
      smithWeightLb,
    };
  } catch {
    return { ...DEFAULT_PLATE_PREFS, platesKg: [...DEFAULT_PLATES_KG], platesLb: [...DEFAULT_PLATES_LB] };
  }
}

export type PlateVisualSpec = {
  heightRatio: number; // 0.35..1.0 relative to tallest plate
  widthPx: number;
  tone: "red" | "ice" | "gold" | "lime" | "lilac" | "coral" | "muted";
};

export function plateVisualSpec(weight: number, unit: WeightUnit): PlateVisualSpec {
  const kgEq = unit === "lb" ? weight * 0.453592 : weight;
  if (kgEq >= 24) return { heightRatio: 1.0, widthPx: 14, tone: "red" };
  if (kgEq >= 19) return { heightRatio: 0.96, widthPx: 13, tone: "ice" };
  if (kgEq >= 14) return { heightRatio: 0.86, widthPx: 12, tone: "gold" };
  if (kgEq >= 9) return { heightRatio: 0.76, widthPx: 11, tone: "lime" };
  if (kgEq >= 4.5) return { heightRatio: 0.64, widthPx: 10, tone: "lilac" };
  if (kgEq >= 2) return { heightRatio: 0.52, widthPx: 8, tone: "coral" };
  return { heightRatio: 0.42, widthPx: 7, tone: "muted" };
}

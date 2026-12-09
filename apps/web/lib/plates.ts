// Calibrated competition plate colours and proportional geometry (Section 4.3).
// Exempt from the no-hex grep gate because these colours encode real barbell equipment.

export interface PlateVisualSpec {
  weightKg: number;
  fill: string;
  ink: string;
  heightRatio: number;
  widthRatio: number;
  bordered?: boolean;
}

export const KG_PLATE_SPECS: Record<number, PlateVisualSpec> = {
  25: { weightKg: 25, fill: "#D8483A", ink: "#F2F2EE", heightRatio: 1.0, widthRatio: 1.0 },
  20: { weightKg: 20, fill: "#3A74C4", ink: "#F2F2EE", heightRatio: 1.0, widthRatio: 0.9 },
  15: { weightKg: 15, fill: "#E0B22A", ink: "#0B0C05", heightRatio: 0.89, widthRatio: 0.78 },
  10: { weightKg: 10, fill: "#3C955A", ink: "#F2F2EE", heightRatio: 0.72, widthRatio: 0.66 },
  5: { weightKg: 5, fill: "#E9E8E2", ink: "#0B0B0A", heightRatio: 0.51, widthRatio: 0.54, bordered: true },
  2.5: { weightKg: 2.5, fill: "#B33A2F", ink: "#F2F2EE", heightRatio: 0.42, widthRatio: 0.44 },
  1.25: { weightKg: 1.25, fill: "#A3A39D", ink: "#0B0B0A", heightRatio: 0.36, widthRatio: 0.36 },
  0.5: { weightKg: 0.5, fill: "#6F6F69", ink: "#F2F2EE", heightRatio: 0.3, widthRatio: 0.3 },
};

// LB plates map directly to their competition KG equivalents (Section 4.3).
const LB_TO_KG_EQUIVALENT: Record<number, number> = {
  55: 25,
  45: 20,
  35: 15,
  25: 10,
  10: 5,
  5: 2.5,
  2.5: 1.25,
  1.25: 0.5,
};

const FALLBACK_SPEC: PlateVisualSpec = {
  weightKg: 0.5,
  fill: "#6F6F69",
  ink: "#F2F2EE",
  heightRatio: 0.34,
  widthRatio: 0.34,
};

export function getPlateVisualSpec(weight: number, unit: "kg" | "lb" = "kg"): PlateVisualSpec {
  const key = unit === "lb" ? (LB_TO_KG_EQUIVALENT[weight] ?? weight) : weight;
  if (KG_PLATE_SPECS[key]) return KG_PLATE_SPECS[key];

  // Nearest calibrated plate for custom weights.
  const sorted = Object.values(KG_PLATE_SPECS).sort(
    (a, b) => Math.abs(a.weightKg - key) - Math.abs(b.weightKg - key),
  );
  return sorted[0] ?? FALLBACK_SPEC;
}

export const PLATE_MIN_LABEL_WIDTH_PX = 14;

// Pure 2D Body Heatmap computation: effective working sets per muscle group and recovery/fatigue status.

import { getExercise, type MuscleGroup } from "./exercise-catalog.ts";

export const ANATOMICAL_MUSCLES = [
  "chest",
  "back",
  "lower_back",
  "traps",
  "shoulders",
  "biceps",
  "triceps",
  "forearms",
  "quads",
  "hamstrings",
  "glutes",
  "adductors",
  "abductors",
  "calves",
  "abs",
] as const;

export type AnatomicalMuscle = (typeof ANATOMICAL_MUSCLES)[number];

export type MuscleMeta = {
  id: AnatomicalMuscle;
  ro: string;
  en: string;
  recoveryDays: number;
  side: "front" | "back" | "both";
};

export const MUSCLE_META: Record<AnatomicalMuscle, MuscleMeta> = {
  chest: { id: "chest", ro: "Piept", en: "Chest", recoveryDays: 3, side: "front" },
  shoulders: { id: "shoulders", ro: "Umeri", en: "Shoulders", recoveryDays: 2, side: "both" },
  traps: { id: "traps", ro: "Trapez", en: "Traps", recoveryDays: 2, side: "back" },
  back: { id: "back", ro: "Spate (Latissimus)", en: "Upper Back & Lats", recoveryDays: 3, side: "back" },
  lower_back: { id: "lower_back", ro: "Lombar", en: "Lower Back", recoveryDays: 3, side: "back" },
  biceps: { id: "biceps", ro: "Biceps", en: "Biceps", recoveryDays: 2, side: "front" },
  triceps: { id: "triceps", ro: "Triceps", en: "Triceps", recoveryDays: 2, side: "back" },
  forearms: { id: "forearms", ro: "Antebrațe", en: "Forearms", recoveryDays: 2, side: "both" },
  abs: { id: "abs", ro: "Abdomen", en: "Abs & Core", recoveryDays: 2, side: "front" },
  quads: { id: "quads", ro: "Cvadriceps", en: "Quads", recoveryDays: 3, side: "front" },
  adductors: { id: "adductors", ro: "Aductori", en: "Adductors", recoveryDays: 3, side: "front" },
  abductors: { id: "abductors", ro: "Abductori", en: "Abductors", recoveryDays: 2, side: "back" },
  glutes: { id: "glutes", ro: "Fesieri", en: "Glutes", recoveryDays: 3, side: "back" },
  hamstrings: { id: "hamstrings", ro: "Biceps femural", en: "Hamstrings", recoveryDays: 3, side: "back" },
  calves: { id: "calves", ro: "Gambe", en: "Calves", recoveryDays: 2, side: "both" },
};

export type HeatmapSetInput = {
  performedOn: string;
  exercise: string;
  setType?: string | null;
  reps?: number;
  weight?: number;
};

export type RecoveryStatus = "untrained" | "fatigued" | "recovering" | "recovered";

export type MuscleHeatmapEntry = {
  muscle: AnatomicalMuscle;
  effectiveSets: number;
  rawSets: number;
  lastWorkedOn: string | null;
  daysSinceWorked: number | null;
  recoveryPct: number | null;
  status: RecoveryStatus;
  volumeLevel: 0 | 1 | 2 | 3 | 4;
  exercises: { exercise: string; sets: number }[];
};

export type MuscleHeatmapResult = {
  windowDays: number;
  today: string;
  totalWorkingSets: number;
  muscles: Record<AnatomicalMuscle, MuscleHeatmapEntry>;
  ranked: MuscleHeatmapEntry[];
};

const FULL_BODY_SPREAD: readonly AnatomicalMuscle[] = ["quads", "glutes", "back", "shoulders", "abs"];

function isNonWorkingSet(setType: string | null | undefined): boolean {
  const v = (setType ?? "").toLowerCase();
  return v.includes("warm") || v.includes("încălzire") || v.includes("feeder") || v.includes("pregătire");
}

function daysBetweenIso(from: string, to: string): number {
  const a = Date.parse(`${from.slice(0, 10)}T00:00:00Z`);
  const b = Date.parse(`${to.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 999;
  return Math.round((b - a) / 86_400_000);
}

// Name-based fallback for custom/legacy exercise strings not in EXERCISE_CATALOG.
export function inferMusclesFromName(name: string): { primary: MuscleGroup; secondary: MuscleGroup[] } | null {
  const def = getExercise(name);
  if (def) return { primary: def.primary, secondary: def.secondary };

  const s = name.toLowerCase();
  if (/bench|chest|pec|fly|push-up|pushup|dip/.test(s)) return { primary: "chest", secondary: ["triceps", "shoulders"] };
  if (/deadlift|rdl|good morning/.test(s)) return { primary: "hamstrings", secondary: ["glutes", "lower_back"] };
  if (/squat|leg press|lunge|leg ext|hack/.test(s)) return { primary: "quads", secondary: ["glutes"] };
  if (/leg curl|nordic|ham/.test(s)) return { primary: "hamstrings", secondary: [] };
  if (/hip thrust|glute|bridge|kickback/.test(s)) return { primary: "glutes", secondary: ["hamstrings"] };
  if (/calf|calves/.test(s)) return { primary: "calves", secondary: [] };
  if (/adduct/.test(s)) return { primary: "adductors", secondary: [] };
  if (/abduct/.test(s)) return { primary: "abductors", secondary: ["glutes"] };
  if (/pull-up|chin-up|pulldown|lat |row/.test(s)) return { primary: "back", secondary: ["biceps"] };
  if (/shrug/.test(s)) return { primary: "traps", secondary: ["forearms"] };
  if (/back ext|hyperext|superman/.test(s)) return { primary: "lower_back", secondary: ["glutes"] };
  if (/shoulder|overhead|military|arnold|lateral raise|front raise|face pull|rear delt|upright/.test(s)) {
    return { primary: "shoulders", secondary: ["triceps"] };
  }
  if (/tricep|skull|pushdown|jm press/.test(s)) return { primary: "triceps", secondary: [] };
  if (/wrist|forearm|grip|farmer/.test(s)) return { primary: "forearms", secondary: [] };
  if (/bicep|curl/.test(s)) return { primary: "biceps", secondary: ["forearms"] };
  if (/crunch|plank|sit-up|leg raise|ab |core|twist|woodchop|rollout|pallof/.test(s)) {
    return { primary: "abs", secondary: [] };
  }
  if (/clean|snatch|thruster|burpee|sled/.test(s)) return { primary: "full_body", secondary: [] };
  return null;
}

function volumeLevelFor(effectiveSets: number, windowDays: number): 0 | 1 | 2 | 3 | 4 {
  if (effectiveSets <= 0) return 0;
  // Normalize to a 7-day weekly equivalent so 14d/30d windows stay visually calibrated.
  const weeklyEq = effectiveSets * (7 / Math.max(7, windowDays));
  if (weeklyEq < 5) return 1;
  if (weeklyEq < 10) return 2;
  if (weeklyEq <= 16) return 3;
  return 4;
}

export function computeMuscleHeatmap(
  sets: readonly HeatmapSetInput[],
  options: { today: string; windowDays?: number },
): MuscleHeatmapResult {
  const windowDays = Math.max(1, options.windowDays ?? 7);
  const today = options.today.slice(0, 10);

  const acc = new Map<
    AnatomicalMuscle,
    {
      effective: number;
      raw: number;
      lastWorkedOn: string | null;
      lastSessionSets: number;
      byExercise: Map<string, number>;
    }
  >();

  for (const m of ANATOMICAL_MUSCLES) {
    acc.set(m, { effective: 0, raw: 0, lastWorkedOn: null, lastSessionSets: 0, byExercise: new Map() });
  }

  let totalWorkingSets = 0;

  for (const set of sets) {
    if (isNonWorkingSet(set.setType)) continue;
    const ageDays = daysBetweenIso(set.performedOn, today);
    if (ageDays < 0 || ageDays >= windowDays) continue;

    totalWorkingSets++;
    const mapped = inferMusclesFromName(set.exercise);
    if (!mapped) continue;

    const dateStr = set.performedOn.slice(0, 10);
    const credit = (muscle: AnatomicalMuscle, weight: number) => {
      const entry = acc.get(muscle)!;
      entry.effective += weight;
      entry.raw += 1;
      entry.byExercise.set(set.exercise, (entry.byExercise.get(set.exercise) ?? 0) + 1);
      if (!entry.lastWorkedOn || dateStr > entry.lastWorkedOn) {
        entry.lastWorkedOn = dateStr;
        entry.lastSessionSets = weight;
      } else if (dateStr === entry.lastWorkedOn) {
        entry.lastSessionSets += weight;
      }
    };

    if (mapped.primary === "full_body") {
      for (const m of FULL_BODY_SPREAD) credit(m, 0.5);
    } else {
      credit(mapped.primary, 1.0);
    }
    for (const sec of mapped.secondary) {
      if (sec === "full_body") continue;
      credit(sec, 0.5);
    }
  }

  const muscles = {} as Record<AnatomicalMuscle, MuscleHeatmapEntry>;
  const ranked: MuscleHeatmapEntry[] = [];

  for (const m of ANATOMICAL_MUSCLES) {
    const entry = acc.get(m)!;
    const effectiveSets = Math.round(entry.effective * 10) / 10;
    const daysSinceWorked = entry.lastWorkedOn ? Math.max(0, daysBetweenIso(entry.lastWorkedOn, today)) : null;

    let recoveryPct: number | null = null;
    let status: RecoveryStatus = "untrained";

    if (daysSinceWorked !== null && effectiveSets > 0) {
      const baseDays = MUSCLE_META[m].recoveryDays;
      // High-volume last session (>8 effective sets) extends recovery slightly.
      const neededDays = entry.lastSessionSets >= 8 ? baseDays + 0.5 : baseDays;
      const pct = Math.min(100, Math.round((daysSinceWorked / neededDays) * 100));
      recoveryPct = pct;
      if (daysSinceWorked <= 0 || pct < 35) status = "fatigued";
      else if (pct < 90) status = "recovering";
      else status = "recovered";
    }

    const exercises = [...entry.byExercise.entries()]
      .map(([exercise, count]) => ({ exercise, sets: count }))
      .sort((a, b) => b.sets - a.sets);

    const item: MuscleHeatmapEntry = {
      muscle: m,
      effectiveSets,
      rawSets: entry.raw,
      lastWorkedOn: entry.lastWorkedOn,
      daysSinceWorked,
      recoveryPct,
      status,
      volumeLevel: volumeLevelFor(effectiveSets, windowDays),
      exercises,
    };
    muscles[m] = item;
    ranked.push(item);
  }

  ranked.sort((a, b) => b.effectiveSets - a.effectiveSets || a.muscle.localeCompare(b.muscle));

  return {
    windowDays,
    today,
    totalWorkingSets,
    muscles,
    ranked,
  };
}

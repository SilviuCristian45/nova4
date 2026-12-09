// Pure builders for RepLog shareable PNG cards (PR Card + Period Wrapped) and photo weight matching.

import { computeMuscleHeatmap, MUSCLE_META, type AnatomicalMuscle } from "./muscle-heatmap.ts";
import { estimateOneRepMax, isWarmup } from "./personal-record.ts";

export type ShareAspect = "post" | "story";

export type PrShareCardInput = {
  exercise: string;
  weightKg: number;
  reps: number;
  oneRmKg: number;
  rir: number | null;
  performedOn: string;
  previousBestKg?: number | null;
};

export type WrappedWorkoutInput = {
  performedOn: string;
  sets: {
    exercise: string;
    weight: number;
    reps: number;
    setType?: string | null;
  }[];
  cardio?: { durationMin: number }[];
};

export type WrappedSummary = {
  periodLabelRo: string;
  periodLabelEn: string;
  totalWorkouts: number;
  totalWorkingSets: number;
  totalVolumeKg: number;
  totalCardioMin: number;
  bestWeeklyStreak: number;
  topExercises: { exercise: string; sets: number; volumeKg: number }[];
  bestLift: { exercise: string; weightKg: number; reps: number; oneRmKg: number } | null;
  topMuscles: { muscle: AnatomicalMuscle; effectiveSets: number; ro: string; en: string }[];
  comparisonRo: string;
  comparisonEn: string;
};

function mondayTimestamp(isoDate: string): number {
  const d = new Date(`${isoDate.slice(0, 10)}T00:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - dow);
  return d.getTime();
}

export function bestWeeklyStreakFromDates(dates: readonly string[]): number {
  const weeks = [...new Set(dates.map(mondayTimestamp))].sort((a, b) => a - b);
  if (weeks.length === 0) return 0;
  let best = 1;
  let current = 1;
  const ONE_WEEK_MS = 7 * 86_400_000;
  for (let i = 1; i < weeks.length; i++) {
    if (Math.abs(weeks[i] - weeks[i - 1] - ONE_WEEK_MS) < 12 * 3600 * 1000) {
      current++;
      if (current > best) best = current;
    } else {
      current = 1;
    }
  }
  return best;
}

export function tonnageComparison(volumeKg: number): { ro: string; en: string } {
  if (volumeKg <= 0) return { ro: "Încălzire de start", en: "Just getting started" };
  if (volumeKg >= 180_000) {
    const planes = Math.max(1, Math.round(volumeKg / 41_000));
    return {
      ro: `≈ ${planes} ${planes === 1 ? "avion Boeing 737" : "avioane Boeing 737"}`,
      en: `≈ ${planes} Boeing ${planes === 1 ? "737 jet" : "737 jets"}`,
    };
  }
  if (volumeKg >= 15_000) {
    const cars = Math.max(1, Math.round(volumeKg / 1_500));
    return {
      ro: `≈ ${cars} ${cars === 1 ? "mașină" : "mașini"} ridicate`,
      en: `≈ ${cars} ${cars === 1 ? "car" : "cars"} lifted`,
    };
  }
  const bears = Math.max(1, Math.round(volumeKg / 350));
  return {
    ro: `≈ ${bears} ${bears === 1 ? "urs grizzly" : "urși grizzly"}`,
    en: `≈ ${bears} grizzly ${bears === 1 ? "bear" : "bears"}`,
  };
}

export function buildWrappedSummary(
  workouts: readonly WrappedWorkoutInput[],
  options: { today: string; windowDays: number; periodLabelRo: string; periodLabelEn: string },
): WrappedSummary {
  let totalWorkingSets = 0;
  let totalVolumeKg = 0;
  let totalCardioMin = 0;
  const byExercise = new Map<string, { sets: number; volumeKg: number }>();
  let bestLift: WrappedSummary["bestLift"] = null;
  const heatmapInput: { performedOn: string; exercise: string; setType?: string | null }[] = [];

  for (const w of workouts) {
    for (const c of w.cardio ?? []) {
      if (Number.isFinite(c.durationMin) && c.durationMin > 0) totalCardioMin += c.durationMin;
    }
    for (const s of w.sets) {
      heatmapInput.push({ performedOn: w.performedOn, exercise: s.exercise, setType: s.setType });
      if (isWarmup(s.setType ?? "Working Set")) continue;
      totalWorkingSets++;
      const weightKg = Number(s.weight) || 0;
      const reps = Number(s.reps) || 0;
      const vol = weightKg > 0 ? weightKg * reps : 0;
      totalVolumeKg += vol;

      const cur = byExercise.get(s.exercise) ?? { sets: 0, volumeKg: 0 };
      cur.sets += 1;
      cur.volumeKg += vol;
      byExercise.set(s.exercise, cur);

      if (weightKg > 0 && reps > 0) {
        const oneRmKg = estimateOneRepMax(weightKg, reps);
        if (!bestLift || oneRmKg > bestLift.oneRmKg) {
          bestLift = { exercise: s.exercise, weightKg, reps, oneRmKg };
        }
      }
    }
  }

  const topExercises = [...byExercise.entries()]
    .map(([exercise, v]) => ({ exercise, sets: v.sets, volumeKg: Math.round(v.volumeKg) }))
    .sort((a, b) => b.sets - a.sets || b.volumeKg - a.volumeKg)
    .slice(0, 3);

  const heatmap = computeMuscleHeatmap(heatmapInput, {
    today: options.today,
    windowDays: Math.max(options.windowDays, 3650),
  });
  const topMuscles = heatmap.ranked
    .filter((m) => m.effectiveSets > 0)
    .slice(0, 3)
    .map((m) => ({
      muscle: m.muscle,
      effectiveSets: m.effectiveSets,
      ro: MUSCLE_META[m.muscle].ro,
      en: MUSCLE_META[m.muscle].en,
    }));

  const comp = tonnageComparison(Math.round(totalVolumeKg));

  return {
    periodLabelRo: options.periodLabelRo,
    periodLabelEn: options.periodLabelEn,
    totalWorkouts: workouts.length,
    totalWorkingSets,
    totalVolumeKg: Math.round(totalVolumeKg),
    totalCardioMin: Math.round(totalCardioMin),
    bestWeeklyStreak: bestWeeklyStreakFromDates(workouts.map((w) => w.performedOn)),
    topExercises,
    bestLift,
    topMuscles,
    comparisonRo: comp.ro,
    comparisonEn: comp.en,
  };
}

// Finds the closest body weigh-in within +/- maxDays of a progress photo's date.
export function closestBodyWeight(
  photoDate: string,
  weights: readonly { date: string; weight_kg: number }[],
  maxDays = 7,
): number | null {
  const target = Date.parse(`${photoDate.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(target)) return null;
  let bestDist = Infinity;
  let bestWeight: number | null = null;
  for (const w of weights) {
    const t = Date.parse(`${w.date.slice(0, 10)}T00:00:00Z`);
    if (!Number.isFinite(t)) continue;
    const dist = Math.abs(t - target) / 86_400_000;
    if (dist <= maxDays && dist < bestDist) {
      bestDist = dist;
      bestWeight = w.weight_kg;
    }
  }
  return bestWeight;
}

import assert from "node:assert/strict";
import test from "node:test";
import { bestWeeklyStreakFromDates, buildWrappedSummary, closestBodyWeight, tonnageComparison } from "./share-cards.ts";

test("builds wrapped summary with tonnage, streak, top exercises, and top muscles", () => {
  const wrapped = buildWrappedSummary(
    [
      {
        performedOn: "2026-11-16",
        sets: [
          { exercise: "Bench Press (Barbell)", weight: 100, reps: 8, setType: "Working Set" },
          { exercise: "Bench Press (Barbell)", weight: 100, reps: 8, setType: "Working Set" },
        ],
        cardio: [{ durationMin: 20 }],
      },
      {
        performedOn: "2026-11-23",
        sets: [
          { exercise: "Squat (Barbell - High Bar)", weight: 140, reps: 5, setType: "Working Set" },
        ],
      },
      {
        performedOn: "2026-11-30",
        sets: [
          { exercise: "Bench Press (Barbell)", weight: 105, reps: 6, setType: "Working Set" },
        ],
      },
    ],
    { today: "2026-12-08", windowDays: 30, periodLabelRo: "Ultimele 30 zile", periodLabelEn: "Last 30 days" },
  );

  assert.equal(wrapped.totalWorkouts, 3);
  assert.equal(wrapped.totalWorkingSets, 4);
  assert.equal(wrapped.totalVolumeKg, 100 * 8 * 2 + 140 * 5 + 105 * 6);
  assert.equal(wrapped.totalCardioMin, 20);
  assert.equal(wrapped.bestWeeklyStreak, 3);
  assert.equal(wrapped.topExercises[0].exercise, "Bench Press (Barbell)");
  assert.equal(wrapped.bestLift?.exercise, "Squat (Barbell - High Bar)");
  assert.ok(wrapped.topMuscles.some((m) => m.muscle === "chest"));
  assert.equal(bestWeeklyStreakFromDates([]), 0);
  assert.ok(tonnageComparison(30_000).en.includes("cars"));
});

test("closestBodyWeight matches nearest weigh-in within +/-7 days", () => {
  const weights = [
    { date: "2026-11-01", weight_kg: 84.0 },
    { date: "2026-11-12", weight_kg: 82.5 },
    { date: "2026-12-01", weight_kg: 80.2 },
  ];
  assert.equal(closestBodyWeight("2026-11-10", weights), 82.5);
  assert.equal(closestBodyWeight("2026-10-15", weights), null);
});

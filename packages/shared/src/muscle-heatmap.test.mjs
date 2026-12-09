import assert from "node:assert/strict";
import test from "node:test";
import { computeMuscleHeatmap } from "./muscle-heatmap.ts";

test("credits primary (+1) and secondary (+0.5) muscles and ignores warmups/feeders", () => {
  const result = computeMuscleHeatmap(
    [
      { performedOn: "2026-12-08", exercise: "Bench Press (Barbell)", setType: "Warmup" },
      { performedOn: "2026-12-08", exercise: "Bench Press (Barbell)", setType: "Feeder" },
      { performedOn: "2026-12-08", exercise: "Bench Press (Barbell)", setType: "Working Set" },
      { performedOn: "2026-12-08", exercise: "Bench Press (Barbell)", setType: "Working Set" },
      { performedOn: "2026-12-08", exercise: "Bench Press (Barbell)", setType: "Working Set" },
      { performedOn: "2026-12-05", exercise: "Squat (Barbell - High Bar)", setType: "Working Set" },
      { performedOn: "2026-12-01", exercise: "Squat (Barbell - High Bar)", setType: "Working Set" }, // outside 7d window
    ],
    { today: "2026-12-08", windowDays: 7 },
  );

  assert.equal(result.totalWorkingSets, 4);
  assert.equal(result.muscles.chest.effectiveSets, 3);
  assert.equal(result.muscles.triceps.effectiveSets, 1.5);
  assert.equal(result.muscles.shoulders.effectiveSets, 1.5);
  assert.equal(result.muscles.chest.status, "fatigued");
  assert.equal(result.muscles.chest.recoveryPct, 0);

  assert.equal(result.muscles.quads.effectiveSets, 1);
  assert.equal(result.muscles.quads.daysSinceWorked, 3);
  assert.equal(result.muscles.quads.status, "recovered");
  assert.equal(result.muscles.quads.recoveryPct, 100);

  assert.equal(result.muscles.calves.status, "untrained");
  assert.equal(result.muscles.calves.effectiveSets, 0);
});

test("falls back to exercise name heuristics for custom exercises", () => {
  const result = computeMuscleHeatmap(
    [
      { performedOn: "2026-12-07", exercise: "Custom Heavy Bicep Curl", setType: "Working Set" },
      { performedOn: "2026-12-07", exercise: "Custom Heavy Bicep Curl", setType: "Working Set" },
    ],
    { today: "2026-12-08", windowDays: 7 },
  );

  assert.equal(result.muscles.biceps.effectiveSets, 2);
  assert.equal(result.muscles.biceps.status, "recovering");
  assert.equal(result.muscles.biceps.recoveryPct, 50);
});

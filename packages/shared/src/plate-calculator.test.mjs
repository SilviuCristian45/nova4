import assert from "node:assert/strict";
import test from "node:test";
import {
  barPresetWeight,
  calculatePlates,
  DEFAULT_PLATE_PREFS,
  parsePlatePrefs,
  suggestBarPreset,
} from "./plate-calculator.ts";

test("calculates 107.5 kg on a 20 kg Olympic bar (20 + 20 + 2.5 + 1.25 per side)", () => {
  const res = calculatePlates({ targetWeight: 107.5, barWeight: 20, unit: "kg" });
  assert.equal(res.status, "ok");
  assert.equal(res.loadedTotal, 107.5);
  assert.equal(res.perSideTotal, 43.75);
  assert.deepEqual(res.platesPerSide, [
    { weight: 25, count: 1 },
    { weight: 15, count: 1 },
    { weight: 2.5, count: 1 },
    { weight: 1.25, count: 1 },
  ]);

  // Without 25 kg or 15 kg plates (20 kg max plate), matches 20 + 20 + 2.5 + 1.25
  const no25 = calculatePlates({
    targetWeight: 107.5,
    barWeight: 20,
    availablePlates: [20, 10, 5, 2.5, 1.25],
    unit: "kg",
  });
  assert.equal(no25.status, "ok");
  assert.deepEqual(no25.expandedPerSide, [20, 20, 2.5, 1.25]);
});

test("handles bar-only and below-bar targets cleanly", () => {
  const barOnly = calculatePlates({ targetWeight: 20, barWeight: 20, unit: "kg" });
  assert.equal(barOnly.status, "bar_only");
  assert.deepEqual(barOnly.platesPerSide, []);

  const below = calculatePlates({ targetWeight: 10, barWeight: 20, unit: "kg" });
  assert.equal(below.status, "below_bar");
  assert.equal(below.nearestLower, 20);
  assert.equal(below.nearestUpper, 20);
});

test("reports remainder and nearest achievable weights when exact match is impossible", () => {
  const res = calculatePlates({ targetWeight: 101, barWeight: 20, unit: "kg" });
  assert.equal(res.status, "remainder");
  assert.equal(res.loadedTotal, 100);
  assert.equal(res.nearestLower, 100);
  assert.equal(res.nearestUpper, 102.5);
  assert.equal(res.remainderPerSide, 0.5);
});

test("works in pounds with 45 lb bar", () => {
  const res = calculatePlates({ targetWeight: 225, barWeight: 45, unit: "lb" });
  assert.equal(res.status, "ok");
  assert.deepEqual(res.platesPerSide, [{ weight: 45, count: 2 }]);
  assert.equal(res.loadedTotal, 225);
});

test("auto-suggests bar preset from exercise catalog equipment", () => {
  assert.equal(suggestBarPreset("Bench Press (Barbell)"), "olympic_20");
  assert.equal(suggestBarPreset("Bench Press (Smith Machine)"), "smith");
  assert.equal(suggestBarPreset("Skull Crushers (EZ Bar / Barbell)"), "ez_bar");
  assert.equal(suggestBarPreset("Flat Chest Press (Hammer Strength / Plate Loaded)"), "plate_loaded");
  assert.equal(suggestBarPreset("Unknown Exercise"), "olympic_20");
});

test("parses and validates custom plate preferences", () => {
  const prefs = parsePlatePrefs(JSON.stringify({ platesKg: [20, 10, 5, 2.5], smithWeightKg: 15 }));
  assert.deepEqual(prefs.platesKg, [20, 10, 5, 2.5]);
  assert.equal(barPresetWeight("smith", "kg", prefs), 15);
  assert.deepEqual(parsePlatePrefs("broken-json"), DEFAULT_PLATE_PREFS);
});

import assert from "node:assert/strict";
import test from "node:test";
import {
  advanceSuperset,
  createActiveSuperset,
  isValidSupersetFields,
  nextSupersetGroup,
  parseActiveSuperset,
  supersetBadgeLabel,
  supersetRoundNumber,
  supersetTone,
} from "./superset.ts";

test("creates and advances a 2-exercise superset with rest only after the round", () => {
  const ss = createActiveSuperset("A", ["Bench Press (Barbell)", "Barbell Row"], true);
  assert.equal(ss.cursor, 0);

  const step1 = advanceSuperset(ss, "Bench Press (Barbell)");
  assert.equal(step1.loggedOrder, 1);
  assert.equal(step1.nextExercise, "Barbell Row");
  assert.equal(step1.completedRound, false);
  assert.equal(step1.shouldStartRest, false);

  const step2 = advanceSuperset(step1.next, "Barbell Row");
  assert.equal(step2.loggedOrder, 2);
  assert.equal(step2.nextExercise, "Bench Press (Barbell)");
  assert.equal(step2.completedRound, true);
  assert.equal(step2.shouldStartRest, true);
});

test("handles a 3-exercise giant set and rest-every-set mode", () => {
  const gs = createActiveSuperset("B", ["Squat", "Leg Curl", "Calf Raise"], false);
  const s1 = advanceSuperset(gs, "Squat");
  assert.equal(s1.loggedOrder, 1);
  assert.equal(s1.nextExercise, "Leg Curl");
  assert.equal(s1.shouldStartRest, true);

  const s2 = advanceSuperset(s1.next, "Leg Curl");
  assert.equal(s2.loggedOrder, 2);
  assert.equal(s2.nextExercise, "Calf Raise");
  assert.equal(s2.completedRound, false);

  const s3 = advanceSuperset(s2.next, "Calf Raise");
  assert.equal(s3.loggedOrder, 3);
  assert.equal(s3.nextExercise, "Squat");
  assert.equal(s3.completedRound, true);
});

test("assigns sequential group letters and badge labels", () => {
  assert.equal(nextSupersetGroup([]), "A");
  assert.equal(nextSupersetGroup([{ supersetGroup: "A" }]), "B");
  assert.equal(nextSupersetGroup([{ superset_group: "A" }, { superset_group: "B" }]), "C");
  assert.equal(supersetBadgeLabel("A", 2), "A2");
  assert.equal(supersetBadgeLabel(null, 1), null);
  assert.equal(supersetTone("A"), "lime");
  assert.equal(supersetTone("B"), "ice");
});

test("validates superset field pairs and round numbering", () => {
  assert.equal(isValidSupersetFields(null, null), true);
  assert.equal(isValidSupersetFields(undefined, undefined), true);
  assert.equal(isValidSupersetFields("A", 1), true);
  assert.equal(isValidSupersetFields("A", null), false);
  assert.equal(isValidSupersetFields(null, 1), false);
  assert.equal(isValidSupersetFields("A", 0), false);

  const sets = [
    { supersetGroup: "A", exercise: "Bench" },
    { supersetGroup: "A", exercise: "Row" },
  ];
  assert.equal(supersetRoundNumber(sets, "A", "Bench"), 2);
  assert.equal(supersetRoundNumber(sets, "A", "Row"), 2);
  assert.equal(supersetRoundNumber(sets, "B", "Bench"), 1);

  const restored = parseActiveSuperset({ group: "A", exercises: ["Bench", "Row"], cursor: 1, restOnlyAfterRound: true });
  assert.deepEqual(restored, { group: "A", exercises: ["Bench", "Row"], cursor: 1, restOnlyAfterRound: true });
  assert.equal(parseActiveSuperset({ group: "A", exercises: ["OnlyOne"] }), null);
});

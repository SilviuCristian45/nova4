import test from "node:test";
import assert from "node:assert/strict";
import {
  CHECKIN_NOTE_MAX,
  CHECKIN_WATER_MAX,
  checkinSeries,
  emptyCheckin,
  hasCheckinContent,
  parseCheckin,
  parseScore,
  parseWaterLiters,
} from "./checkin.ts";
import { applyMutation, validOfflinePayload } from "./offline/model.ts";

const today = "2026-11-10";

test("scores are integers from 1 to 10, blank means not answered", () => {
  assert.equal(parseScore("7"), 7);
  assert.equal(parseScore("10"), 10);
  assert.equal(parseScore(""), null);
  assert.equal(parseScore(null), null);
  for (const bad of ["0", "11", "5.5", "-1", "abc", "1e1"]) assert.equal(parseScore(bad), undefined, bad);
});

test("water intake parses liters in [0, 25] with up to 2 decimals", () => {
  assert.equal(parseWaterLiters("2.5"), 2.5);
  assert.equal(parseWaterLiters("2,75"), 2.75);
  assert.equal(parseWaterLiters("0"), 0);
  assert.equal(parseWaterLiters(CHECKIN_WATER_MAX), 25);
  assert.equal(parseWaterLiters(""), null);
  assert.equal(parseWaterLiters(null), null);
  for (const bad of ["-0.5", "25.01", "2.123", "abc", "99"]) assert.equal(parseWaterLiters(bad), undefined, bad);
});

test("a check-in needs at least one answer and rejects invalid values", () => {
  assert.deepEqual(parseCheckin({ energy: "6", satiety: "", sleep: "", note: "" }), {
    ...emptyCheckin(),
    energy: 6,
  });
  assert.deepEqual(
    parseCheckin({ waterLiters: "2.5", fatigue: "4", soreness: "6", stress: "3" }),
    {
      ...emptyCheckin(),
      waterLiters: 2.5,
      fatigue: 4,
      soreness: 6,
      stress: 3,
    },
  );
  assert.deepEqual(parseCheckin({ note: "  slept badly " }), { ...emptyCheckin(), note: "slept badly" });
  assert.equal(parseCheckin({ energy: "", satiety: "", sleep: "", waterLiters: "", note: "   " }), null);
  assert.equal(parseCheckin({ energy: "11" }), null);
  assert.equal(parseCheckin({ fatigue: "0" }), null);
  assert.equal(parseCheckin({ waterLiters: "26" }), null);
  assert.equal(parseCheckin({ energy: "5", note: "x".repeat(CHECKIN_NOTE_MAX + 1) }), null);
  assert.equal(parseCheckin({ energy: "5", note: "x".repeat(CHECKIN_NOTE_MAX) })?.energy, 5);
  assert.equal(hasCheckinContent(emptyCheckin()), false);
  assert.equal(hasCheckinContent({ ...emptyCheckin(), waterLiters: 2.5 }), true);
});

test("the offline payload follows the same limits", () => {
  const checkin = {
    kind: "checkin",
    date: today,
    energy: 7,
    satiety: null,
    sleep: 8,
    waterLiters: 2.5,
    fatigue: 4,
    soreness: 5,
    stress: 3,
    note: "",
  };
  assert.equal(validOfflinePayload(checkin, today), true);
  assert.equal(
    validOfflinePayload(
      { ...checkin, energy: null, sleep: null, waterLiters: null, fatigue: null, soreness: null, stress: null, note: "tired" },
      today,
    ),
    true,
  );
  assert.equal(
    validOfflinePayload(
      { ...checkin, energy: null, sleep: null, fatigue: null, soreness: null, stress: null, waterLiters: 3 },
      today,
    ),
    true,
  );
  for (const bad of [
    { ...checkin, energy: null, sleep: null, waterLiters: null, fatigue: null, soreness: null, stress: null },
    { ...checkin, energy: 0 },
    { ...checkin, sleep: 11 },
    { ...checkin, satiety: 5.5 },
    { ...checkin, fatigue: 11 },
    { ...checkin, waterLiters: 26 },
    { ...checkin, waterLiters: -1 },
    { ...checkin, energy: "7" },
    { ...checkin, note: "x".repeat(CHECKIN_NOTE_MAX + 1) },
    { ...checkin, note: undefined },
    { ...checkin, date: "2026-11-11" },
  ]) assert.equal(validOfflinePayload(bad, today), false, JSON.stringify(bad));
});

test("a queued check-in replaces the same day in the local snapshot", () => {
  const snapshot = {
    ownerId: "alice",
    downloadedAt: today,
    workouts: [],
    steps: [],
    weights: [],
    checkins: [{ ...emptyCheckin(), date: today, energy: 3 }],
  };
  const mutation = (payload) => ({ id: "1", ownerId: "alice", createdAt: today, payload });
  const merged = applyMutation(
    snapshot,
    mutation({ ...emptyCheckin(), kind: "checkin", date: today, energy: 8, satiety: 6, waterLiters: 3.25, fatigue: 4 }),
  );
  assert.deepEqual(merged.checkins, [
    { ...emptyCheckin(), date: today, energy: 8, satiety: 6, waterLiters: 3.25, fatigue: 4 },
  ]);
  const older = { ...snapshot, checkins: undefined };
  assert.equal(
    applyMutation(older, mutation({ ...emptyCheckin(), kind: "checkin", date: today, energy: 4 })).checkins.length,
    1,
  );
});

test("the chart series is sorted by date and keeps unanswered scores empty", () => {
  const series = checkinSeries([
    { date: "2026-11-09", energy: 5, satiety: null, sleep: 7, waterLiters: 2.5, fatigue: 6, note: "a" },
    { date: "2026-11-08", energy: null, satiety: 6, sleep: null, note: "" },
  ]);
  assert.deepEqual(series, [
    { date: "2026-11-08", energy: null, satiety: 6, sleep: null, waterLiters: null, fatigue: null, soreness: null, stress: null },
    { date: "2026-11-09", energy: 5, satiety: null, sleep: 7, waterLiters: 2.5, fatigue: 6, soreness: null, stress: null },
  ]);
});

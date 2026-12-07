// Daily check-in: 1-10 readiness scores (energy, satiety, sleep, fatigue, soreness, stress),
// water intake in liters (0-25 L), and a short note. Every field is optional, but a check-in cannot be empty.
// The limits are the same in Postgres constraints, SQLite constraints, sync, and lib/offline/model.ts.

export const CHECKIN_NOTE_MAX = 280;
export const CHECKIN_WATER_MAX = 25;

export type CheckinValues = {
  energy: number | null;
  satiety: number | null;
  sleep: number | null;
  waterLiters: number | null;
  fatigue: number | null;
  soreness: number | null;
  stress: number | null;
  note: string;
};

export function emptyCheckin(): CheckinValues {
  return {
    energy: null,
    satiety: null,
    sleep: null,
    waterLiters: null,
    fatigue: null,
    soreness: null,
    stress: null,
    note: "",
  };
}

export function hasCheckinContent(values: CheckinValues): boolean {
  return (
    values.energy !== null ||
    values.satiety !== null ||
    values.sleep !== null ||
    values.waterLiters !== null ||
    values.fatigue !== null ||
    values.soreness !== null ||
    values.stress !== null ||
    values.note.trim().length > 0
  );
}

// "" / null / undefined mean "not answered"; anything else must be an integer from 1 to 10. `undefined` = invalid.
export function parseScore(value: unknown): number | null | undefined {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  if (text === "") return null;
  if (!/^\d{1,2}$/.test(text)) return undefined;
  const score = Number(text);
  return score >= 1 && score <= 10 ? score : undefined;
}

// "" / null / undefined mean "not answered"; anything else must be a finite number in [0, 25] with up to 2 decimals.
export function parseWaterLiters(value: unknown): number | null | undefined {
  if (value === null || value === undefined) return null;
  const text = String(value).trim().replace(",", ".");
  if (text === "") return null;
  if (!/^\d{1,2}(\.\d{1,2})?$/.test(text)) return undefined;
  const liters = Number(text);
  if (!Number.isFinite(liters) || liters < 0 || liters > CHECKIN_WATER_MAX) return undefined;
  return Math.round(liters * 100) / 100;
}

export function parseCheckin(input: {
  energy?: unknown;
  satiety?: unknown;
  sleep?: unknown;
  waterLiters?: unknown;
  fatigue?: unknown;
  soreness?: unknown;
  stress?: unknown;
  note?: unknown;
}): CheckinValues | null {
  const energy = parseScore(input.energy);
  const satiety = parseScore(input.satiety);
  const sleep = parseScore(input.sleep);
  const waterLiters = parseWaterLiters(input.waterLiters);
  const fatigue = parseScore(input.fatigue);
  const soreness = parseScore(input.soreness);
  const stress = parseScore(input.stress);
  if (
    energy === undefined ||
    satiety === undefined ||
    sleep === undefined ||
    waterLiters === undefined ||
    fatigue === undefined ||
    soreness === undefined ||
    stress === undefined
  ) {
    return null;
  }
  const note = typeof input.note === "string" ? input.note.trim() : input.note == null ? "" : null;
  if (note === null || note.length > CHECKIN_NOTE_MAX) return null;
  const values: CheckinValues = { energy, satiety, sleep, waterLiters, fatigue, soreness, stress, note };
  return hasCheckinContent(values) ? values : null;
}

// Daily scores for the chart: one point per date, missing answers stay empty (never zero).
export function checkinSeries(
  rows: readonly ({ date: string } & Partial<CheckinValues>)[],
) {
  return [...rows]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((row) => ({
      date: row.date,
      energy: row.energy ?? null,
      satiety: row.satiety ?? null,
      sleep: row.sleep ?? null,
      waterLiters: row.waterLiters ?? null,
      fatigue: row.fatigue ?? null,
      soreness: row.soreness ?? null,
      stress: row.stress ?? null,
    }));
}

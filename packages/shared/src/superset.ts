// Pure helpers for Supersets (2 exercises) and Giant Sets (3-4 exercises).
// Stored directly on workout_sets via nullable (superset_group, superset_order) so existing
// analytics, PR detection, and exports remain 100% backward compatible.

export const SUPERSET_MIN_EXERCISES = 2;
export const SUPERSET_MAX_EXERCISES = 4;
export const SUPERSET_GROUP_MAX_LENGTH = 16;
export const SUPERSET_ORDER_MAX = 10;

const GROUP_LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H"] as const;

export type SupersetTone = "lime" | "ice" | "lilac" | "gold" | "coral";
const GROUP_TONES: readonly SupersetTone[] = ["lime", "ice", "lilac", "gold", "coral"];

export type ActiveSuperset = {
  group: string;
  exercises: string[];
  cursor: number;
  restOnlyAfterRound: boolean;
};

export function isValidSupersetFields(group: unknown, order: unknown): boolean {
  const hasGroup = group !== undefined && group !== null && group !== "";
  const hasOrder = order !== undefined && order !== null;
  if (!hasGroup && !hasOrder) return true;
  if (!hasGroup || !hasOrder) return false;
  if (typeof group !== "string") return false;
  const trimmed = group.trim();
  if (trimmed.length < 1 || trimmed.length > SUPERSET_GROUP_MAX_LENGTH) return false;
  if (typeof order !== "number" || !Number.isSafeInteger(order)) return false;
  return order >= 1 && order <= SUPERSET_ORDER_MAX;
}

export function normalizeSupersetFields(
  group: string | null | undefined,
  order: number | null | undefined,
): { supersetGroup: string | null; supersetOrder: number | null } {
  const trimmed = typeof group === "string" ? group.trim() : "";
  if (!trimmed || typeof order !== "number" || !Number.isSafeInteger(order) || order < 1 || order > SUPERSET_ORDER_MAX) {
    return { supersetGroup: null, supersetOrder: null };
  }
  return {
    supersetGroup: trimmed.slice(0, SUPERSET_GROUP_MAX_LENGTH),
    supersetOrder: order,
  };
}

export function nextSupersetGroup(
  existingSets: readonly { supersetGroup?: string | null; superset_group?: string | null }[],
): string {
  const used = new Set<string>();
  for (const s of existingSets) {
    const g = (s.supersetGroup ?? s.superset_group ?? "").trim();
    if (g) used.add(g);
  }
  for (const letter of GROUP_LETTERS) {
    if (!used.has(letter)) return letter;
  }
  for (let i = 1; i <= 99; i++) {
    const candidate = `S${i}`;
    if (!used.has(candidate)) return candidate;
  }
  return "S100";
}

export function supersetBadgeLabel(
  group: string | null | undefined,
  order: number | null | undefined,
): string | null {
  const trimmed = typeof group === "string" ? group.trim() : "";
  if (!trimmed || typeof order !== "number" || !Number.isFinite(order) || order < 1) return null;
  return `${trimmed}${Math.round(order)}`;
}

export function supersetTone(group: string | null | undefined): SupersetTone {
  const trimmed = typeof group === "string" ? group.trim().toUpperCase() : "";
  if (!trimmed) return "lime";
  const letterIndex = GROUP_LETTERS.indexOf(trimmed as (typeof GROUP_LETTERS)[number]);
  if (letterIndex >= 0) return GROUP_TONES[letterIndex % GROUP_TONES.length];
  let hash = 0;
  for (let i = 0; i < trimmed.length; i++) hash = (hash * 31 + trimmed.charCodeAt(i)) >>> 0;
  return GROUP_TONES[hash % GROUP_TONES.length];
}

export function createActiveSuperset(
  group: string,
  exercises: readonly string[],
  restOnlyAfterRound = true,
): ActiveSuperset {
  const unique = [...new Set(exercises.map((e) => e.trim()).filter(Boolean))].slice(0, SUPERSET_MAX_EXERCISES);
  if (unique.length < SUPERSET_MIN_EXERCISES) {
    throw new Error(`Superset requires at least ${SUPERSET_MIN_EXERCISES} distinct exercises`);
  }
  return {
    group: group.trim().slice(0, SUPERSET_GROUP_MAX_LENGTH) || "A",
    exercises: unique,
    cursor: 0,
    restOnlyAfterRound,
  };
}

export function advanceSuperset(
  active: ActiveSuperset,
  loggedExercise: string,
): {
  next: ActiveSuperset;
  nextExercise: string;
  loggedOrder: number;
  completedRound: boolean;
  shouldStartRest: boolean;
} {
  const idx = active.exercises.indexOf(loggedExercise);
  const currentIdx = idx >= 0 ? idx : active.cursor % active.exercises.length;
  const nextCursor = (currentIdx + 1) % active.exercises.length;
  const completedRound = currentIdx === active.exercises.length - 1;
  return {
    next: { ...active, cursor: nextCursor },
    nextExercise: active.exercises[nextCursor],
    loggedOrder: currentIdx + 1,
    completedRound,
    shouldStartRest: !active.restOnlyAfterRound || completedRound,
  };
}

export function supersetRoundNumber(
  sets: readonly { supersetGroup?: string | null; superset_group?: string | null; exercise: string }[],
  group: string,
  exercise: string,
): number {
  let count = 0;
  for (const s of sets) {
    const g = s.supersetGroup ?? s.superset_group ?? null;
    if (g === group && s.exercise === exercise) count++;
  }
  return count + 1;
}

export function parseActiveSuperset(value: unknown): ActiveSuperset | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  if (typeof raw.group !== "string" || !raw.group.trim()) return null;
  if (!Array.isArray(raw.exercises)) return null;
  const exercises = raw.exercises.filter((e): e is string => typeof e === "string" && e.trim().length > 0);
  if (exercises.length < SUPERSET_MIN_EXERCISES || exercises.length > SUPERSET_MAX_EXERCISES) return null;
  const cursor = typeof raw.cursor === "number" && Number.isSafeInteger(raw.cursor)
    ? ((raw.cursor % exercises.length) + exercises.length) % exercises.length
    : 0;
  return {
    group: raw.group.trim().slice(0, SUPERSET_GROUP_MAX_LENGTH),
    exercises,
    cursor,
    restOnlyAfterRound: raw.restOnlyAfterRound !== false,
  };
}

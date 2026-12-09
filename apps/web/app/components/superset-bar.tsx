"use client";

import { useState } from "react";
import { Layers, Plus, Timer, Trash2, X } from "lucide-react";
import {
  createActiveSuperset,
  EXERCISES,
  nextSupersetGroup,
  SUPERSET_MAX_EXERCISES,
  SUPERSET_MIN_EXERCISES,
  supersetBadgeLabel,
  supersetRoundNumber,
  supersetTone,
  type ActiveSuperset,
} from "@replog/shared";
import { useLanguage } from "./language-provider";
import { ExerciseCombobox } from "./exercise-combobox";
import { ExerciseName } from "./exercise-name";
import { Badge, Button, Eyebrow, IconButton, cx, type Tone } from "./ui";

export function SupersetBadge({
  group,
  order,
}: {
  group?: string | null;
  order?: number | null;
}) {
  const label = supersetBadgeLabel(group, order);
  if (!label) return null;
  const tone = supersetTone(group) as Tone;
  return (
    <Badge tone={tone} className="font-mono tracking-tight">
      {label}
    </Badge>
  );
}

export function SupersetBar({
  active,
  currentExercise,
  existingSets,
  onStart,
  onSelectExercise,
  onToggleRestMode,
  onEnd,
}: {
  active: ActiveSuperset | null;
  currentExercise: string;
  existingSets: readonly { supersetGroup?: string | null; exercise: string }[];
  onStart: (superset: ActiveSuperset) => void;
  onSelectExercise: (exercise: string, index: number) => void;
  onToggleRestMode: () => void;
  onEnd: () => void;
}) {
  const { t } = useLanguage();
  const [creating, setCreating] = useState(false);
  const [draftExercises, setDraftExercises] = useState<string[]>([]);
  const [restOnlyAfterRound, setRestOnlyAfterRound] = useState(true);

  function openBuilder() {
    const first = currentExercise || EXERCISES[0];
    const second = EXERCISES.find((e) => e !== first) ?? EXERCISES[1];
    setDraftExercises([first, second]);
    setRestOnlyAfterRound(true);
    setCreating(true);
  }

  function addSlot() {
    if (draftExercises.length >= SUPERSET_MAX_EXERCISES) return;
    const candidate = EXERCISES.find((e) => !draftExercises.includes(e));
    if (candidate) setDraftExercises((prev) => [...prev, candidate]);
  }

  function removeSlot(index: number) {
    if (draftExercises.length <= SUPERSET_MIN_EXERCISES) return;
    setDraftExercises((prev) => prev.filter((_, i) => i !== index));
  }

  function updateSlot(index: number, value: string) {
    setDraftExercises((prev) => prev.map((item, i) => (i === index ? value : item)));
  }

  function confirmSuperset() {
    const unique = [...new Set(draftExercises.filter(Boolean))];
    if (unique.length < SUPERSET_MIN_EXERCISES) return;
    const group = nextSupersetGroup(existingSets);
    const created = createActiveSuperset(group, unique, restOnlyAfterRound);
    onStart(created);
    setCreating(false);
  }

  const uniqueDraftCount = new Set(draftExercises.filter(Boolean)).size;

  if (active) {
    const isGiant = active.exercises.length >= 3;
    const round = supersetRoundNumber(
      existingSets,
      active.group,
      active.exercises[active.cursor] ?? currentExercise,
    );
    const tone = supersetTone(active.group);
    const borderClass =
      tone === "ice"
        ? "border-ice-border bg-ice-soft/40"
        : tone === "lilac"
          ? "border-lilac-border bg-lilac-soft/40"
          : tone === "gold"
            ? "border-gold-border bg-gold-soft/40"
            : tone === "coral"
              ? "border-coral-border bg-coral-soft/40"
              : "border-lime-border bg-lime-soft/50";

    return (
      <div className={cx("flex flex-col gap-2.5 rounded-md border p-3", borderClass)}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Layers className="size-4 text-lime-text" aria-hidden="true" />
            <span className="text-[13px] font-bold text-foreground">
              {isGiant ? t("Giant Set", "Giant Set") : t("Superset", "Superset")} {active.group}
            </span>
            <Badge tone="lime">
              {t("Runda", "Round")} {round}
            </Badge>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleRestMode}
              className="inline-flex min-h-7 items-center gap-1 rounded-full border border-card-border bg-card px-2.5 py-0.5 text-[11px] font-semibold text-soft hover:text-foreground"
              title={t("Comută când pornește cronometrul de pauză", "Toggle when the rest timer starts")}
            >
              <Timer className="size-3" aria-hidden="true" />
              {active.restOnlyAfterRound
                ? t("Pauză la final de rundă", "Rest after round")
                : t("Pauză după fiecare set", "Rest every set")}
            </button>
            <button
              type="button"
              onClick={onEnd}
              className="inline-flex min-h-7 items-center gap-1 rounded-full border border-card-border bg-card px-2.5 py-0.5 text-[11px] font-semibold text-muted hover:text-red-text"
            >
              <X className="size-3" aria-hidden="true" />
              {t("Încheie", "End")}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {active.exercises.map((ex, idx) => {
            const isSelected = currentExercise === ex && active.cursor === idx;
            const loggedInGroup = existingSets.filter(
              (s) => s.supersetGroup === active.group && s.exercise === ex,
            ).length;
            return (
              <button
                key={`${ex}-${idx}`}
                type="button"
                onClick={() => onSelectExercise(ex, idx)}
                className={cx(
                  "flex min-w-0 items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-left text-[12px] transition-colors",
                  isSelected
                    ? "border-lime-border bg-card font-semibold text-foreground ring-1 ring-lime"
                    : "border-card-border bg-card/70 text-soft hover:border-card-border-strong",
                )}
              >
                <span className={cx("font-mono text-[11px] font-bold", isSelected ? "text-lime-text" : "text-muted")}>
                  {active.group}{idx + 1}
                </span>
                <span className="max-w-[165px] truncate">
                  <ExerciseName id={ex} />
                </span>
                <span className="font-mono text-[10.5px] text-muted tabular-nums">
                  ({loggedInGroup})
                </span>
              </button>
            );
          })}
        </div>

        <p className="text-[11.5px] text-soft">
          {t(
            "După fiecare set salvat, logger-ul trece automat la următorul exercițiu din grup.",
            "After each logged set, the logger automatically advances to the next exercise in the group.",
          )}
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={openBuilder}
          className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-card-border bg-inner px-3 py-1 text-[12px] font-semibold text-soft transition-colors hover:border-lime-border hover:text-lime-text active:scale-[0.98]"
        >
          <Layers className="size-3.5" aria-hidden="true" />
          <span>{t("Creează Superset / Giant Set", "Create Superset / Giant Set")}</span>
        </button>
      </div>

      {creating && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t("Creează Superset / Giant Set", "Create Superset / Giant Set")}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 sm:items-center sm:p-5"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCreating(false);
          }}
        >
          <div className="flex max-h-[90dvh] w-full max-w-lg flex-col gap-4 overflow-y-auto rounded-lg border border-card-border bg-card p-5 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <div className="flex flex-col gap-0.5">
                <Eyebrow>{t("Grupare exerciții", "Group exercises")}</Eyebrow>
                <h2 className="text-[18px] font-bold tracking-[-0.02em] text-foreground">
                  {draftExercises.length >= 3
                    ? t(`Giant Set ${nextSupersetGroup(existingSets)}`, `Giant Set ${nextSupersetGroup(existingSets)}`)
                    : t(`Superset ${nextSupersetGroup(existingSets)}`, `Superset ${nextSupersetGroup(existingSets)}`)}
                </h2>
              </div>
              <IconButton plain icon={X} label={t("Închide", "Close")} onClick={() => setCreating(false)} />
            </div>

            <p className="text-[13px] text-soft">
              {t(
                "Alege 2–4 exerciții (inclusiv din grupe diferite, ex. Împins la piept + Ramat). După fiecare set vei trece automat la următorul.",
                "Pick 2–4 exercises (even across splits, e.g. Bench Press + Barbell Row). After each set you'll advance automatically to the next one.",
              )}
            </p>

            <div className="flex flex-col gap-3">
              {draftExercises.map((ex, idx) => (
                <div key={idx} className="flex items-end gap-2">
                  <span className="mb-2.5 flex size-7 shrink-0 items-center justify-center rounded-sm border border-lime-border bg-lime-soft font-mono text-xs font-bold text-lime-text">
                    {nextSupersetGroup(existingSets)}{idx + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <ExerciseCombobox
                      exercises={EXERCISES}
                      value={ex}
                      onChange={(val) => updateSlot(idx, val)}
                    />
                  </div>
                  {draftExercises.length > SUPERSET_MIN_EXERCISES && (
                    <div className="mb-1">
                      <IconButton
                        plain
                        icon={Trash2}
                        label={t("Elimină exercițiul", "Remove exercise")}
                        onClick={() => removeSlot(idx)}
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>

            {draftExercises.length < SUPERSET_MAX_EXERCISES && (
              <Button variant="secondary" small icon={Plus} onClick={addSlot}>
                {t("Adaugă încă un exercițiu (Giant Set)", "Add another exercise (Giant Set)")}
              </Button>
            )}

            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-md border border-card-border bg-inner px-3 py-2.5">
              <span className="flex flex-col gap-0.5">
                <span className="text-[13px] font-semibold text-foreground">
                  {t("Pornește pauza doar la final de rundă", "Start rest timer only after full round")}
                </span>
                <span className="text-[11.5px] text-muted">
                  {t(
                    "Nu pornește cronometrul între exercițiile din același superset.",
                    "Skips the rest timer between exercises in the same round.",
                  )}
                </span>
              </span>
              <input
                type="checkbox"
                checked={restOnlyAfterRound}
                onChange={(e) => setRestOnlyAfterRound(e.target.checked)}
                className="size-4 accent-lime"
              />
            </label>

            {uniqueDraftCount < SUPERSET_MIN_EXERCISES && (
              <p className="text-xs font-medium text-gold-text">
                {t("Alege cel puțin 2 exerciții diferite.", "Choose at least 2 distinct exercises.")}
              </p>
            )}

            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => setCreating(false)} className="flex-1">
                {t("Anulează", "Cancel")}
              </Button>
              <Button
                icon={Layers}
                disabled={uniqueDraftCount < SUPERSET_MIN_EXERCISES}
                onClick={confirmSuperset}
                className="flex-1"
              >
                {t("Pornește", "Start")}
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

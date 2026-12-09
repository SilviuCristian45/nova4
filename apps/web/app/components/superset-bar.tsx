"use client";

// Instrument Superset & Giant Set Strip (Section 4.3):
// L1 plate with 3px left bar in group colour (coral -> ice -> lilac -> gold, never lime).
// Row 1: SUPERSET/GIANT SET + ROUND N + LED segments + overflow menu (rest mode Segmented + End).
// Row 2: >=48px tall pill buttons (A1, A2...) with current/done/upcoming states.
// Builder opens inside the Instrument Sheet primitive.

import { useState } from "react";
import { Check, Layers, MoreHorizontal, Plus, Trash2 } from "lucide-react";
import {
  createActiveSuperset,
  EXERCISES,
  nextSupersetGroup,
  SUPERSET_MAX_EXERCISES,
  SUPERSET_MIN_EXERCISES,
  supersetBadgeLabel,
  supersetRoundNumber,
  type ActiveSuperset,
} from "@replog/shared";
import { useLanguage } from "./language-provider";
import { ExerciseCombobox } from "./exercise-combobox";
import { ExerciseName } from "./exercise-name";
import {
  Badge,
  Button,
  Eyebrow,
  IconButton,
  ProgressBar,
  Segmented,
  Sheet,
  cx,
  supersetGroupTone,
  toneBar,
} from "./ui";

export function SupersetBadge({
  group,
  order,
}: {
  group?: string | null;
  order?: number | null;
}) {
  const label = supersetBadgeLabel(group, order);
  if (!label) return null;
  const tone = supersetGroupTone(group);
  return <Badge tone={tone}>{label}</Badge>;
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
  const [optionsOpen, setOptionsOpen] = useState(false);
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
  const nextGroupLetter = nextSupersetGroup(existingSets);

  if (active) {
    const isGiant = active.exercises.length >= 3;
    const round = supersetRoundNumber(
      existingSets,
      active.group,
      active.exercises[active.cursor] ?? currentExercise,
    );
    const totalSegments = Math.max(4, round);
    const groupTone = supersetGroupTone(active.group);

    return (
      <div className="relative overflow-hidden rounded-lg border border-line bg-plate p-4 shadow-plate">
        {/* 3px group-colour left bar (coral -> ice -> lilac -> gold, never lime) */}
        <span
          aria-hidden="true"
          className={cx("absolute inset-y-0 left-0 w-0.75", toneBar[groupTone])}
        />

        <div className="flex flex-col gap-3 pl-1">
          {/* Row 1: group label + round + LED progress + overflow toggle */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <Eyebrow>
                {isGiant ? "GIANT SET" : "SUPERSET"} {active.group}
              </Eyebrow>
            </div>
            <div className="flex items-center gap-2.5">
              <span className="type-micro text-text-2">
                {t("RUNDA", "ROUND")} {round}
              </span>
              <div className="w-16">
                <ProgressBar
                  value={round}
                  max={totalSegments}
                  segments={totalSegments}
                  tone={groupTone}
                  size="xs"
                  label={t("Progres rundă superset", "Superset round progress")}
                />
              </div>
              <IconButton
                size="sm"
                variant="ghost"
                pressed={optionsOpen}
                icon={MoreHorizontal}
                label={t("Opțiuni superset", "Superset options")}
                onClick={() => setOptionsOpen((v) => !v)}
              />
            </div>
          </div>

          {/* Overflow disclosure: rest trigger Segmented + End superset */}
          {optionsOpen && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-y border-line py-2.5">
              <Segmented
                size="sm"
                label={t("Moment pornire pauză", "Rest timer trigger")}
                value={restOnlyAfterRound ? "round" : "set"}
                onChange={(val) => {
                  if ((val === "round") !== active.restOnlyAfterRound) {
                    onToggleRestMode();
                  }
                }}
                options={[
                  { value: "round", label: t("Pauză după rundă", "After round") },
                  { value: "set", label: t("După fiecare set", "Every set") },
                ]}
              />
              <Button
                variant="danger"
                size="sm"
                onClick={() => {
                  setOptionsOpen(false);
                  onEnd();
                }}
              >
                {t("Încheie grupul", "End group")}
              </Button>
            </div>
          )}

          {/* Row 2: equal-width >=48px tall exercise pills (scroll if > 4) */}
          <div className="flex gap-2 overflow-x-auto pb-0.5">
            {active.exercises.map((ex, idx) => {
              const isCurrent = currentExercise === ex && active.cursor === idx;
              const loggedInGroup = existingSets.filter(
                (s) => s.supersetGroup === active.group && s.exercise === ex,
              ).length;
              const doneThisRound = !isCurrent && loggedInGroup >= round;
              const code = `${active.group}${idx + 1}`;
              return (
                <button
                  key={`${ex}-${idx}`}
                  type="button"
                  onClick={() => onSelectExercise(ex, idx)}
                  aria-current={isCurrent ? "step" : undefined}
                  aria-label={`${code} ${ex} (${loggedInGroup})`}
                  title={ex}
                  className={cx(
                    "flex min-h-12 min-w-16 flex-1 flex-col items-start justify-center rounded-md border px-2.5 py-1.5 text-left transition-[background-color,border-color] dur-base",
                    isCurrent
                      ? "border-accent-text bg-control ring-1 ring-accent-text"
                      : "border-line bg-well hover:border-line-strong",
                  )}
                >
                  <span className="flex w-full items-center justify-between gap-1">
                    <span
                      className={cx(
                        "type-readout-s font-semibold",
                        isCurrent ? "text-accent-text" : doneThisRound ? "text-text-3" : "text-text-2",
                      )}
                    >
                      {code}
                    </span>
                    {doneThisRound ? (
                      <Check className="size-3.5 shrink-0 text-text-3" strokeWidth={2} />
                    ) : (
                      <span className="type-micro-s text-text-3">{loggedInGroup}</span>
                    )}
                  </span>
                  <span className="type-body-s w-full truncate text-text-2">
                    <ExerciseName id={ex} />
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <Button variant="secondary" size="lg" icon={Layers} onClick={openBuilder}>
        {t("Creează Superset / Giant Set", "Create Superset / Giant Set")}
      </Button>

      <Sheet
        open={creating}
        onClose={() => setCreating(false)}
        title={
          draftExercises.length >= 3
            ? `Giant Set ${nextGroupLetter}`
            : `Superset ${nextGroupLetter}`
        }
        size="full"
        footer={
          <>
            <Button variant="ghost" size="md" onClick={() => setCreating(false)}>
              {t("Anulează", "Cancel")}
            </Button>
            <Button
              variant="primary"
              size="md"
              disabled={uniqueDraftCount < SUPERSET_MIN_EXERCISES}
              onClick={confirmSuperset}
            >
              {t("Pornește grupul", "Start group")}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-5">
          <p className="type-body-s text-text-2">
            {t(
              "Alege 2–4 exerciții (inclusiv din grupe diferite). După fiecare set, logger-ul trece automat la următorul.",
              "Pick 2–4 exercises (even across splits). After each logged set, the logger advances automatically.",
            )}
          </p>

          <div className="flex flex-col gap-3">
            {draftExercises.map((ex, idx) => (
              <div key={idx} className="flex items-end gap-2">
                <span className="type-readout-s mb-1 flex size-11 shrink-0 items-center justify-center rounded-md border border-line-strong bg-well font-semibold text-text">
                  {nextGroupLetter}
                  {idx + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <ExerciseCombobox
                    exercises={EXERCISES}
                    value={ex}
                    onChange={(val) => updateSlot(idx, val)}
                  />
                </div>
                {draftExercises.length > SUPERSET_MIN_EXERCISES && (
                  <div className="mb-0.5">
                    <IconButton
                      size="md"
                      variant="ghost"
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
            <div>
              <Button variant="secondary" size="sm" icon={Plus} onClick={addSlot}>
                {t("Adaugă încă un exercițiu (Giant Set)", "Add another exercise (Giant Set)")}
              </Button>
            </div>
          )}

          <div className="flex flex-col gap-2 border-t border-line pt-4">
            <Eyebrow>{t("CRONOMETRU PAUZĂ", "REST TIMER")}</Eyebrow>
            <Segmented
              size="md"
              fit="equal"
              label={t("Când pornește pauza", "When rest starts")}
              value={restOnlyAfterRound ? "round" : "set"}
              onChange={(val) => setRestOnlyAfterRound(val === "round")}
              options={[
                { value: "round", label: t("La final de rundă", "After full round") },
                { value: "set", label: t("După fiecare set", "After every set") },
              ]}
            />
          </div>
        </div>
      </Sheet>
    </>
  );
}

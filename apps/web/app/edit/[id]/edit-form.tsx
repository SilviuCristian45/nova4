"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, Dumbbell, Heart, Plus, Save } from "lucide-react";
import { Text, useLanguage } from "@/app/components/language-provider";
import { workoutLabelText } from "@/app/components/workout-label";
import {
  SPLITS,
  SET_TYPES,
  CARDIO_ACTIVITIES,
  type Split,
  type SetType,
  getExercisesForSplit,
} from "@/lib/workout-data";
import { updateWorkout } from "./actions";
import { ExerciseCombobox } from "@/app/components/exercise-combobox";
import { displayOrdinals } from "@/lib/set-numbering";
import { editSetsFromRows } from "@/lib/workout-edit";
import { cardioName } from "@/lib/exercise-catalog";
import { CardioRows, SetRows } from "@/app/components/workout-parts";
import { PlateCalculatorButton, readSmallestPlatePairStep } from "@/app/components/plate-calculator";
import {
  Button,
  Card,
  Eyebrow,
  Field,
  Input,
  Message,
  NumberWell,
  Readout,
  Screen,
  Segmented,
  Select,
  cx,
} from "@/app/components/ui";
import { useUnits } from "@/app/components/units-provider";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default function EditWorkoutForm({ initialWorkout }: { initialWorkout: any }) {
  const { t, language } = useLanguage();
  const { unit, toUnit, toKg } = useUnits();

  const router = useRouter();
  const [isSaving, startSaving] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);

  const formattedDate = initialWorkout.performed_on
    ? new Date(initialWorkout.performed_on).toISOString().split("T")[0]
    : new Date().toISOString().split("T")[0];
  const [performedOn, setPerformedOn] = useState<string>(formattedDate);

  const isCardioOnly =
    (initialWorkout.workout_sets?.length ?? 0) === 0 && initialWorkout.workout_mode === "cardio";
  const [mode, setMode] = useState<"strength" | "cardio">(isCardioOnly ? "cardio" : "strength");

  const mappedSets = editSetsFromRows(initialWorkout.workout_sets || []);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mappedCardio = (initialWorkout.cardio_sessions || []).map((c: any) => ({
    id: c.id,
    activity: c.activity,
    durationMin: c.duration_min,
  }));

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [sessionSets, setSessionSets] = useState<any[]>(mappedSets);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [cardioEntries, setCardioEntries] = useState<any[]>(mappedCardio);

  const initialSplit: Split =
    initialWorkout.split && initialWorkout.split !== "CARDIO" && SPLITS.includes(initialWorkout.split)
      ? initialWorkout.split
      : "Push";
  const [split, setSplit] = useState<Split>(initialSplit);
  const availableExercises = getExercisesForSplit(split);
  const [exercise, setExercise] = useState(availableExercises[0]);
  const [weight, setWeight] = useState("");
  const [reps, setReps] = useState("");
  const [rir, setRir] = useState("");
  const [setType, setSetType] = useState<SetType>("Working Set");

  const [cardioActivity, setCardioActivity] = useState(CARDIO_ACTIVITIES[0]);
  const [cardioDuration, setCardioDuration] = useState("");

  const ordinals = displayOrdinals(
    sessionSets.map((s, index) => ({ exercise: s.exercise, order: index })),
  );

  function handleAddSet(e: React.FormEvent) {
    e.preventDefault();
    if (!exercise || reps === "") return;
    const newSet = {
      id: Math.random().toString(36).substring(2, 9),
      split,
      exercise,
      setNumber: sessionSets.length + 1,
      reps: Number(reps),
      weight: weight === "" ? 0 : toKg(Number(weight)),
      rir: rir === "" ? null : Number(rir),
      setType,
    };
    setSessionSets((prev) => [...prev, newSet]);
    setReps("");
    setRir("");
  }

  function handleAddCardio(e: React.FormEvent) {
    e.preventDefault();
    if (!cardioActivity || cardioDuration === "") return;
    const newEntry = {
      id: Math.random().toString(36).substring(2, 9),
      activity: cardioActivity,
      durationMin: Number(cardioDuration),
    };
    setCardioEntries((prev) => [...prev, newEntry]);
    setCardioDuration("");
  }

  function handleFinish() {
    setError(null);
    startSaving(async () => {
      const result = await updateWorkout(
        initialWorkout.id,
        mode,
        split,
        performedOn,
        sessionSets,
        cardioEntries,
      );
      if (result.error) {
        setError(result.error);
        return;
      }
      router.push("/history");
      router.refresh();
    });
  }

  const totalVolumeKg = sessionSets.reduce(
    (sum, s) => sum + (Number(s.weight) > 0 ? Number(s.weight) * Number(s.reps) : 0),
    0,
  );
  const totalVolumeUnit = Math.round(toUnit(totalVolumeKg));
  const distinctEx = new Set(sessionSets.map((s) => s.exercise)).size;
  const weightStep = readSmallestPlatePairStep(unit);

  return (
    <Screen
      width="floor"
      back="/history"
      eyebrow={`${t("EDITARE", "EDIT")} · ${performedOn}`}
      title={<Text ro="Editare sesiune" en="Edit session" />}
      actions={
        <Button
          variant="secondary"
          size="md"
          icon={Save}
          onClick={handleFinish}
          loading={isSaving}
          disabled={sessionSets.length + cardioEntries.length === 0}
        >
          <Text ro="Salvează modificările" en="Save changes" />
        </Button>
      }
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start lg:gap-8">
        {/* Left 7 cols: entry controls matching /insert */}
        <div className="flex min-w-0 flex-col gap-5 lg:col-span-7">
          <Segmented
            size="md"
            fit="equal"
            label={t("Tip antrenament", "Workout mode")}
            value={mode}
            onChange={setMode}
            options={[
              {
                value: "strength",
                label: sessionSets.length
                  ? `${t("Forță", "Strength")} (${sessionSets.length})`
                  : t("Forță", "Strength"),
                icon: Dumbbell,
              },
              {
                value: "cardio",
                label: cardioEntries.length ? `Cardio (${cardioEntries.length})` : "Cardio",
                icon: Heart,
              },
            ]}
          />

          {mode === "strength" ? (
            <form onSubmit={handleAddSet} className="flex flex-col gap-5">
              <Card variant="plate" pad="md" className="gap-3">
                <ExerciseCombobox
                  key={split}
                  exercises={availableExercises}
                  value={exercise}
                  onChange={setExercise}
                />
              </Card>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <NumberWell
                  id="edit-weight"
                  label={t("GREUTATE", "WEIGHT")}
                  unit={unit.toUpperCase()}
                  value={Number(weight) || 0}
                  onChange={(next) => setWeight(next > 0 ? String(next) : "")}
                  step={weightStep}
                  min={0}
                  max={Math.floor(toUnit(10000))}
                  precision={2}
                  size="lg"
                  headerAction={
                    <PlateCalculatorButton
                      compactIcon
                      exercise={exercise}
                      currentWeight={weight}
                      onApply={(val) => setWeight(val)}
                    />
                  }
                />
                <NumberWell
                  id="edit-reps"
                  label={t("REPETĂRI", "REPS")}
                  value={Number(reps) || 0}
                  onChange={(next) => setReps(next > 0 ? String(Math.round(next)) : "")}
                  step={1}
                  min={0}
                  max={500}
                  precision={0}
                  size="lg"
                />
              </div>

              <Button type="submit" variant="primary" size="xl" block icon={Plus}>
                <Text ro="Adaugă seria" en="Add set" />
              </Button>

              <div className="border-t border-line pt-2">
                <button
                  type="button"
                  aria-expanded={moreOpen}
                  onClick={() => setMoreOpen((v) => !v)}
                  className="flex min-h-12 w-full items-center justify-between gap-2 text-left text-text-2 transition-colors dur-fast hover:text-text"
                >
                  <span className="type-micro">
                    {t("DATA / SPLIT / TIP SET / RIR", "DATE / SPLIT / SET TYPE / RIR")}
                  </span>
                  <ChevronDown
                    className={cx("size-4 shrink-0 transition-transform dur-slow", moreOpen && "rotate-180")}
                    strokeWidth={1.75}
                  />
                </button>
                {moreOpen && (
                  <Card variant="plate" pad="md" className="mt-2 gap-4">
                    <Field label={<Text ro="DATA ANTRENAMENTULUI" en="WORKOUT DATE" />} htmlFor="performed-on">
                      <Input
                        id="performed-on"
                        type="date"
                        tall
                        value={performedOn}
                        onChange={(e) => setPerformedOn(e.target.value)}
                      />
                    </Field>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <Field label={<Text ro="SPLIT GENERAL" en="WORKOUT SPLIT" />}>
                        <Select
                          title={t("Split general", "Workout split")}
                          value={split}
                          onChange={(value) => {
                            const nextSplit = value as Split;
                            setSplit(nextSplit);
                            const nextList = getExercisesForSplit(nextSplit);
                            if (nextList[0]) setExercise(nextList[0]);
                          }}
                          options={SPLITS.map((s) => ({ value: s, label: workoutLabelText(s, t) }))}
                        />
                      </Field>
                      <Field label={<Text ro="TIP SET" en="SET TYPE" />}>
                        <Select
                          title={t("Tip set", "Set type")}
                          value={setType}
                          onChange={(value) => setSetType(value as SetType)}
                          options={SET_TYPES.map((type) => ({
                            value: type,
                            label: workoutLabelText(type, t),
                          }))}
                        />
                      </Field>
                    </div>
                    <NumberWell
                      id="edit-rir"
                      label="RIR"
                      value={rir === "" ? 0 : Number(rir)}
                      onChange={(next) => setRir(next >= 0 ? String(Math.round(next)) : "")}
                      step={1}
                      min={0}
                      max={5}
                      precision={0}
                      size="md"
                    />
                  </Card>
                )}
              </div>
            </form>
          ) : (
            <form onSubmit={handleAddCardio} className="flex flex-col gap-5">
              <Card variant="plate" pad="md" className="gap-4">
                <Field label={<Text ro="DATA ANTRENAMENTULUI" en="WORKOUT DATE" />} htmlFor="performed-on-cardio">
                  <Input
                    id="performed-on-cardio"
                    type="date"
                    tall
                    value={performedOn}
                    onChange={(e) => setPerformedOn(e.target.value)}
                  />
                </Field>
                <Field label={<Text ro="ACTIVITATE (LISS / HIIT)" en="ACTIVITY (LISS / HIIT)" />}>
                  <Select
                    title={t("Activitate", "Activity")}
                    value={cardioActivity}
                    onChange={setCardioActivity}
                    options={CARDIO_ACTIVITIES.map((act) => ({
                      value: act,
                      label: cardioName(act, language),
                    }))}
                  />
                </Field>
                <NumberWell
                  id="edit-duration"
                  label={t("DURATĂ", "DURATION")}
                  unit="MIN"
                  value={Number(cardioDuration) || 0}
                  onChange={(next) => setCardioDuration(next > 0 ? String(Math.round(next)) : "")}
                  step={5}
                  min={0}
                  max={600}
                  precision={0}
                  size="lg"
                />
              </Card>
              <Button type="submit" variant="primary" size="xl" block icon={Plus}>
                <Text ro="Adaugă activitatea" en="Add activity" />
              </Button>
            </form>
          )}
        </div>

        {/* Right 5 cols: Telemetry well + Session log + Save changes */}
        <div className="flex min-w-0 flex-col gap-5 lg:sticky lg:top-6 lg:col-span-5">
          <Card variant="well" pad="none">
            <div className="grid grid-cols-3 divide-x divide-line">
              <div className="px-3 py-2.5">
                <Readout
                  label={t("VOLUM", "VOLUME")}
                  value={totalVolumeUnit.toString().replace(/\B(?=(\d{3})+(?!\d))/g, "\u202F")}
                  unit={unit.toUpperCase()}
                  size="m"
                />
              </div>
              <div className="px-3 py-2.5">
                <Readout label={t("SERII", "SETS")} value={sessionSets.length} size="m" />
              </div>
              <div className="px-3 py-2.5">
                <Readout label="EX" value={distinctEx} size="m" />
              </div>
            </div>
          </Card>

          <Eyebrow>
            <Text ro="INTRĂRI ÎN SESIUNE" en="SESSION LOG" />
          </Eyebrow>

          {(sessionSets.length > 0 || (mode === "strength" && cardioEntries.length === 0)) && (
            <SetRows
              rows={sessionSets.map((s, idx) => ({
                key: s.id,
                ordinal: ordinals[idx],
                exercise: s.exercise,
                weightKg: Number(s.weight),
                reps: s.reps,
                rir: s.rir,
                setType: s.setType || s.set_type,
                notes: s.notes,
                supersetGroup: s.supersetGroup ?? s.superset_group ?? null,
                supersetOrder: s.supersetOrder ?? s.superset_order ?? null,
              }))}
              onRemove={(key) => setSessionSets((prev) => prev.filter((x) => x.id !== key))}
              empty={t("Niciun set.", "No sets.")}
            />
          )}

          {(cardioEntries.length > 0 || (mode === "cardio" && sessionSets.length === 0)) && (
            <CardioRows
              rows={cardioEntries.map((c) => ({
                key: c.id,
                activity: c.activity,
                durationMin: c.durationMin,
              }))}
              onRemove={(key) => setCardioEntries((prev) => prev.filter((x) => x.id !== key))}
              empty={t("Nicio activitate.", "No activities.")}
            />
          )}

          {error && <Message tone="red">{error}</Message>}

          <Button
            variant="secondary"
            size="lg"
            block
            icon={Save}
            onClick={handleFinish}
            loading={isSaving}
            disabled={sessionSets.length + cardioEntries.length === 0}
          >
            <Text ro="Salvează modificările" en="Save changes" />
          </Button>
        </div>
      </div>
    </Screen>
  );
}

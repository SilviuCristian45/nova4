"use client";

import { Text, useLanguage } from "@/app/components/language-provider";
import { workoutLabelText } from "@/app/components/workout-label";
import { WorkoutSummaryDialog } from "@/app/components/workout-summary-dialog";
import type { SummaryInput } from "@/lib/workout-summary";
import { Suspense, useEffect, useMemo, useState, useTransition, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ClipboardList,
  Dumbbell,
  Heart,
  Play,
  Pause,
  Plus,
  Save,
  Square,
} from "lucide-react";
import { clientApi } from "@/lib/api/client";
import confetti from "canvas-confetti";

import { saveWorkout } from "./action";
import {
  SPLITS,
  SET_TYPES,
  CARDIO_ACTIVITIES,
  type Split,
  type SetType,
  getExercisesForSplit,
} from "@/lib/workout-data";
import { formatExerciseTarget } from "@/lib/coach/programs";
import type { ProgramWorkoutCardio, ProgramWorkoutExercise } from "@/lib/coach/types";
import { ExerciseName } from "@/app/components/exercise-name";
import { ExerciseGifButton } from "@/app/components/exercise-gif";
import type { OfflineCardio, OfflineSet } from "@/lib/offline/types";
import { saveOfflineMutation, useOffline } from "@/lib/offline/client";
import { useUnits } from "@/app/components/units-provider";
import { progressionStepKg } from "@/lib/units";
import { RestTimerBar, RestTimerSettings, useRestTimer } from "@/app/components/rest-timer";
import { localDate } from "@/lib/daily-metrics";
import { readOfflineDatabase } from "@/lib/offline/store";
import {
  calculateProgression,
  getBestSetFromLastSession,
} from "@/utils/fitness";
import { createSubmitGuard, runGuarded } from "@/lib/submit-guard";
import { draftPersonalRecords, type BestSet } from "@/lib/personal-record";
import { draftHasEntries, restoreDraft, type DraftState } from "@/lib/workout-draft";
import { idleTimer, pauseTimer as pauseTimerState, startTimer as startTimerState, timerSeconds, type TimerState } from "@/lib/workout-timer";
import { displayOrdinals, positionSetNumbers } from "@/lib/set-numbering";
import { workoutSplit } from "@/lib/workout-save";
import { ExerciseCombobox } from "@/app/components/exercise-combobox";
import { localizeOfflineMessage } from "@/lib/offline/messages";
import { fetchExerciseHistory, fetchRecordBaseline } from "@/lib/exercise-history";
import { type PlateauStatus } from "@/lib/plateau";
import { estimateOneRepMax } from "@/lib/personal-record";
import {
  cardioName,
} from "@/lib/exercise-catalog";
import { CardioRows, SetRows } from "@/app/components/workout-parts";
import { PlateCalculatorButton, readSmallestPlatePairStep } from "@/app/components/plate-calculator";
import { SupersetBar } from "@/app/components/superset-bar";
import { advanceSuperset, type ActiveSuperset } from "@replog/shared";
import {
  Badge,
  Button,
  Card,
  Eyebrow,
  Field,
  IconButton,
  Input,
  Message,
  NumberWell,
  Readout,
  Screen,
  Segmented,
  Select,
  cx,
} from "@/app/components/ui";

const DRAFT_KEY = "workout_draft_v1";

type AssignedWorkoutPlan = {
  id: string;
  programTitle: string;
  title: string;
  weekNumber: number;
  dayNumber: number;
  workoutMode: "strength" | "cardio";
  split: string;
  notes: string | null;
  exercises: ProgramWorkoutExercise[];
  cardio: ProgramWorkoutCardio[];
};

export default function InsertWorkoutPage() {
  return (
    <Suspense
      fallback={
        <Screen title={<Text ro="Antrenament nou" en="New workout" />}>
          <p role="status" className="text-text-3">
            <Text ro="Se încarcă..." en="Loading..." />
          </p>
        </Screen>
      }
    >
      <InsertWorkoutContent />
    </Suspense>
  );
}

function InsertWorkoutContent() {
  const { t, language, locale } = useLanguage();
  const searchParams = useSearchParams();
  const programWorkoutIdParam = searchParams.get("programWorkoutId");
  const enrollmentIdParam = searchParams.get("enrollmentId");
  const { ownerId, ready, sync } = useOffline();
  const { unit, toUnit, toKg, format } = useUnits();
  const restTimer = useRestTimer();
  const draftKey = ownerId ? `${DRAFT_KEY}_${ownerId}` : null;
  const [loadedDraftKey, setLoadedDraftKey] = useState<string | null>(null);

  const router = useRouter();
  const [isSaving, startSaving] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [notes, setNotes] = useState<string>("");
  // Set once the workout is saved: the shareable card is shown before leaving the page.
  const submitGuard = useRef(createSubmitGuard());
  const [saveLocked, setSaveLocked] = useState(false);
  const [finished, setFinished] = useState<{ input: SummaryInput; next: string } | null>(null);

  // Assigned program workout state
  const [assignedPlan, setAssignedPlan] = useState<AssignedWorkoutPlan | null>(null);
  const [draftConflict, setDraftConflict] = useState(false);
  const initializedPlanId = useRef<string | null>(null);

  // State general
  const [mode, setMode] = useState<"strength" | "cardio">("strength");
  const [sessionSets, setSessionSets] = useState<
    (OfflineSet & { id: string })[]
  >([]);
  const [cardioEntries, setCardioEntries] = useState<
    (OfflineCardio & { id: string })[]
  >([]);

  // Formular Strength
  const [split, setSplit] = useState<Split>("Push");
  const [activeSuperset, setActiveSuperset] = useState<ActiveSuperset | null>(null);
  const availableExercises = useMemo(() => {
    const base = getExercisesForSplit(split);
    const extras = [
      ...(assignedPlan ? assignedPlan.exercises.map((ex) => ex.exercise) : []),
      ...(activeSuperset ? activeSuperset.exercises : []),
    ];
    if (extras.length === 0) return base;
    return [...new Set([...extras, ...base])];
  }, [split, assignedPlan, activeSuperset]);
  const [exercise, setExercise] = useState(() => getExercisesForSplit("Push")[0]);
  const [reps, setReps] = useState("");
  const [weight, setWeight] = useState("");
  const [rir, setRir] = useState("");
  const [setType, setSetType] = useState<SetType>("Working Set");

  const [lastPerformance, setLastPerformance] = useState<string | null>(null);

  // Formular Cardio
  const [cardioActivity, setCardioActivity] = useState(CARDIO_ACTIVITIES[0]);
  const [cardioDuration, setCardioDuration] = useState("");

  // --- STATE PENTRU TIMER ---
  // Computed from timestamps (see lib/workout-timer.ts) and kept in the draft; `now` only triggers re-renders.
  const [timer, setTimer] = useState<TimerState>(idleTimer);
  const [now, setNow] = useState(() => Date.now());
  const isRunning = timer.startedAt !== null;
  const time = timerSeconds(timer, now);

  useEffect(() => {
    if (!isRunning) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [isRunning]);

  const startTimer = () => {
    const at = Date.now();
    setNow(at);
    setTimer((current) => startTimerState(current, at));
  };

  const pauseTimer = () => {
    const at = Date.now();
    setNow(at);
    setTimer((current) => pauseTimerState(current, at));
  };

  const resetTimer = () => setTimer(idleTimer);

  const formatTime = (seconds: number) => {
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  };

  const [intelOpen, setIntelOpen] = useState(false);
  const [moreInputsOpen, setMoreInputsOpen] = useState(false);
  // --------------------------

  function applyExerciseTarget(ex: ProgramWorkoutExercise) {
    setExercise(ex.exercise);
    if (SET_TYPES.includes(ex.set_type as SetType)) {
      setSetType(ex.set_type as SetType);
    }
    if (ex.target_weight_kg !== null && Number(ex.target_weight_kg) > 0) {
      setWeight(String(Number(toUnit(Number(ex.target_weight_kg)).toFixed(1))));
    }
  }

  function applyAssignedPlanToForm(plan: AssignedWorkoutPlan, clearExisting: boolean) {
    if (clearExisting) {
      setSessionSets([]);
      setCardioEntries([]);
      setTimer(idleTimer);
      if (draftKey) {
        try {
          localStorage.removeItem(draftKey);
        } catch {
          // ignore storage errors
        }
      }
    }
    setMode(plan.workoutMode);
    if (plan.workoutMode === "strength") {
      const validSplit: Split = SPLITS.includes(plan.split as Split) ? (plan.split as Split) : "Full Body";
      setSplit(validSplit);
      if (plan.exercises.length > 0) {
        applyExerciseTarget(plan.exercises[0]);
      }
    } else if (plan.cardio.length > 0) {
      setCardioActivity(plan.cardio[0].activity);
      setCardioDuration(String(plan.cardio[0].target_duration_min));
    }
    setDraftConflict(false);
  }

  // Load assigned program workout once local draft readiness is known; warn instead of overwriting an active draft.
  const draftReady = ready && (!ownerId || loadedDraftKey === draftKey);
  useEffect(() => {
    if (!programWorkoutIdParam || !draftReady) return;
    if (initializedPlanId.current === programWorkoutIdParam) return;
    let cancelled = false;
    async function loadAssigned() {
      let plan: AssignedWorkoutPlan | null = null;
      try {
        plan = await clientApi<AssignedWorkoutPlan>(
          `/explore/program-workouts/${encodeURIComponent(programWorkoutIdParam!)}`,
        );
      } catch {
        plan = null;
      }

      if (cancelled || !plan) return;
      initializedPlanId.current = programWorkoutIdParam;
      setAssignedPlan(plan);

      let hasExistingDraft = false;
      try {
        hasExistingDraft = Boolean(draftKey && draftHasEntries(localStorage.getItem(draftKey)));
      } catch {
        hasExistingDraft = false;
      }

      if (hasExistingDraft) {
        setDraftConflict(true);
      } else {
        setMode(plan.workoutMode);
        if (plan.workoutMode === "strength") {
          const validSplit: Split = SPLITS.includes(plan.split as Split) ? (plan.split as Split) : "Full Body";
          setSplit(validSplit);
          if (plan.exercises.length > 0) {
            const first = plan.exercises[0];
            setExercise(first.exercise);
            if (SET_TYPES.includes(first.set_type as SetType)) setSetType(first.set_type as SetType);
            if (first.target_weight_kg !== null && Number(first.target_weight_kg) > 0) {
              setWeight(String(Number(toUnit(Number(first.target_weight_kg)).toFixed(1))));
            }
          }
        } else if (plan.cardio.length > 0) {
          setCardioActivity(plan.cardio[0].activity);
          setCardioDuration(String(plan.cardio[0].target_duration_min));
        }
      }
    }
    void loadAssigned();
    return () => {
      cancelled = true;
    };
  }, [programWorkoutIdParam, draftReady, draftKey, toUnit]);

  // Best set of the last session per exercise, from before this workout: the PR baseline.
  const [baselines, setBaselines] = useState<Record<string, BestSet | null>>({});
  const requestedBaselines = useRef(new Set<string>());

  const [recommendedPerformance, setRecommendedPerformance] = useState("");
  const [recommendedIsNew, setRecommendedIsNew] = useState(false);
  const [plateau, setPlateau] = useState<PlateauStatus | null>(null);

  // Fetch ultima performanță
  useEffect(() => {
    if (mode !== "strength" || !exercise) return;

    async function fetchLastPerformance() {
      setPlateau(null);
      setLastPerformance(t("Se caută istoricul...", "Loading history..."));
      setRecommendedIsNew(false);
      setRecommendedPerformance(
        t(
          "Va recomandam greutatea de lucru si repetarile",
          "We recommend you work set lift data",
        ),
      );
      let bestSet: Awaited<ReturnType<typeof fetchExerciseHistory>>["lastSessionBest"] = null;
      let recordBaseline: BestSet | null = null;
      let error = false;
      try {
        const history = await fetchExerciseHistory(exercise);
        bestSet = history.lastSessionBest ?? getBestSetFromLastSession(history.recentSets);
        recordBaseline = history.bestAllTime ?? null;
        setPlateau(history.plateau);
      } catch (e) {
        console.error("Exercise history could not be loaded:", e);
        error = true;
      }

      if (error || !bestSet) {
        setLastPerformance(
          t(
            "Exercițiu nou. Setează primul record!",
            "New exercise. Set your first record!",
          ),
        );
        requestedBaselines.current.add(exercise);
        setBaselines((prev) => ({ ...prev, [exercise]: null }));
        return;
      }

      const weightText =
        Number(bestSet.weight) > 0 ? `${format(Number(bestSet.weight))} × ` : "";
      const notesText = bestSet.notes ? ` (${bestSet.notes})` : "";

      requestedBaselines.current.add(exercise);
      setBaselines((prev) => ({ ...prev, [exercise]: recordBaseline }));

      setLastPerformance(
        `${t("Ultima oară ai făcut", "Last time you did")}: ${weightText}${bestSet.reps} ${t("repetări", "reps")} ${bestSet.rir === null || bestSet.rir === undefined ? "" : ` (RIR ${bestSet.rir})`}${notesText}`,
      );

      const recommendation = calculateProgression(bestSet, format, progressionStepKg(unit), t);
      setRecommendedPerformance(recommendation.message);
      setRecommendedIsNew(recommendation.kind === "new");
    }

    fetchLastPerformance();
  }, [exercise, mode, t, format, unit]);

  // Restored drafts can hold exercises that were never selected in this visit: load their baselines too.
  const draftExercises = useMemo(
    () => [...new Set(sessionSets.map((s) => s.exercise))],
    [sessionSets],
  );
  useEffect(() => {
    const missing = draftExercises.filter((name) => !requestedBaselines.current.has(name));
    if (missing.length === 0) return;
    missing.forEach((name) => requestedBaselines.current.add(name));
    async function loadMissing() {
      const loaded: Record<string, BestSet | null> = {};
      for (const name of missing) {
        loaded[name] = await fetchRecordBaseline(name);
      }
      setBaselines((prev) => ({ ...loaded, ...prev }));
    }
    void loadMissing().catch((error) => {
      console.error("Personal record baselines could not be loaded:", error);
      setBaselines((prev) => ({ ...Object.fromEntries(missing.map((name) => [name, null])), ...prev }));
    });
  }, [draftExercises]);

  // Shown numbers: 1, 2, 3... within each exercise (the stored number is the position in the workout).
  const ordinals = useMemo(
    () => displayOrdinals(sessionSets.map((s, index) => ({ exercise: s.exercise, order: index }))),
    [sessionSets],
  );

  // Derived from the current list, so deleting a set re-evaluates every PR after it.
  const personalRecords = useMemo(
    () => draftPersonalRecords(sessionSets, baselines),
    [sessionSets, baselines],
  );

  // Read by the restore effect, which must not run again whenever the sets change.
  const latestDraft = useRef<
    DraftState<(typeof sessionSets)[number], (typeof cardioEntries)[number]>
  >({ sets: [], cardio: [], mode: "strength", timer: idleTimer });
  useEffect(() => {
    latestDraft.current = { sets: sessionSets, cardio: cardioEntries, mode, timer, activeSuperset };
  }, [sessionSets, cardioEntries, mode, timer, activeSuperset]);

  // Local Storage
  useEffect(() => {
    if (!draftKey) return;
    const key = draftKey;
    let cancelled = false;
    async function restore() {
      try {
        const state = await readOfflineDatabase();
        if (cancelled || state.activeOwner !== ownerId) return;
        const restored = restoreDraft(
          latestDraft.current,
          localStorage.getItem(key),
        );
        setSessionSets(restored.sets);
        setCardioEntries(restored.cardio);
        setMode(restored.mode);
        setTimer(restored.timer);
        if (restored.activeSuperset) {
          setActiveSuperset(restored.activeSuperset);
          const cursorEx = restored.activeSuperset.exercises[restored.activeSuperset.cursor];
          if (cursorEx) setExercise(cursorEx);
        }
        setNow(Date.now());
        setLoadedDraftKey(key);
      } catch (error) {
        console.error("Workout draft could not be loaded:", error);
        if (!cancelled)
          setError(
            t("Ciorna nu a putut fi încărcată.", "Workout draft could not be loaded."),
          );
      }
    }
    void restore();
    return () => {
      cancelled = true;
    };
  }, [draftKey, ownerId, t]);

  useEffect(() => {
    if (!draftKey || loadedDraftKey !== draftKey) return;
    const key = draftKey;
    let cancelled = false;
    async function persist() {
      try {
        const state = await readOfflineDatabase();
        if (cancelled || state.activeOwner !== ownerId) return;
        if (
          sessionSets.length ||
          cardioEntries.length ||
          timer.startedAt !== null ||
          timer.elapsedMs > 0 ||
          activeSuperset !== null
        )
          localStorage.setItem(
            key,
            JSON.stringify({
              sets: sessionSets,
              cardio: cardioEntries,
              mode,
              timer,
              ...(activeSuperset ? { activeSuperset } : {}),
            }),
          );
        else localStorage.removeItem(key);
      } catch (error) {
        console.error("Workout draft could not be stored:", error);
        if (!cancelled)
          setError(
            t(
              "Ciorna nu a putut fi salvată pe dispozitiv.",
              "The workout draft could not be saved on this device.",
            ),
          );
      }
    }
    void persist();
    return () => {
      cancelled = true;
    };
  }, [sessionSets, cardioEntries, mode, timer, activeSuperset, draftKey, loadedDraftKey, ownerId, t]);

  // Handler Adăugare Set
  function handleAddSet(e: React.FormEvent) {
    e.preventDefault();
    if (!exercise || reps === "") return;

    const ssStep =
      activeSuperset && activeSuperset.exercises.includes(exercise)
        ? advanceSuperset(activeSuperset, exercise)
        : null;

    const newSet = {
      id: Math.random().toString(36).substring(2, 9),
      split,
      exercise,
      setNumber: sessionSets.length + 1, // position in the workout; the user sees the number within the exercise
      reps: Number(reps),
      weight: weight === "" ? 0 : toKg(Number(weight)),
      rir: rir === "" ? null : Number(rir), // optional: empty means "not recorded", not 0
      setType,
      notes: notes.trim(),
      supersetGroup: ssStep ? activeSuperset!.group : null,
      supersetOrder: ssStep ? ssStep.loggedOrder : null,
    };

    const isPersonalRecord = draftPersonalRecords(
      [...sessionSets, newSet],
      baselines,
    ).has(newSet.id);

    if (isPersonalRecord) {
      const accentColor =
        getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "lime";
      confetti({
        particleCount: 50,
        spread: 80,
        origin: { y: 0.6 },
        colors: [accentColor],
        zIndex: 100,
        disableForReducedMotion: true,
      });
    }

    setSessionSets((prev) => [...prev, newSet]);
    if (ssStep) {
      setActiveSuperset(ssStep.next);
      setExercise(ssStep.nextExercise);
      if (ssStep.shouldStartRest) restTimer.start();
    } else {
      restTimer.start();
    }
    setReps("");
    setRir("");
    setNotes("");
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
    if (sessionSets.length === 0 && cardioEntries.length === 0) return;
    if (submitGuard.current.busy) return;

    setError(null);
    restTimer.skip();
    const resolvedMode: "strength" | "cardio" = sessionSets.length > 0 ? "strength" : "cardio";
    // The split of the logged sets, not whatever the picker shows now (like /offline).
    const savedSplit = resolvedMode === "strength" ? workoutSplit(sessionSets, split) : "CARDIO";
    const summaryInput: SummaryInput = {
      date: localDate(),
      mode: resolvedMode,
      title:
        resolvedMode === "cardio"
          ? "Cardio"
          : cardioEntries.length > 0
            ? `${workoutLabelText(savedSplit, t)} + Cardio`
            : workoutLabelText(savedSplit, t),
      durationSec: time > 0 ? time : null,
      sets: sessionSets,
      cardio: cardioEntries,
      recordIds: personalRecords,
    };
    const celebrate = (next = "/") => {
      const duration = 2000;
      const end = Date.now() + duration;
      const rootStyle = getComputedStyle(document.documentElement);
      const confettiColors = [
        rootStyle.getPropertyValue("--accent").trim(),
        rootStyle.getPropertyValue("--gold").trim(),
        rootStyle.getPropertyValue("--ice").trim(),
      ].filter(Boolean);

      const frame = () => {
        confetti({
          particleCount: 5,
          angle: 60,
          spread: 55,
          origin: { x: 0 },
          disableForReducedMotion: true,
          colors: confettiColors,
        });
        confetti({
          particleCount: 5,
          angle: 120,
          spread: 55,
          origin: { x: 1 },
          disableForReducedMotion: true,
          colors: confettiColors,
        });
        if (Date.now() < end) requestAnimationFrame(frame);
      };
      frame();

      setTimeout(() => {
        setFinished({ input: summaryInput, next });
      }, 1500);
    };
    startSaving(async () => {
      // True once the workout is stored (saved or queued); false leaves the button free for a retry.
      const outcome = await runGuarded(submitGuard.current, async () => {
        setSaveLocked(true);
        try {
          const useLinkedOnlineSave = Boolean(assignedPlan && navigator.onLine);
          if (ownerId && !useLinkedOnlineSave) {
            let mutationId: string | null = null;
            try {
              mutationId = await saveOfflineMutation(
                {
                  kind: "workout",
                  date: localDate(),
                  mode: resolvedMode,
                  split: savedSplit,
                  sets: positionSetNumbers(sessionSets),
                  cardio: cardioEntries,
                },
                ownerId,
              );
              try {
                if (draftKey) localStorage.removeItem(draftKey);
              } catch (error) {
                console.error("Saved workout draft could not be removed:", error);
              }
              // Online: upload right away so the server dashboard already shows the workout.
              // Offline or failed upload: the workout waits in the queue and only the local dashboard has it.
              if (navigator.onLine) {
                await sync();
                const state = await readOfflineDatabase();
                if (!state.accounts[ownerId]?.queue.some((entry) => entry.id === mutationId)) {
                  celebrate();
                  return true;
                }
              }
              celebrate("/offline");
              return true;
            } catch (error) {
              // Already queued: retrying would store the workout twice, so it counts as saved.
              if (mutationId) {
                celebrate("/offline");
                return true;
              }
              setError(
                error instanceof Error
                  ? localizeOfflineMessage(error.message, t)
                  : t("Salvarea a eșuat.", "Save failed."),
              );
              return false;
            }
          }
          const result = await saveWorkout(
            resolvedMode,
            savedSplit,
            localDate(),
            positionSetNumbers(sessionSets),
            cardioEntries,
            assignedPlan
              ? {
                  programWorkoutId: assignedPlan.id,
                  enrollmentId: enrollmentIdParam,
                }
              : undefined,
          );

          if (result.error) {
            setError(result.error);
            return false;
          }

          if (draftKey) localStorage.removeItem(draftKey);
          if (ownerId) void sync();
          celebrate();
          return true;
        } catch (error) {
          setError(
            error instanceof Error
              ? localizeOfflineMessage(error.message, t)
              : t("Salvarea a eșuat.", "Save failed."),
          );
          return false;
        }
      });
      // Failure unlocks the button; success stays locked until the summary is closed and the page changes.
      if (outcome === "failed") setSaveLocked(false);
    });
  }

  const latestRecord = [...sessionSets]
    .reverse()
    .find((s) => s.exercise === exercise && personalRecords.has(s.id));
  const exerciseHint = latestRecord
    ? `${t("Nou record", "New record")}: ${latestRecord.weight > 0 ? `${format(latestRecord.weight)} × ` : ""}${latestRecord.reps} ${t("repetări", "reps")} ${latestRecord.rir === null ? "" : ` (RIR ${latestRecord.rir})`}${latestRecord.notes ? ` (${latestRecord.notes})` : ""}`
    : lastPerformance;
  // All-time best set of the exercise (warmups excluded), shown under the last-session hint.
  const record = baselines[exercise];
  const recordHint = record && !latestRecord
    ? `${t("Record", "Record")}: ${record.weight > 0 ? `${format(record.weight)} × ` : ""}${record.reps} ${t("repetări", "reps")}`
      + (record.weight > 0 ? ` · ${t("1RM estimat", "est. 1RM")} ${format(estimateOneRepMax(record.weight, record.reps))}` : "")
      + (record.performedOn ? ` · ${new Date(`${record.performedOn}T00:00:00`).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" })}` : "")
    : null;
  const plateauHint = plateau?.plateau
    ? t(
      `Plateau: ${plateau.sessionsSinceBest} sesiuni fără un nou maxim la acest exercițiu. Încearcă un deload (-10%) sau schimbă intervalul de repetări.`,
      `Plateau: ${plateau.sessionsSinceBest} sessions without a new best on this exercise. Try a deload (-10%) or change the rep range.`,
    )
    : null;

  if (!ready || (ownerId && loadedDraftKey !== draftKey && !error)) {
    return (
      <Screen title={t("Antrenament nou", "New workout")}>
        <p role="status" className="text-text-3">
          {t("Se încarcă jurnalul local...", "Loading local log...")}
        </p>
      </Screen>
    );
  }

  const hasEntries = sessionSets.length > 0 || cardioEntries.length > 0;
  const hasBoth = sessionSets.length > 0 && cardioEntries.length > 0;
  const activePlannedExercise = assignedPlan?.exercises.find((ex) => ex.exercise === exercise) ?? null;
  const totalVolumeKg = sessionSets.reduce((sum, s) => sum + (s.weight > 0 ? s.weight * s.reps : 0), 0);
  const totalVolumeUnit = Math.round(toUnit(totalVolumeKg));
  const totalCardioMin = cardioEntries.reduce((sum, c) => sum + c.durationMin, 0);
  const prCount = personalRecords.size;
  const distinctExercisesCount = new Set(sessionSets.map((s) => s.exercise)).size;
  const weightStep = readSmallestPlatePairStep(unit);

  // Superset advance hint on the 64px Log set button (e.g. A2 -> A3)
  const supersetAdvanceHint = (() => {
    if (!activeSuperset || activeSuperset.exercises.length < 2) return null;
    const currIdx = activeSuperset.cursor;
    const nextIdx = (currIdx + 1) % activeSuperset.exercises.length;
    return `${activeSuperset.group}${currIdx + 1} → ${activeSuperset.group}${nextIdx + 1}`;
  })();

  const restNextLabel = activeSuperset
    ? `${activeSuperset.group}${activeSuperset.cursor + 1} ${exercise}`
    : exercise;

  const hasIntelligence = Boolean(
    activePlannedExercise || exerciseHint || recordHint || plateauHint || (recommendedPerformance && !recommendedIsNew),
  );

  const sessionHeaderControls = (
    <div className="flex items-center justify-between gap-2">
      <div className="flex items-center gap-2.5">
        <span
          aria-hidden="true"
          className={cx(
            "size-1.5 shrink-0 rounded-full",
            isRunning ? "bg-accent" : "border border-text-3 bg-transparent",
          )}
        />
        <span className="gym-stopwatch text-text">{formatTime(time)}</span>
        <div className="flex items-center gap-1">
          {!isRunning ? (
            <IconButton
              size="md"
              variant="ghost"
              icon={Play}
              label={t("Pornește cronometrul", "Start timer")}
              onClick={startTimer}
            />
          ) : (
            <IconButton
              size="md"
              variant="ghost"
              pressed
              icon={Pause}
              label={t("Pauză cronometru", "Pause timer")}
              onClick={pauseTimer}
            />
          )}
          <IconButton
            size="md"
            variant="ghost"
            icon={Square}
            label={t("Resetează cronometrul", "Reset timer")}
            onClick={resetTimer}
          />
        </div>
      </div>

      {hasEntries && (
        <Button
          variant="secondary"
          size="md"
          icon={Save}
          onClick={handleFinish}
          loading={isSaving || saveLocked}
        >
          <Text ro="Finalizează" en="Finish" />
        </Button>
      )}
    </div>
  );

  const telemetryStrip = (
    <Card variant="well" pad="none">
      <div className="grid grid-cols-2 divide-y divide-line sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="border-r border-line px-3 py-2.5 sm:border-r-0">
          <Readout
            label={mode === "strength" ? t("VOLUM", "VOLUME") : t("DURATĂ", "DURATION")}
            value={
              mode === "strength"
                ? totalVolumeUnit.toString().replace(/\B(?=(\d{3})+(?!\d))/g, "\u202F")
                : totalCardioMin
            }
            unit={mode === "strength" ? unit.toUpperCase() : "MIN"}
            size="m"
          />
        </div>
        <div className="px-3 py-2.5">
          <Readout
            label={mode === "strength" ? t("SERII", "SETS") : t("INTRĂRI", "ENTRIES")}
            value={mode === "strength" ? sessionSets.length : cardioEntries.length}
            size="m"
          />
        </div>
        <div className="border-r border-line px-3 py-2.5 sm:border-r-0">
          <Readout label="PR" value={prCount} tone={prCount > 0 ? "accent" : undefined} size="m" />
        </div>
        <div className="px-3 py-2.5">
          <Readout label="EX" value={distinctExercisesCount} size="m" />
        </div>
      </div>
    </Card>
  );

  return (
    <Screen
      width="floor"
      back={false}
      className={restTimer.running || restTimer.finished ? "pb-36" : ""}
    >
      {/* Mobile sticky 56px session header (L3 float, no radius, bottom hairline) */}
      <div className="-mx-4 -mt-5 sticky top-14 z-20 flex h-14 items-center border-b border-line bg-float px-4 shadow-float lg:hidden">
        <div className="w-full">{sessionHeaderControls}</div>
      </div>

      {/* Mobile telemetry strip directly under session header */}
      <div className="lg:hidden">{telemetryStrip}</div>

      {draftConflict && assignedPlan && (
        <Card variant="plate" pad="md">
          <Message tone="gold">
            <div className="flex flex-col gap-1">
              <span className="inline-flex items-center gap-1.5 font-semibold text-text">
                <AlertTriangle className="size-4 text-gold" strokeWidth={1.75} />
                <Text ro="Ai deja o ciornă nefinalizată" en="You already have an unfinished draft" />
              </span>
              <span className="text-text-2">
                <Text
                  ro={`Nu ți-am șters seturile existente. Poți porni curat „${assignedPlan.title}” sau poți păstra ciorna curentă folosind țintele din program ca ghid.`}
                  en={`We kept your existing sets. Start "${assignedPlan.title}" fresh, or keep your current draft with the program targets as a guide.`}
                />
              </span>
            </div>
          </Message>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="md" onClick={() => applyAssignedPlanToForm(assignedPlan, true)}>
              <Text ro="Pornește curat" en="Start fresh" />
            </Button>
            <Button variant="ghost" size="md" onClick={() => setDraftConflict(false)}>
              <Text ro="Păstrează ciorna" en="Keep draft" />
            </Button>
          </div>
        </Card>
      )}

      {/* Assigned Coach Program Plan */}
      {assignedPlan && (
        <Card
          variant="plate"
          pad="md"
          header={{
            title: assignedPlan.title,
            meta: `${assignedPlan.programTitle || t("PROGRAM", "PROGRAM")} · ${t("S", "W")}${assignedPlan.weekNumber}·${t("Z", "D")}${assignedPlan.dayNumber}`,
            action: <ClipboardList className="size-4 text-text-3" strokeWidth={1.75} />,
          }}
        >
          {assignedPlan.notes && <p className="type-body-s text-text-2">{assignedPlan.notes}</p>}
          {assignedPlan.workoutMode === "strength" && assignedPlan.exercises.length > 0 && (
            <div className="flex flex-col border-t border-line">
              {assignedPlan.exercises.map((planned) => {
                const loggedCount = sessionSets.filter((s) => s.exercise === planned.exercise).length;
                const done = loggedCount >= planned.target_sets;
                const selected = mode === "strength" && exercise === planned.exercise;
                const targetText = formatExerciseTarget(planned, format, t);

                return (
                  <div
                    key={planned.id}
                    className={cx(
                      "flex min-h-12 items-center gap-2 border-b border-line px-2 py-2 transition-colors dur-fast",
                      selected && "bg-control",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setMode("strength");
                        applyExerciseTarget(planned);
                      }}
                      className="flex min-h-12 min-w-0 flex-1 items-center justify-between gap-2 text-left"
                    >
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="type-body flex items-center gap-1.5 font-medium text-text">
                          {done && <Check className="size-4 shrink-0 text-accent-text" strokeWidth={2} />}
                          <span className="truncate">
                            <ExerciseName id={planned.exercise} />
                          </span>
                        </span>
                        <span className="type-micro text-text-3">
                          {t("ȚINTĂ", "TARGET")}: {targetText}
                        </span>
                      </span>
                      <Badge tone={done ? "accent" : "outline"}>
                        {loggedCount}/{planned.target_sets}
                      </Badge>
                    </button>
                    <ExerciseGifButton exercise={planned.exercise} compact />
                  </div>
                );
              })}
            </div>
          )}
          {assignedPlan.workoutMode === "cardio" && assignedPlan.cardio.length > 0 && (
            <div className="flex flex-col border-t border-line">
              {assignedPlan.cardio.map((planned) => {
                const selected = mode === "cardio" && cardioActivity === planned.activity;
                return (
                  <div
                    key={planned.id}
                    className={cx(
                      "flex min-h-12 items-center gap-2 border-b border-line px-2 py-2 transition-colors dur-fast",
                      selected && "bg-control",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setMode("cardio");
                        setCardioActivity(planned.activity);
                        setCardioDuration(String(planned.target_duration_min));
                      }}
                      className="flex min-h-12 min-w-0 flex-1 items-center justify-between gap-2 text-left"
                    >
                      <span className="type-body truncate font-medium text-text">
                        {cardioName(planned.activity, language)}
                      </span>
                      <Badge tone="ice">{planned.target_duration_min} MIN</Badge>
                    </button>
                    <ExerciseGifButton exercise={planned.activity} compact />
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      )}

      {/* Desktop 7/5 Grid (Section 4.3) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start lg:gap-8">
        {/* Left 7 cols: Mode, Superset strip, Exercise plate, NumberWell entry, 64px Log set */}
        <div className="flex min-w-0 flex-col gap-5 lg:col-span-7">
          <Segmented
            size="md"
            fit="equal"
            label={t("Tip de antrenament", "Workout mode")}
            value={mode}
            onChange={setMode}
            options={[
              { value: "strength", label: t("Forță", "Strength"), icon: Dumbbell },
              { value: "cardio", label: "Cardio", icon: Heart },
            ]}
          />

          {mode === "strength" && (
            <form onSubmit={handleAddSet} className="flex flex-col gap-5">
              {/* Superset Strip */}
              <SupersetBar
                active={activeSuperset}
                currentExercise={exercise}
                existingSets={sessionSets}
                onStart={(ss) => {
                  setActiveSuperset(ss);
                  if (ss.exercises[0]) setExercise(ss.exercises[0]);
                }}
                onSelectExercise={(ex, idx) => {
                  setExercise(ex);
                  setActiveSuperset((prev) => (prev ? { ...prev, cursor: idx } : null));
                }}
                onToggleRestMode={() =>
                  setActiveSuperset((prev) =>
                    prev ? { ...prev, restOnlyAfterRound: !prev.restOnlyAfterRound } : null,
                  )
                }
                onEnd={() => setActiveSuperset(null)}
              />

              {/* Exercise Plate + Intelligence line/disclosure */}
              <Card variant="plate" pad="md" className="gap-3">
                <div className="flex items-end gap-2">
                  <div className="min-w-0 flex-1">
                    <ExerciseCombobox
                      key={split}
                      exercises={availableExercises}
                      value={exercise}
                      onChange={setExercise}
                    />
                  </div>
                  <ExerciseGifButton exercise={exercise} />
                </div>

                {/* Single-line Intelligence strip -> tappable disclosure */}
                {hasIntelligence && (
                  <div className="border-t border-line pt-2.5">
                    <button
                      type="button"
                      aria-expanded={intelOpen}
                      onClick={() => setIntelOpen((v) => !v)}
                      className="flex min-h-12 w-full items-center justify-between gap-2 text-left transition-colors dur-fast"
                    >
                      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
                        {record && (
                          <span className="type-micro text-text-3">
                            PR{" "}
                            <span className="text-text-2">
                              {record.weight > 0 ? `${format(record.weight)}×` : ""}
                              {record.reps}
                            </span>
                          </span>
                        )}
                        {record && record.weight > 0 && (
                          <span className="type-micro text-text-3">
                            · E1RM <span className="text-text-2">{format(estimateOneRepMax(record.weight, record.reps))}</span>
                          </span>
                        )}
                        {recommendedPerformance && !recommendedIsNew && (
                          <span className="type-micro text-accent-text">· {recommendedPerformance}</span>
                        )}
                        {!record && exerciseHint && (
                          <span className="type-body-s truncate text-text-2">{exerciseHint}</span>
                        )}
                      </div>
                      <ChevronDown
                        className={cx(
                          "size-4 shrink-0 text-text-3 transition-transform dur-slow",
                          intelOpen && "rotate-180",
                        )}
                        strokeWidth={1.75}
                      />
                    </button>

                    {intelOpen && (
                      <div className="flex flex-col gap-2.5 border-t border-line pt-3">
                        {activePlannedExercise && (
                          <Message tone="ice">
                            {t("Țintă antrenor", "Coach target")}:{" "}
                            {formatExerciseTarget(activePlannedExercise, format, t)}
                          </Message>
                        )}
                        {exerciseHint && (
                          <p className="type-body-s text-text-2">{exerciseHint}</p>
                        )}
                        {recordHint && (
                          <p className="type-micro text-text-3">{recordHint}</p>
                        )}
                        {plateauHint && <Message tone="gold">{plateauHint}</Message>}
                      </div>
                    )}
                  </div>
                )}

                {plateauHint && !intelOpen && <Message tone="gold">{plateauHint}</Message>}
              </Card>

              {/* Entry: Two NumberWell size="lg" side-by-side (WEIGHT + REPS) */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <NumberWell
                  id="set-weight"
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
                  id="set-reps"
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

              {/* Log set: Primary XL block (64px) — the ONE lime filled CTA on /insert */}
              <Button type="submit" variant="primary" size="xl" block>
                <span className="flex flex-col items-center leading-tight">
                  <span>{t("Salvează seria", "Log set")}</span>
                  {supersetAdvanceHint && (
                    <span className="type-micro text-accent-ink/80">{supersetAdvanceHint}</span>
                  )}
                </span>
              </Button>

              {/* Secondary inputs collapsed behind a clean disclosure */}
              <div className="border-t border-line pt-2">
                <button
                  type="button"
                  aria-expanded={moreInputsOpen}
                  onClick={() => setMoreInputsOpen((v) => !v)}
                  className="flex min-h-12 w-full items-center justify-between gap-2 text-left text-text-2 transition-colors dur-fast hover:text-text"
                >
                  <span className="type-micro">
                    {t("OPȚIUNI SET · SPLIT / TIP / RIR / NOTIȚE / PAUZĂ", "SET OPTIONS · SPLIT / TYPE / RIR / NOTES / REST")}
                  </span>
                  <ChevronDown
                    className={cx("size-4 shrink-0 transition-transform dur-slow", moreInputsOpen && "rotate-180")}
                    strokeWidth={1.75}
                  />
                </button>

                {moreInputsOpen && (
                  <Card variant="plate" pad="md" className="mt-2 gap-4">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <Field label={<Text ro="ÎMPĂRȚIRE" en="SPLIT" />}>
                        <Select
                          title={t("Împărțire", "Split")}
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
                          options={SET_TYPES.map((type) => ({ value: type, label: workoutLabelText(type, t) }))}
                        />
                      </Field>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <NumberWell
                        id="set-rir"
                        label="RIR"
                        value={rir === "" ? 0 : Number(rir)}
                        onChange={(next) => setRir(next >= 0 ? String(Math.round(next)) : "")}
                        step={1}
                        min={0}
                        max={5}
                        precision={0}
                        size="md"
                      />
                      <Field label={<Text ro="NOTIȚE" en="NOTES" />} htmlFor="set-notes">
                        <Input
                          id="set-notes"
                          type="text"
                          tall
                          maxLength={99}
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          placeholder={t("Ex: Scaunul la 3...", "E.g. Seat at 3...")}
                        />
                      </Field>
                    </div>

                    <RestTimerSettings timer={restTimer} />
                  </Card>
                )}
              </div>
            </form>
          )}

          {mode === "cardio" && (
            <form onSubmit={handleAddCardio} className="flex flex-col gap-5">
              <Card variant="plate" pad="md" className="gap-4">
                <Field label={<Text ro="ACTIVITATE (LISS / HIIT)" en="ACTIVITY (LISS / HIIT)" />}>
                  <div className="flex items-center gap-2">
                    <div className="min-w-0 flex-1">
                      <Select
                        title={t("Activitate", "Activity")}
                        value={cardioActivity}
                        onChange={setCardioActivity}
                        options={CARDIO_ACTIVITIES.map((act) => ({ value: act, label: cardioName(act, language) }))}
                      />
                    </div>
                    {cardioActivity && <ExerciseGifButton exercise={cardioActivity} />}
                  </div>
                </Field>
                <NumberWell
                  id="cardio-duration"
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

        {/* Right 5 cols (sticky on desktop): Session header + Telemetry strip + Session log */}
        <div className="flex min-w-0 flex-col gap-5 lg:sticky lg:top-6 lg:col-span-5">
          <div className="hidden lg:flex lg:flex-col lg:gap-4">
            <Card variant="plate" pad="md">
              {sessionHeaderControls}
            </Card>
            {telemetryStrip}
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-line pt-4 lg:border-t-0 lg:pt-0">
            <Eyebrow>
              <Text ro="JURNAL SESIUNE" en="SESSION LOG" />
            </Eyebrow>
            <span className="type-micro text-text-3">
              {hasBoth
                ? `${sessionSets.length} ${t("SERII", "SETS")} · ${totalCardioMin}M`
                : sessionSets.length > 0 || mode === "strength"
                  ? `${sessionSets.length} ${t("SERII", "SETS")}`
                  : `${cardioEntries.length} ${t("INTRĂRI", "ENTRIES")}`}
            </span>
          </div>

          {(sessionSets.length > 0 || (mode === "strength" && cardioEntries.length === 0)) && (
            <SetRows
              rows={sessionSets.map((s, index) => ({
                key: s.id,
                ordinal: ordinals[index],
                exercise: s.exercise,
                weightKg: s.weight,
                reps: s.reps,
                rir: s.rir,
                setType: s.setType,
                notes: s.notes,
                record: personalRecords.has(s.id),
                supersetGroup: s.supersetGroup,
                supersetOrder: s.supersetOrder,
              }))}
              onRemove={(key) => setSessionSets((prev) => prev.filter((x) => x.id !== key))}
              empty={t(
                "Nicio serie încă. Introdu greutatea și repetările și apasă Salvează seria.",
                "No sets logged yet. Enter weight and reps and tap Log set.",
              )}
            />
          )}

          {(cardioEntries.length > 0 || (mode === "cardio" && sessionSets.length === 0)) && (
            <CardioRows
              rows={cardioEntries.map((c) => ({ key: c.id, activity: c.activity, durationMin: c.durationMin }))}
              onRemove={(key) => setCardioEntries((prev) => prev.filter((x) => x.id !== key))}
              empty={t("Nicio activitate încă.", "No activities yet.")}
            />
          )}

          {error && <Message tone="red">{error}</Message>}

          {hasEntries && (
            <Button
              variant="secondary"
              size="lg"
              block
              icon={Save}
              onClick={handleFinish}
              loading={isSaving || saveLocked}
            >
              {hasBoth ? (
                <Text ro="Finalizează (Forță + Cardio)" en="Finish (Strength + Cardio)" />
              ) : (
                <Text ro="Finalizează antrenamentul" en="Finish workout" />
              )}
            </Button>
          )}
        </div>
      </div>

      <RestTimerBar timer={restTimer} nextLabel={restNextLabel} />

      {finished && (
        <WorkoutSummaryDialog
          input={finished.input}
          onClose={() => {
            if (finished.next === "/offline") window.location.assign(finished.next);
            else router.push(finished.next);
          }}
        />
      )}
    </Screen>
  );
}

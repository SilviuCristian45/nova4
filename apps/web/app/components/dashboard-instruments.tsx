"use client";

// Instrument Authenticated Dashboard Client Modules (Section 4.2):
// 1. DashboardPrimaryAction: single primary xl block CTA (Start workout / Resume · HH:MM:SS) + assigned coach row.
// 2. DashboardTodayCluster: single L2 well split 2x2 (mobile) / 4x1 (desktop) by 1px hairlines + Steps & Weight Sheets.
// 3. DashboardNutritionMini: 270° kcal arc gauge + P/C/F ProgressBar md rows.

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { ChevronRight, Play, Plus, Utensils } from "lucide-react";
import { saveDailySteps } from "@/app/steps/steps";
import { updateDailyGoal } from "@/app/profiles/profile";
import { getDailyWeight, saveDailyWeight } from "@/app/weight/actions";
import { isMeasurementDate, localDate } from "@/lib/daily-metrics";
import { saveOfflineMutation, useOffline } from "@/lib/offline/client";
import { readOfflineDatabase } from "@/lib/offline/store";
import { parseTimer, timerSeconds, type TimerState } from "@/lib/workout-timer";
import { draftHasEntries } from "@/lib/workout-draft";
import { useLanguage } from "./language-provider";
import { useUnits } from "./units-provider";
import {
  Badge,
  Button,
  Card,
  Eyebrow,
  Input,
  Message,
  NumberWell,
  ProgressBar,
  Readout,
  Sheet,
  TextLink,
  buttonClass,
} from "./ui";

const DRAFT_KEY = "workout_draft_v1";

function formatHms(totalSeconds: number): string {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function formatThinInt(value: number): string {
  return Math.round(value)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, "\u202F");
}

export interface AssignedProgramDashboardData {
  enrollmentId: string;
  programTitle: string;
  coachName: string;
  currentWeek: number;
  nextWorkout: {
    id: string;
    title: string;
    week_number: number;
    day_number: number;
    workout_mode: string;
    itemCount: number;
  } | null;
  otherWorkouts: { id: string; title: string; week_number: number; day_number: number }[];
}

export function DashboardPrimaryAction({
  assignedProgram,
}: {
  assignedProgram: AssignedProgramDashboardData | null;
}) {
  const { t } = useLanguage();
  const { ownerId } = useOffline();
  const [activeTimer, setActiveTimer] = useState<TimerState | null>(null);
  const [now, setNow] = useState(() => Date.now());

  // Inspect existing localStorage workout draft for live "Resume · HH:MM:SS" state.
  useEffect(() => {
    function readActiveDraft() {
      if (!ownerId) {
        setActiveTimer(null);
        return;
      }
      try {
        const raw = localStorage.getItem(`${DRAFT_KEY}_${ownerId}`);
        if (!raw) {
          setActiveTimer(null);
          return;
        }
        const parsed = JSON.parse(raw) as { timer?: unknown };
        const timer = parseTimer(parsed?.timer);
        if (draftHasEntries(raw) || timer.startedAt !== null || timer.elapsedMs > 0) {
          setActiveTimer(timer);
          setNow(Date.now());
        } else {
          setActiveTimer(null);
        }
      } catch {
        setActiveTimer(null);
      }
    }
    readActiveDraft();
    window.addEventListener("storage", readActiveDraft);
    window.addEventListener("focus", readActiveDraft);
    return () => {
      window.removeEventListener("storage", readActiveDraft);
      window.removeEventListener("focus", readActiveDraft);
    };
  }, [ownerId]);

  useEffect(() => {
    if (!activeTimer || activeTimer.startedAt === null) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [activeTimer]);

  const elapsedSec = activeTimer ? timerSeconds(activeTimer, now) : 0;

  return (
    <div className="flex flex-col gap-3">
      {/* The ONE primary lime CTA on the dashboard (Law 1) */}
      <Link href="/insert" className={buttonClass({ variant: "primary", size: "xl", block: true })}>
        {activeTimer ? (
          <>
            <span aria-hidden="true" className="size-2 rounded-full bg-accent-ink animate-blink" />
            <span>{t("Continuă", "Resume")}</span>
            <span className="num">· {formatHms(elapsedSec)}</span>
          </>
        ) : (
          <>
            <Plus className="size-5.5" strokeWidth={2} />
            <span>{t("Începe antrenamentul", "Start workout")}</span>
          </>
        )}
      </Link>

      {/* Assigned coach program row (secondary lg beneath primary CTA) */}
      {assignedProgram?.nextWorkout && (
        <div className="flex flex-col gap-2">
          <Link
            href={`/insert?programWorkoutId=${assignedProgram.nextWorkout.id}&enrollmentId=${assignedProgram.enrollmentId}`}
            className="flex min-h-12 items-center justify-between gap-3 rounded-md border border-line-strong bg-control px-4 py-3 transition-[background-color,transform] dur-fast hover:bg-control-hi active:translate-y-px"
          >
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="type-micro text-text-3">
                {assignedProgram.programTitle} · {t("S", "W")}
                {assignedProgram.nextWorkout.week_number}·{t("Z", "D")}
                {assignedProgram.nextWorkout.day_number}
              </span>
              <span className="type-body truncate font-medium text-text">
                {assignedProgram.nextWorkout.title}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-2 text-accent-text">
              <Play className="size-4" strokeWidth={1.75} />
              <ChevronRight className="size-4 text-text-3" strokeWidth={1.75} />
            </div>
          </Link>

          {assignedProgram.otherWorkouts.length > 0 && (
            <details className="px-1">
              <summary className="type-body-s text-text-2 transition-colors dur-fast hover:text-text">
                {t("Alege altă zi din program", "Choose another program day")}
              </summary>
              <div className="mt-2 flex flex-col border-t border-line">
                {assignedProgram.otherWorkouts.map((day) => (
                  <Link
                    key={day.id}
                    href={`/insert?programWorkoutId=${day.id}&enrollmentId=${assignedProgram.enrollmentId}`}
                    className="flex min-h-11 items-center justify-between gap-2 border-b border-line px-2 py-2 text-text transition-colors dur-fast hover:bg-control"
                  >
                    <span className="type-body-s truncate">
                      <span className="num text-text-3">
                        {t("S", "W")}
                        {day.week_number}·{t("Z", "D")}
                        {day.day_number}
                      </span>{" "}
                      — {day.title}
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-text-3" strokeWidth={1.75} />
                  </Link>
                ))}
              </div>
            </details>
          )}
        </div>
      )}
    </div>
  );
}

export function DashboardTodayCluster({
  date,
  todaySets,
  todayVolumeKg,
  todayKcal,
  targetKcal,
  initialSteps,
  initialStepsGoal,
  latestWeightKg,
  weightDelta7dKg,
}: {
  date: string;
  todaySets: number;
  todayVolumeKg: number;
  todayKcal: number;
  targetKcal: number;
  initialSteps: number;
  initialStepsGoal: number;
  latestWeightKg: number | null;
  weightDelta7dKg: number | null;
}) {
  const { t, language } = useLanguage();
  const { unit, toUnit, toKg } = useUnits();
  const { ownerId, snapshot } = useOffline();

  // Steps state
  const offlineSteps = snapshot?.steps.find((entry) => entry.date === date)?.steps;
  const [stepsValue, setStepsValue] = useState(initialSteps);
  const [stepsGoal, setStepsGoal] = useState(initialStepsGoal);
  const [stepsSheetOpen, setStepsSheetOpen] = useState(false);
  const [stepsDraft, setStepsDraft] = useState(initialSteps);
  const [goalDraft, setGoalDraft] = useState(initialStepsGoal);
  const [stepsMessage, setStepsMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [savingSteps, setSavingSteps] = useState(false);

  const displayedSteps = offlineSteps ?? stepsValue;

  // Weight state
  const offlineWeight = snapshot?.weights.find((entry) => entry.date === date)?.weight_kg;
  const [weightKg, setWeightKg] = useState<number | null>(latestWeightKg);
  const [weightSheetOpen, setWeightSheetOpen] = useState(false);
  const [weightDate, setWeightDate] = useState(date);
  const [weightDraftUnit, setWeightDraftUnit] = useState<number>(
    latestWeightKg !== null ? Number(toUnit(latestWeightKg).toFixed(1)) : unit === "lb" ? 165 : 75,
  );
  const [weightMessage, setWeightMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [weightPending, startWeightTransition] = useTransition();

  const displayedWeightKg = offlineWeight ?? weightKg;

  function openStepsSheet() {
    setStepsDraft(displayedSteps);
    setGoalDraft(stepsGoal);
    setStepsMessage(null);
    setStepsSheetOpen(true);
  }

  async function handleSaveSteps() {
    setSavingSteps(true);
    setStepsMessage(null);
    try {
      const nextSteps = Math.max(0, Math.round(stepsDraft));
      if (ownerId) {
        await saveOfflineMutation({ kind: "steps", date, steps: nextSteps }, ownerId);
      } else {
        const fd = new FormData();
        fd.append("date", date);
        fd.append("steps", String(nextSteps));
        const res = await saveDailySteps(fd);
        if (res?.error) {
          setStepsMessage({ ok: false, text: res.error });
          return;
        }
      }
      setStepsValue(nextSteps);

      const nextGoal = Math.round(goalDraft);
      if (nextGoal > 0 && nextGoal !== stepsGoal) {
        const gfd = new FormData();
        gfd.append("dailyGoal", String(nextGoal));
        const gres = await updateDailyGoal(gfd);
        if (gres?.error) {
          setStepsMessage({ ok: false, text: gres.error });
          return;
        }
        setStepsGoal(nextGoal);
      }

      setStepsSheetOpen(false);
    } catch {
      setStepsMessage({ ok: false, text: t("Salvarea a eșuat.", "Save failed.") });
    } finally {
      setSavingSteps(false);
    }
  }

  function openWeightSheet() {
    setWeightDate(date);
    setWeightDraftUnit(
      displayedWeightKg !== null
        ? Number(toUnit(displayedWeightKg).toFixed(1))
        : unit === "lb"
          ? 165
          : 75,
    );
    setWeightMessage(null);
    setWeightSheetOpen(true);
  }

  async function handleWeightDateChange(nextDate: string) {
    setWeightDate(nextDate);
    setWeightMessage(null);
    if (!isMeasurementDate(nextDate)) return;
    try {
      if (ownerId) {
        const state = await readOfflineDatabase();
        const found = state.accounts[ownerId]?.snapshot.weights.find((row) => row.date === nextDate);
        if (found) setWeightDraftUnit(Number(toUnit(found.weight_kg).toFixed(1)));
      } else {
        const res = await getDailyWeight(nextDate);
        if (res.success && res.weight !== null) {
          setWeightDraftUnit(Number(toUnit(res.weight).toFixed(1)));
        }
      }
    } catch {
      // Keep current draft on transient lookup failure.
    }
  }

  function handleSaveWeight() {
    setWeightMessage(null);
    if (!isMeasurementDate(weightDate)) {
      setWeightMessage({ ok: false, text: t("Alege o dată validă.", "Choose a valid date.") });
      return;
    }
    if (!Number.isFinite(weightDraftUnit) || weightDraftUnit <= 0) {
      setWeightMessage({ ok: false, text: t("Introdu o greutate validă.", "Enter a valid weight.") });
      return;
    }

    const kgValue = Number(toKg(weightDraftUnit).toFixed(2));
    startWeightTransition(async () => {
      try {
        if (ownerId) {
          await saveOfflineMutation({ kind: "weight", date: weightDate, weightKg: kgValue }, ownerId);
        } else {
          const fd = new FormData();
          fd.set("date", weightDate);
          fd.set("weight", String(kgValue));
          const res = await saveDailyWeight(fd);
          if (!res.success) {
            setWeightMessage({ ok: false, text: t("Nu am putut salva greutatea.", "Unable to save weight.") });
            return;
          }
        }
        if (weightDate === date || weightKg === null) {
          setWeightKg(kgValue);
        }
        setWeightSheetOpen(false);
      } catch {
        setWeightMessage({ ok: false, text: t("Nu am putut salva greutatea.", "Unable to save weight.") });
      }
    });
  }

  const kcalRemaining = targetKcal > 0 ? targetKcal - todayKcal : null;
  const displayedVolume = Math.round(toUnit(todayVolumeKg));
  const weightFormatted =
    displayedWeightKg !== null
      ? (language === "ro"
          ? toUnit(displayedWeightKg).toFixed(1).replace(".", ",")
          : toUnit(displayedWeightKg).toFixed(1))
      : "—";

  const deltaDisplay =
    weightDelta7dKg !== null && Math.abs(weightDelta7dKg) >= 0.05
      ? `${weightDelta7dKg > 0 ? "▲" : "▼"} ${Math.abs(toUnit(weightDelta7dKg)).toFixed(1)} ${unit.toUpperCase()}`
      : undefined;

  return (
    <>
      {/* Signature Today Cluster: 1 L2 well divided into 2x2 mobile / 4x1 desktop by 1px rules */}
      <Card variant="well" pad="none">
        <div className="grid grid-cols-2 lg:grid-cols-4">
          {/* 1. TRAINING */}
          <Link
            href={todaySets > 0 ? "/history" : "/insert"}
            className="flex min-w-0 flex-col justify-between gap-2 border-r border-b border-line p-4 transition-colors dur-fast hover:bg-control/50 lg:border-b-0"
          >
            {todaySets > 0 ? (
              <Readout
                label={t("ANTRENAMENT", "TRAINING")}
                value={todaySets}
                unit={t("SERII", "SETS")}
                delta={displayedVolume > 0 ? `${formatThinInt(displayedVolume)} ${unit.toUpperCase()}` : undefined}
                deltaTone="neutral"
                size="l"
              />
            ) : (
              <div className="flex flex-col gap-1.5">
                <Eyebrow>{t("ANTRENAMENT", "TRAINING")}</Eyebrow>
                <span className="type-title text-text-2">{t("Pauză", "Rest day")}</span>
              </div>
            )}
          </Link>

          {/* 2. KCAL LEFT */}
          <Link
            href="/meals"
            className="flex min-w-0 flex-col justify-between gap-2 border-b border-line p-4 transition-colors dur-fast hover:bg-control/50 lg:border-r lg:border-b-0"
          >
            {kcalRemaining !== null ? (
              <Readout
                label={t("KCAL RĂMASE", "KCAL LEFT")}
                value={formatThinInt(Math.max(0, kcalRemaining))}
                delta={
                  kcalRemaining < 0
                    ? `+${formatThinInt(Math.abs(kcalRemaining))} ${t("PESTE", "OVER")}`
                    : `/ ${formatThinInt(targetKcal)}`
                }
                deltaTone={kcalRemaining < 0 ? "risk" : "neutral"}
                size="l"
              />
            ) : (
              <Readout
                label={t("CALORII AZI", "KCAL TODAY")}
                value={formatThinInt(todayKcal)}
                unit="KCAL"
                size="l"
              />
            )}
          </Link>

          {/* 3. STEPS (opens quick-log sheet) */}
          <button
            type="button"
            onClick={openStepsSheet}
            className="flex min-w-0 flex-col justify-between gap-2.5 border-r border-line p-4 text-left transition-colors dur-fast hover:bg-control/50"
          >
            <Readout
              label={t("PAȘI", "STEPS")}
              value={formatThinInt(displayedSteps)}
              size="l"
            />
            <ProgressBar
              value={displayedSteps}
              max={Math.max(1, stepsGoal)}
              target={stepsGoal}
              tone="ice"
              size="xs"
              label={t("Progres pași", "Steps progress")}
            />
          </button>

          {/* 4. BODY WT (opens quick-log sheet) */}
          <button
            type="button"
            onClick={openWeightSheet}
            className="flex min-w-0 flex-col justify-between gap-2 p-4 text-left transition-colors dur-fast hover:bg-control/50"
          >
            <Readout
              label={t("GREUTATE", "BODY WT")}
              value={weightFormatted}
              unit={displayedWeightKg !== null ? unit.toUpperCase() : undefined}
              delta={deltaDisplay}
              deltaTone="neutral"
              size="l"
            />
          </button>
        </div>
      </Card>

      {/* Steps Quick-Log Sheet */}
      <Sheet
        open={stepsSheetOpen}
        onClose={() => setStepsSheetOpen(false)}
        title={t("Pași zilnici", "Daily steps")}
        size="auto"
        footer={
          <>
            <Button variant="ghost" size="md" onClick={() => setStepsSheetOpen(false)}>
              {t("Anulează", "Cancel")}
            </Button>
            <Button variant="primary" size="md" loading={savingSteps} onClick={() => void handleSaveSteps()}>
              {t("Salvează", "Save")}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <NumberWell
            label={t("PAȘI AZI", "STEPS TODAY")}
            value={stepsDraft}
            onChange={setStepsDraft}
            step={500}
            min={0}
            max={200000}
            precision={0}
            size="lg"
            onSubmit={() => void handleSaveSteps()}
          />
          <NumberWell
            label={t("OBIECTIV ZILNIC", "DAILY GOAL")}
            value={goalDraft}
            onChange={setGoalDraft}
            step={500}
            min={1000}
            max={100000}
            precision={0}
            size="md"
          />
          {stepsMessage && <Message tone={stepsMessage.ok ? "accent" : "red"}>{stepsMessage.text}</Message>}
          <div className="flex justify-end">
            <TextLink href="/stats?mode=steps">{t("Vezi graficul pașilor", "View steps chart")}</TextLink>
          </div>
        </div>
      </Sheet>

      {/* Body Weight Quick-Log Sheet */}
      <Sheet
        open={weightSheetOpen}
        onClose={() => setWeightSheetOpen(false)}
        title={t("Greutate corporală", "Body weight")}
        size="auto"
        footer={
          <>
            <Button variant="ghost" size="md" onClick={() => setWeightSheetOpen(false)}>
              {t("Anulează", "Cancel")}
            </Button>
            <Button variant="primary" size="md" loading={weightPending} onClick={handleSaveWeight}>
              {t("Salvează", "Save")}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <NumberWell
            label={t("GREUTATE", "WEIGHT")}
            unit={unit.toUpperCase()}
            value={weightDraftUnit}
            onChange={setWeightDraftUnit}
            step={0.1}
            min={20}
            max={500}
            precision={2}
            size="lg"
            onSubmit={handleSaveWeight}
          />
          <Input
            label={t("DATA", "DATE")}
            type="date"
            value={weightDate}
            max={localDate()}
            onChange={(event) => void handleWeightDateChange(event.target.value)}
          />
          {weightMessage && <Message tone={weightMessage.ok ? "accent" : "red"}>{weightMessage.text}</Message>}
          <div className="flex justify-end">
            <TextLink href="/stats?mode=weight">{t("Vezi graficul greutății", "View weight chart")}</TextLink>
          </div>
        </div>
      </Sheet>
    </>
  );
}

export function DashboardNutritionMini({
  todayKcal,
  targetKcal,
  proteinG,
  targetProteinG,
  carbsG,
  targetCarbsG,
  fatG,
  targetFatG,
  mealsCount,
  hasActiveMealPlan,
}: {
  todayKcal: number;
  targetKcal: number;
  proteinG: number;
  targetProteinG: number;
  carbsG: number;
  targetCarbsG: number;
  fatG: number;
  targetFatG: number;
  mealsCount: number;
  hasActiveMealPlan: boolean;
}) {
  const { t } = useLanguage();

  // 270° arc gauge (Section 4.6)
  const size = 132;
  const stroke = 8;
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const arcLen = circumference * 0.75;
  const ratio = targetKcal > 0 ? Math.min(1, todayKcal / targetKcal) : 0;
  const overTarget = targetKcal > 0 && todayKcal > targetKcal;
  const fillLen = arcLen * ratio;

  return (
    <Card
      variant="plate"
      pad="lg"
      header={{
        title: t("Nutriție azi", "Nutrition today"),
        action: <TextLink href="/meals">{t("Deschide", "Open")}</TextLink>,
      }}
      footer={
        <>
          <Link href="/meals/insert" className={buttonClass({ variant: "secondary", size: "sm" })}>
            <Utensils className="size-4" strokeWidth={1.75} />
            <span>{t("Adaugă masă", "Add meal")}</span>
          </Link>
          {hasActiveMealPlan ? (
            <TextLink href="/meals/plan">{t("Plan activ", "Meal plan")}</TextLink>
          ) : (
            <Badge tone="neutral">
              {mealsCount} {t(mealsCount === 1 ? "MASĂ" : "MESE", mealsCount === 1 ? "MEAL" : "MEALS")}
            </Badge>
          )}
        </>
      }
    >
      <div className="flex flex-col items-center gap-5">
        <div className="relative flex size-32 items-center justify-center">
          <svg viewBox={`0 0 ${size} ${size}`} className="size-full rotate-135" aria-hidden="true">
            <circle
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke="var(--control)"
              strokeWidth={stroke}
              strokeDasharray={`${arcLen} ${circumference}`}
              strokeLinecap="butt"
            />
            <circle
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={overTarget ? "var(--gold)" : "var(--accent-text)"}
              strokeWidth={stroke}
              strokeDasharray={`${fillLen} ${circumference}`}
              strokeLinecap="butt"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="type-readout font-semibold text-text">{formatThinInt(todayKcal)}</span>
            <span className="type-micro-s text-text-3">
              {targetKcal > 0 ? `/ ${formatThinInt(targetKcal)} KCAL` : "KCAL"}
            </span>
          </div>
        </div>

        <div className="flex w-full flex-col gap-3">
          {[
            { label: t("PROTEINE", "PROTEIN"), val: proteinG, max: targetProteinG || 160, tone: "coral" as const },
            { label: t("CARBOHIDRAȚI", "CARBS"), val: carbsG, max: targetCarbsG || 220, tone: "ice" as const },
            { label: t("GRĂSIMI", "FAT"), val: fatG, max: targetFatG || 70, tone: "lilac" as const },
          ].map((macro) => (
            <div key={macro.label} className="flex flex-col gap-1">
              <div className="flex items-baseline justify-between gap-2">
                <span className="type-micro-s text-text-3">{macro.label}</span>
                <span className="type-readout-s text-text">
                  {macro.val}
                  <span className="text-text-3"> / {macro.max} G</span>
                </span>
              </div>
              <ProgressBar
                value={macro.val}
                max={macro.max}
                target={macro.max}
                tone={macro.tone}
                size="sm"
                label={macro.label}
              />
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
}

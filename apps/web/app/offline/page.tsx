"use client";

import Link from "next/link";
import { useMemo, useRef, useState, type FormEvent } from "react";
import { ChevronDown, Download, Dumbbell, Heart, Plus, RefreshCw, Save, Trash2 } from "lucide-react";
import { useUnits } from "@/app/components/units-provider";
import { RestTimerBar, RestTimerSettings, useRestTimer } from "@/app/components/rest-timer";
import { useLanguage } from "@/app/components/language-provider";
import { cardioName, exerciseName } from "@/lib/exercise-catalog";
import { CardioName, ExerciseName } from "@/app/components/exercise-name";
import { ExerciseGifButton } from "@/app/components/exercise-gif";
import { CardioRows, SetRows, SetTypeBadge } from "@/app/components/workout-parts";
import { PlateCalculatorButton, readSmallestPlatePairStep } from "@/app/components/plate-calculator";
import { SupersetBadge, SupersetBar } from "@/app/components/superset-bar";
import { advanceSuperset, type ActiveSuperset } from "@replog/shared";
import {
  Badge,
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
  buttonClass,
  cx,
} from "@/app/components/ui";
import { WorkoutLabel, workoutLabelText } from "@/app/components/workout-label";
import { WorkoutSummaryDialog } from "@/app/components/workout-summary-dialog";
import type { SummaryInput } from "@/lib/workout-summary";
import { isMeasurementDate, localDate, parseBodyWeight } from "@/lib/daily-metrics";
import { randomId } from "@/lib/random-id";
import { localizeOfflineMessage } from "@/lib/offline/messages";
import { displayOrdinals } from "@/lib/set-numbering";
import CheckinCard from "@/app/components/checkin-card";
import { baselinesFromWorkouts, draftPersonalRecords } from "@/lib/personal-record";
import { rejectedEntryExport } from "@/lib/offline/rejected";
import { draftHasEntries } from "@/lib/workout-draft";
import { saveOfflineMutation, useOffline } from "@/lib/offline/client";
import type {
  OfflineCardio,
  OfflineMutation,
  OfflinePayload,
  OfflineSet,
  OfflineSnapshot,
} from "@/lib/offline/types";
import { CARDIO_ACTIVITIES, EXERCISES, SET_TYPES, SPLITS } from "@/lib/workout-data";

type LocalSet = OfflineSet & { uiId: string };
type LocalCardio = OfflineCardio & { uiId: string };

function failureMessage(
  error: unknown,
  fallback: string,
  t: (ro: string, en: string) => string,
) {
  return error instanceof Error ? localizeOfflineMessage(error.message, t) : fallback;
}

export default function OfflinePage() {
  const { t, locale } = useLanguage();
  const {
    ready,
    ownerId,
    online,
    syncing,
    pending,
    error,
    errorKind,
    rejected,
    otherPending,
    snapshot,
    sync,
    forget,
    retryRejected,
    discardRejected,
  } = useOffline();
  const [actionError, setActionError] = useState<string | null>(null);
  const [forgetting, setForgetting] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const activeSnapshot = ownerId && snapshot?.ownerId === ownerId ? snapshot : null;

  async function retry() {
    setActionError(null);
    setRetrying(true);
    try {
      await sync();
    } catch (err) {
      setActionError(failureMessage(err, t("Sincronizarea a eșuat.", "Sync failed."), t));
    } finally {
      setRetrying(false);
    }
  }

  async function forgetData() {
    if (
      !window.confirm(
        t(
          rejected.length > 0
            ? "Ștergi datele offline de pe acest dispozitiv? Toate înregistrările nesincronizate vor fi pierdute, inclusiv cele respinse de server pe care nu le-ai exportat încă. Datele deja sincronizate rămân în cont."
            : "Ștergi datele offline de pe acest dispozitiv? Toate înregistrările nesincronizate vor fi pierdute. Datele deja sincronizate rămân în cont.",
          "Remove offline data from this device? All unsynced entries will be lost. Already synced data stays in your account.",
        ),
      )
    ) {
      return;
    }
    setActionError(null);
    setForgetting(true);
    try {
      await forget();
    } catch (err) {
      setActionError(failureMessage(err, t("Ștergerea locală a eșuat.", "Could not remove local data."), t));
    } finally {
      setForgetting(false);
    }
  }

  return (
    <Screen
      width="floor"
      back="/"
      eyebrow={
        ready
          ? online
            ? `${t("ONLINE", "ONLINE")} · ${pending} ${t("ÎN COADĂ", "QUEUED")}`
            : `${t("OFFLINE", "OFFLINE")} · ${pending} ${t("ÎN COADĂ", "QUEUED")}`
          : t("SE ÎNCARCĂ", "LOADING")
      }
      title={t("Spațiul offline", "Offline gym floor")}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={online ? "accent" : "gold"} dot>
            {!ready
              ? t("SE ÎNCARCĂ", "LOADING")
              : online
                ? pending > 0
                  ? `ONLINE · ${pending} ${t("ÎN COADĂ", "QUEUED")}`
                  : "ONLINE"
                : `OFFLINE · ${pending} ${t("ÎN COADĂ", "QUEUED")}`}
          </Badge>
          <Button
            variant="secondary"
            size="sm"
            icon={RefreshCw}
            loading={syncing || retrying}
            disabled={!ready || !online || forgetting}
            onClick={() => void retry()}
          >
            {error || actionError ? t("Reîncearcă", "Retry sync") : t("Sincronizează", "Sync")}
          </Button>
        </div>
      }
    >
      {/* Sync status notices */}
      {(error || actionError) && (
        <Message tone="red">
          {t("Sincronizarea necesită atenție:", "Sync needs attention:")}{" "}
          {actionError || (error && localizeOfflineMessage(error, t))}
        </Message>
      )}
      {errorKind === "session" && (
        <Message tone="gold">
          {t(
            "Sesiunea a expirat. Autentifică-te din nou — toate înregistrările offline rămân salvate local.",
            "Your session expired. Sign in again — all offline entries remain safely stored on this device.",
          )}
        </Message>
      )}
      {otherPending > 0 && (
        <Message tone="gold">
          {t(
            `${otherPending} înregistrări așteaptă sincronizarea pentru un alt cont pe acest dispozitiv.`,
            `${otherPending} entries on this device are waiting to sync for another account.`,
          )}
        </Message>
      )}

      {!ready ? (
        <p role="status" className="type-body-s py-8 text-center text-text-3">
          {t("Se deschide spațiul local…", "Opening local workspace…")}
        </p>
      ) : !ownerId ? (
        <Card variant="plate" pad="lg">
          <h2 className="type-title text-text">
            {t("Este necesară o primă conectare online", "An initial online sign-in is required")}
          </h2>
          <p className="type-body-s text-text-2">
            {t(
              "Conectează-te online și descarcă datele pentru acest dispozitiv înainte de a înregistra offline.",
              "Sign in online and download data for this device before logging offline.",
            )}
          </p>
          <div>
            <Link href="/login" prefetch={false} className={buttonClass({ variant: "primary", size: "lg" })}>
              {t("Conectare online", "Sign in online")}
            </Link>
          </div>
        </Card>
      ) : (
        <>
          <OwnerWorkspace key={ownerId} snapshot={activeSnapshot} disabled={forgetting} pendingCount={pending} online={online} />
          {rejected.length > 0 && (
            <RejectedEntries entries={rejected} onRetry={retryRejected} onDiscard={discardRejected} />
          )}
          <Card
            variant="rule"
            header={{
              title: t("Date pe acest dispozitiv", "Data on this device"),
              meta: activeSnapshot
                ? new Date(activeSnapshot.downloadedAt).toLocaleDateString(locale)
                : undefined,
            }}
          >
            <div className="flex flex-col gap-3 pt-4">
              <p className="type-body-s text-text-2">
                {t(
                  "Ștergerea datelor offline elimină și înregistrările nesincronizate de pe acest browser; nu șterge datele salvate online.",
                  "Removing offline data discards unsynced entries from this browser; data already saved online stays untouched.",
                )}
              </p>
              <div>
                <Button
                  variant="danger"
                  size="sm"
                  icon={Trash2}
                  disabled={forgetting || syncing || retrying}
                  onClick={() => void forgetData()}
                >
                  {forgetting ? t("Se șterge…", "Removing…") : t("Șterge datele offline", "Remove offline data")}
                </Button>
              </div>
            </div>
          </Card>
        </>
      )}
    </Screen>
  );
}

function RejectedEntries({
  entries,
  onRetry,
  onDiscard,
}: {
  entries: OfflineMutation[];
  onRetry: (id: string) => Promise<void>;
  onDiscard: (id: string) => Promise<void>;
}) {
  const { t, locale } = useLanguage();
  const [busy, setBusy] = useState<string | null>(null);

  function exportEntry(entry: OfflineMutation) {
    const { filename, json } = rejectedEntryExport(entry);
    const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function run(id: string, action: () => Promise<void>) {
    setBusy(id);
    try {
      await action();
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card
      variant="plate"
      pad="lg"
      header={{
        title: `${t("Înregistrări respinse", "Rejected entries")} (${entries.length})`,
        action: <Badge tone="red">{t("ATENȚIE", "ACTION")}</Badge>,
      }}
    >
      <ul className="flex flex-col border-t border-line">
        {entries.map((entry) => (
          <li key={entry.id} className="flex flex-col gap-2 border-b border-line py-3">
            <p className="type-body font-medium text-text">
              {entry.payload.kind === "workout"
                ? t("Antrenament", "Workout")
                : entry.payload.kind === "steps"
                  ? t("Pași", "Steps")
                  : t("Greutate", "Weight")}{" "}
              · <span className="num">{entry.payload.date}</span>
            </p>
            <p className="type-body-s text-text-2">
              {entry.rejected?.reason}{" "}
              {entry.rejected && <>({new Date(entry.rejected.at).toLocaleString(locale)})</>}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" icon={Download} onClick={() => exportEntry(entry)}>
                {t("Exportă", "Export")}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                loading={busy === entry.id}
                onClick={() => void run(entry.id, () => onRetry(entry.id))}
              >
                {t("Reîncearcă", "Retry")}
              </Button>
              <Button
                variant="danger"
                size="sm"
                icon={Trash2}
                twoStepConfirm
                disabled={busy === entry.id}
                onClick={() => void run(entry.id, () => onDiscard(entry.id))}
              >
                {t("Șterge", "Discard")}
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function OwnerWorkspace({
  snapshot,
  disabled,
  pendingCount,
  online,
}: {
  snapshot: OfflineSnapshot | null;
  disabled: boolean;
  pendingCount: number;
  online: boolean;
}) {
  const { t, locale } = useLanguage();
  const { format } = useUnits();

  return (
    <div className="flex flex-col gap-8">
      {/* Primary Gym Floor Workout Logger matching /insert layout */}
      <WorkoutForm disabled={disabled} pendingCount={pendingCount} online={online} />

      {/* Daily offline metrics */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <MetricForm kind="steps" snapshot={snapshot} disabled={disabled} />
        <MetricForm kind="weight" snapshot={snapshot} disabled={disabled} />
      </div>

      <CheckinCard chartLink={false} />

      {/* Downloaded 90-day local history */}
      <Card
        variant="rule"
        header={{
          title: t("Istoric descărcat · 90 zile", "Downloaded history · 90 days"),
          meta: snapshot ? `${snapshot.workouts.length}` : "0",
        }}
      >
        <div className="flex flex-col gap-3 pt-4">
          {!snapshot ? (
            <p className="type-body-s text-text-3">
              {t(
                "Istoricul nu a fost descărcat încă. Revino online și apasă Sincronizează.",
                "History has not been downloaded yet. Reconnect and tap Sync.",
              )}
            </p>
          ) : !snapshot.workouts.length ? (
            <p className="type-body-s text-text-3">
              {t("Nu există antrenamente în această perioadă.", "No workouts in this period.")}
            </p>
          ) : (
            <div className="flex flex-col border-t border-line">
              {snapshot.workouts.map((workout) => (
                <details key={workout.id} className="border-b border-line py-3">
                  <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="type-readout-s text-text">
                        {new Date(`${workout.performed_on}T00:00:00`).toLocaleDateString(locale, {
                          day: "numeric",
                          month: "short",
                        })}
                      </span>
                      <span className="type-body font-medium text-text">
                        {workout.workout_mode === "cardio" ? "Cardio" : <WorkoutLabel value={workout.split} />}
                      </span>
                      {workout.pending && <Badge tone="gold">{t("NESINCRONIZAT", "QUEUED")}</Badge>}
                    </div>
                    <span className="type-micro text-text-3">
                      {workout.workout_sets.length} {t("SERII", "SETS")}
                    </span>
                  </summary>
                  <div className="mt-3 flex flex-col border-t border-line pt-2">
                    {workout.workout_sets.map((set, setIndex) => (
                      <div
                        key={set.id}
                        className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-2 last:border-0"
                      >
                        <div className="flex min-w-0 flex-col gap-0.5">
                          <span className="type-body-s font-medium text-text">
                            <ExerciseName id={set.exercise} />
                          </span>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="type-micro-s text-text-3">
                              #{displayOrdinals(workout.workout_sets.map((x) => ({ exercise: x.exercise, order: x.set_number })))[setIndex]}
                            </span>
                            <SupersetBadge group={set.superset_group} order={set.superset_order} />
                            <SetTypeBadge type={set.set_type} />
                          </div>
                        </div>
                        <span className="type-readout-s text-text">
                          {format(set.weight)} × {set.reps}
                        </span>
                      </div>
                    ))}
                    {workout.cardio_sessions.map((entry) => (
                      <div
                        key={entry.id}
                        className="flex items-center justify-between gap-2 border-b border-line py-2 last:border-0"
                      >
                        <span className="type-body-s font-medium text-text">
                          <CardioName id={entry.activity} />
                        </span>
                        <span className="type-readout-s text-ice">{entry.duration_min} min</span>
                      </div>
                    ))}
                  </div>
                </details>
              ))}
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}

function MetricForm({
  kind,
  snapshot,
  disabled,
}: {
  kind: "steps" | "weight";
  snapshot: OfflineSnapshot | null;
  disabled: boolean;
}) {
  const { t } = useLanguage();
  const { unit, toUnit, toKg } = useUnits();
  const { ownerId } = useOffline();
  const [date, setDate] = useState(localDate);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const existing =
    kind === "steps"
      ? snapshot?.steps.find((entry) => entry.date === date)?.steps
      : snapshot?.weights.find((entry) => entry.date === date)?.weight_kg;
  const valueStr =
    draft[date] ?? (existing === undefined ? "" : String(kind === "weight" ? toUnit(existing) : existing));
  const title = kind === "steps" ? t("Pași", "Steps") : t("Greutate corporală", "Body weight");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingRef.current) return;
    setError(null);
    setSaved(false);
    if (!isMeasurementDate(date)) {
      setError(t("Alege o dată validă.", "Choose a valid date."));
      return;
    }
    const number = kind === "steps" ? Number(valueStr) : parseBodyWeight(valueStr);
    if (
      !valueStr.trim() ||
      number === null ||
      !Number.isFinite(number) ||
      (kind === "steps" && (!Number.isSafeInteger(number) || number < 0 || number > 2147483647))
    ) {
      setError(
        kind === "steps"
          ? t("Introdu un număr întreg de pași.", "Enter a whole number of steps.")
          : t(`Introdu o greutate validă în ${unit}.`, `Enter a valid weight in ${unit}.`),
      );
      return;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      if (!ownerId) throw new Error(t("Contul s-a schimbat.", "Account changed."));
      await saveOfflineMutation(
        kind === "steps" ? { kind, date, steps: number } : { kind, date, weightKg: toKg(number) },
        ownerId,
      );
      setSaved(true);
    } catch (err) {
      setError(failureMessage(err, t("Salvarea a eșuat.", "Save failed."), t));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <Card variant="plate" pad="md" header={{ title }}>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <NumberWell
          label={kind === "steps" ? t("PAȘI", "STEPS") : t("GREUTATE", "WEIGHT")}
          unit={kind === "weight" ? unit.toUpperCase() : undefined}
          value={Number(valueStr) || 0}
          onChange={(next) => {
            setDraft((cur) => ({ ...cur, [date]: next > 0 ? String(next) : "" }));
            setSaved(false);
          }}
          step={kind === "steps" ? 500 : 0.1}
          min={0}
          max={kind === "steps" ? 200000 : 500}
          precision={kind === "steps" ? 0 : 2}
          size="md"
          disabled={disabled || saving}
        />
        <Input
          label={t("DATA", "DATE")}
          type="date"
          required
          max={localDate()}
          value={date}
          disabled={disabled || saving}
          onChange={(event) => {
            setDate(event.target.value);
            setSaved(false);
            setError(null);
          }}
        />
        <Button type="submit" variant="secondary" size="md" block loading={saving} disabled={disabled}>
          {t("Salvează local", "Save locally")}
        </Button>
        {error && <Message tone="red">{error}</Message>}
        {saved && <Message tone="accent">{t("Salvat în coada locală.", "Queued on device.")}</Message>}
      </form>
    </Card>
  );
}

function WorkoutForm({
  disabled,
  pendingCount,
  online,
}: {
  disabled: boolean;
  pendingCount: number;
  online: boolean;
}) {
  const { ownerId, snapshot } = useOffline();
  const { t, language } = useLanguage();
  const { unit, toUnit, toKg } = useUnits();
  const restTimer = useRestTimer();
  const [date, setDate] = useState(localDate);
  const [mode, setMode] = useState<"strength" | "cardio">("strength");
  const [split, setSplit] = useState<string>(SPLITS[0]);
  const [exercise, setExercise] = useState(EXERCISES[0]);
  const [activeSuperset, setActiveSuperset] = useState<ActiveSuperset | null>(null);
  const [setType, setSetType] = useState<string>("Working Set");
  const [reps, setReps] = useState("");
  const [weight, setWeight] = useState("");
  const [rir, setRir] = useState("");
  const [notes, setNotes] = useState("");
  const [activity, setActivity] = useState(CARDIO_ACTIVITIES[0]);
  const [duration, setDuration] = useState("");
  const [sets, setSets] = useState<LocalSet[]>([]);
  const [cardio, setCardio] = useState<LocalCardio[]>([]);
  const [moreOpen, setMoreOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [finished, setFinished] = useState<SummaryInput | null>(null);

  const records = useMemo(() => {
    const draft = sets.map((set) => ({
      id: set.uiId,
      exercise: set.exercise,
      weight: set.weight,
      reps: set.reps,
      setType: set.setType,
    }));
    const baselines = baselinesFromWorkouts(
      snapshot?.workouts ?? [],
      [...new Set(draft.map((set) => set.exercise))],
    );
    return draftPersonalRecords(draft, baselines);
  }, [sets, snapshot]);

  const ordinals = displayOrdinals(
    sets.map((set, index) => ({ exercise: set.exercise, order: index })),
  );

  const hasDraft = useMemo(() => {
    try {
      return ownerId ? draftHasEntries(localStorage.getItem(`workout_draft_v1_${ownerId}`)) : false;
    } catch {
      return false;
    }
  }, [ownerId]);

  function addEntry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSaved(false);
    if (mode === "strength") {
      const r = Number(reps);
      const w = weight.trim() === "" ? 0 : Number(weight);
      const reserve = rir.trim() === "" ? null : Number(rir);
      if (
        !reps.trim() ||
        !Number.isSafeInteger(r) ||
        r < 1 ||
        r > 100000 ||
        !Number.isFinite(w) ||
        w < 0 ||
        toKg(w) > 10000 ||
        (reserve !== null && (!Number.isSafeInteger(reserve) || reserve < 0 || reserve > 5))
      ) {
        setError(
          t(
            "Repetările trebuie să fie pozitive, greutatea între 0 și 10000, iar RIR între 0 și 5.",
            "Reps must be positive whole numbers, weight between 0 and 10000, and RIR between 0 and 5.",
          ),
        );
        return;
      }
      const ssStep =
        activeSuperset && activeSuperset.exercises.includes(exercise)
          ? advanceSuperset(activeSuperset, exercise)
          : null;
      setSets((current) => [
        ...current,
        {
          uiId: randomId(),
          split,
          exercise,
          setNumber: current.length + 1,
          reps: r,
          weight: toKg(w),
          rir: reserve,
          setType,
          notes,
          supersetGroup: ssStep ? activeSuperset!.group : null,
          supersetOrder: ssStep ? ssStep.loggedOrder : null,
        },
      ]);
      if (ssStep) {
        setActiveSuperset(ssStep.next);
        setExercise(ssStep.nextExercise);
        if (ssStep.shouldStartRest) restTimer.start();
      } else {
        restTimer.start();
      }
      setReps("");
    } else {
      const minutes = Number(duration);
      if (!duration.trim() || !Number.isSafeInteger(minutes) || minutes < 1 || minutes > 1440) {
        setError(
          t(
            "Durata trebuie să fie un număr întreg de minute, între 1 și 1440.",
            "Duration must be a whole number of minutes between 1 and 1440.",
          ),
        );
        return;
      }
      setCardio((current) => [...current, { uiId: randomId(), activity, durationMin: minutes }]);
      setDuration("");
    }
  }

  async function save() {
    if (savingRef.current) return;
    setError(null);
    setSaved(false);
    if (!isMeasurementDate(date)) {
      setError(t("Alege o dată validă.", "Choose a valid date."));
      return;
    }
    if (mode === "strength" ? !sets.length : !cardio.length) {
      setError(
        t(
          "Adaugă cel puțin un set sau o activitate înainte de salvare.",
          "Add at least one set or activity before saving.",
        ),
      );
      return;
    }
    const payload: OfflinePayload = {
      kind: "workout",
      date,
      mode,
      split: mode === "strength" ? sets[0].split : "CARDIO",
      sets:
        mode === "strength"
          ? sets.map((set, index) => ({
              split: set.split,
              exercise: set.exercise,
              reps: set.reps,
              weight: set.weight,
              rir: set.rir,
              setType: set.setType,
              notes: set.notes,
              setNumber: index + 1,
              supersetGroup: set.supersetGroup ?? null,
              supersetOrder: set.supersetOrder ?? null,
            }))
          : [],
      cardio:
        mode === "cardio"
          ? cardio.map(({ activity: act, durationMin }) => ({ activity: act, durationMin }))
          : [],
    };
    savingRef.current = true;
    setSaving(true);
    try {
      if (!ownerId) throw new Error(t("Contul s-a schimbat.", "Account changed."));
      await saveOfflineMutation(payload, ownerId);
      const summary: SummaryInput = {
        date,
        mode,
        title: mode === "strength" ? workoutLabelText(sets[0].split, t) : "Cardio",
        durationSec: null,
        sets:
          mode === "strength"
            ? sets.map((set) => ({
                id: set.uiId,
                exercise: set.exercise,
                weight: set.weight,
                reps: set.reps,
                setType: set.setType,
              }))
            : [],
        cardio:
          mode === "cardio"
            ? cardio.map(({ activity: act, durationMin }) => ({ activity: act, durationMin }))
            : [],
        recordIds: records,
      };
      if (mode === "strength") {
        setSets([]);
        setActiveSuperset(null);
        setReps("");
        setWeight("");
        setRir("");
        setNotes("");
      } else {
        setCardio([]);
        setDuration("");
      }
      setSaved(true);
      setFinished(summary);
    } catch (err) {
      setError(
        failureMessage(
          err,
          t("Salvarea a eșuat. Antrenamentul a fost păstrat.", "Save failed. Your workout was kept."),
          t,
        ),
      );
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  const totalVolumeKg = sets.reduce((sum, s) => sum + (s.weight > 0 ? s.weight * s.reps : 0), 0);
  const totalVolumeUnit = Math.round(toUnit(totalVolumeKg));
  const distinctEx = new Set(sets.map((s) => s.exercise)).size;
  const weightStep = readSmallestPlatePairStep(unit);
  const queuedSetsTotal = sets.length + pendingCount;

  const supersetAdvanceHint = (() => {
    if (!activeSuperset || activeSuperset.exercises.length < 2) return null;
    const currIdx = activeSuperset.cursor;
    const nextIdx = (currIdx + 1) % activeSuperset.exercises.length;
    return `${activeSuperset.group}${currIdx + 1} → ${activeSuperset.group}${nextIdx + 1}`;
  })();

  return (
    <section className="flex flex-col gap-5">
      {hasDraft && (
        <Message tone="gold">
          {t(
            "Ai o ciornă nesalvată în /insert. O regăsești acolo când revii online.",
            "You have an unsaved draft on /insert. You will find it there when back online.",
          )}
        </Message>
      )}

      {/* Telemetry strip matching /insert */}
      <Card variant="well" pad="none">
        <div className="grid grid-cols-2 divide-y divide-line sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          <div className="border-r border-line px-3 py-2.5 sm:border-r-0">
            <Readout
              label={t("VOLUM", "VOLUME")}
              value={totalVolumeUnit.toString().replace(/\B(?=(\d{3})+(?!\d))/g, "\u202F")}
              unit={unit.toUpperCase()}
              size="m"
            />
          </div>
          <div className="px-3 py-2.5">
            <Readout label={t("SERII", "SETS")} value={sets.length} size="m" />
          </div>
          <div className="border-r border-line px-3 py-2.5 sm:border-r-0">
            <Readout label="PR" value={records.size} tone={records.size > 0 ? "accent" : undefined} size="m" />
          </div>
          <div className="px-3 py-2.5">
            <Readout label="EX" value={distinctEx} size="m" />
          </div>
        </div>
      </Card>

      <fieldset
        disabled={disabled || saving}
        className="grid min-w-0 grid-cols-1 gap-6 disabled:opacity-60 lg:grid-cols-12 lg:items-start lg:gap-8"
      >
        <div className="flex min-w-0 flex-col gap-5 lg:col-span-7">
          <Segmented
            size="md"
            fit="equal"
            label={t("Tip de antrenament", "Workout mode")}
            value={mode}
            onChange={(next) => {
              setMode(next);
              setSaved(false);
              setError(null);
            }}
            options={[
              { value: "strength", label: t("Forță", "Strength"), icon: Dumbbell },
              { value: "cardio", label: "Cardio", icon: Heart },
            ]}
          />

          <form onSubmit={addEntry} className="flex flex-col gap-5">
            {mode === "strength" ? (
              <>
                <SupersetBar
                  active={activeSuperset}
                  currentExercise={exercise}
                  existingSets={sets}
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

                <Card variant="plate" pad="md">
                  <Field label={t("EXERCIȚIU", "EXERCISE")}>
                    <Select
                      searchable
                      title={t("Exercițiu", "Exercise")}
                      value={exercise}
                      onChange={setExercise}
                      options={EXERCISES.map((item) => ({ value: item, label: exerciseName(item, language) }))}
                    />
                  </Field>
                </Card>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <NumberWell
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
                    label={t("REPETĂRI", "REPS")}
                    value={Number(reps) || 0}
                    onChange={(next) => setReps(next > 0 ? String(Math.round(next)) : "")}
                    step={1}
                    min={0}
                    max={100000}
                    precision={0}
                    size="lg"
                  />
                </div>

                <Button type="submit" variant="primary" size="xl" block>
                  <span className="flex flex-col items-center leading-tight">
                    <span>{t("Salvează seria", "Log set")}</span>
                    {supersetAdvanceHint && (
                      <span className="type-micro text-accent-ink/80">{supersetAdvanceHint}</span>
                    )}
                  </span>
                </Button>

                <div className="border-t border-line pt-2">
                  <button
                    type="button"
                    aria-expanded={moreOpen}
                    onClick={() => setMoreOpen((v) => !v)}
                    className="flex min-h-12 w-full items-center justify-between gap-2 text-left text-text-2 transition-colors dur-fast hover:text-text"
                  >
                    <span className="type-micro">
                      {t("OPȚIUNI SET · DATĂ / SPLIT / RIR / PAUZĂ", "SET OPTIONS · DATE / SPLIT / RIR / REST")}
                    </span>
                    <ChevronDown
                      className={cx("size-4 shrink-0 transition-transform dur-slow", moreOpen && "rotate-180")}
                      strokeWidth={1.75}
                    />
                  </button>
                  {moreOpen && (
                    <Card variant="plate" pad="md" className="mt-2 gap-4">
                      <Input
                        label={t("DATA ANTRENAMENTULUI", "WORKOUT DATE")}
                        type="date"
                        tall
                        required
                        max={localDate()}
                        value={date}
                        onChange={(event) => {
                          setDate(event.target.value);
                          setSaved(false);
                        }}
                      />
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <Field label={t("SPLIT", "SPLIT")}>
                          <Select
                            title={t("Split", "Split")}
                            value={split}
                            onChange={setSplit}
                            options={SPLITS.map((item) => ({ value: item, label: workoutLabelText(item, t) }))}
                          />
                        </Field>
                        <Field label={t("TIP SET", "SET TYPE")}>
                          <Select
                            title={t("Tip set", "Set type")}
                            value={setType}
                            onChange={setSetType}
                            options={SET_TYPES.map((item) => ({ value: item, label: workoutLabelText(item, t) }))}
                          />
                        </Field>
                      </div>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <NumberWell
                          label="RIR"
                          value={rir === "" ? 0 : Number(rir)}
                          onChange={(next) => setRir(next >= 0 ? String(Math.round(next)) : "")}
                          step={1}
                          min={0}
                          max={5}
                          precision={0}
                          size="md"
                        />
                        <Input
                          label={t("NOTIȚE", "NOTES")}
                          tall
                          maxLength={99}
                          value={notes}
                          onChange={(event) => setNotes(event.target.value)}
                          placeholder={t("Ex: Scaunul la 3...", "E.g. Seat at 3...")}
                        />
                      </div>
                      <RestTimerSettings timer={restTimer} />
                    </Card>
                  )}
                </div>
              </>
            ) : (
              <>
                <Card variant="plate" pad="md" className="gap-4">
                  <Field label={t("ACTIVITATE", "ACTIVITY")}>
                    <div className="flex items-center gap-2">
                      <div className="min-w-0 flex-1">
                        <Select
                          title={t("Activitate", "Activity")}
                          value={activity}
                          onChange={setActivity}
                          options={CARDIO_ACTIVITIES.map((item) => ({
                            value: item,
                            label: cardioName(item, language),
                          }))}
                        />
                      </div>
                      {activity && <ExerciseGifButton exercise={activity} />}
                    </div>
                  </Field>
                  <NumberWell
                    label={t("DURATĂ", "DURATION")}
                    unit="MIN"
                    value={Number(duration) || 0}
                    onChange={(next) => setDuration(next > 0 ? String(Math.round(next)) : "")}
                    step={5}
                    min={0}
                    max={1440}
                    precision={0}
                    size="lg"
                  />
                </Card>
                <Button type="submit" variant="primary" size="xl" block icon={Plus}>
                  {t("Adaugă activitatea", "Add activity")}
                </Button>
              </>
            )}
          </form>
        </div>

        {/* Right 5 cols: Offline session header badge + Session log + Save workout */}
        <div className="flex min-w-0 flex-col gap-5 lg:sticky lg:top-6 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <Eyebrow>{t("JURNAL OFFLINE", "OFFLINE SESSION LOG")}</Eyebrow>
            {!online && (
              <Badge tone="gold">
                OFFLINE · {queuedSetsTotal} {t("SERII", "SETS")}
              </Badge>
            )}
          </div>

          {mode === "strength" ? (
            <SetRows
              rows={sets.map((set, index) => ({
                key: set.uiId,
                ordinal: ordinals[index],
                exercise: set.exercise,
                weightKg: set.weight,
                reps: set.reps,
                rir: set.rir,
                setType: set.setType,
                notes: set.notes,
                record: records.has(set.uiId),
                supersetGroup: set.supersetGroup,
                supersetOrder: set.supersetOrder,
              }))}
              onRemove={(key) => {
                setSets((current) => current.filter((entry) => entry.uiId !== key));
                setSaved(false);
              }}
              empty={t("Nicio serie adăugată încă.", "No sets added yet.")}
            />
          ) : (
            <CardioRows
              rows={cardio.map((entry) => ({
                key: entry.uiId,
                activity: entry.activity,
                durationMin: entry.durationMin,
              }))}
              onRemove={(key) => {
                setCardio((current) => current.filter((item) => item.uiId !== key));
                setSaved(false);
              }}
              empty={t("Nicio activitate încă.", "No activities yet.")}
            />
          )}

          {error && <Message tone="red">{error}</Message>}
          {saved && (
            <Message tone="accent">
              {t(
                "Antrenament salvat pe dispozitiv și pus în coada de sincronizare.",
                "Workout saved locally and queued for sync.",
              )}
            </Message>
          )}

          <Button
            type="button"
            variant="secondary"
            size="lg"
            block
            icon={Save}
            loading={saving}
            disabled={mode === "strength" ? !sets.length : !cardio.length}
            onClick={() => void save()}
          >
            {t("Finalizează și pune în coadă", "Finish & queue workout")}
          </Button>
        </div>
      </fieldset>

      <RestTimerBar timer={restTimer} nextLabel={exercise} />
      {finished && <WorkoutSummaryDialog input={finished} onClose={() => setFinished(null)} />}
    </section>
  );
}

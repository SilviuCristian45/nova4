"use client";

// Instrument Daily Readiness Check-in (Section 4.2):
// Card variant="rule" titled "Readiness" / "Pregătire" with Readout m score right.
// Preserves 100% identical backend/offline payload contract (scores 1..10, waterLiters 0..25, optional note).

import { useEffect, useState, useSyncExternalStore, useTransition } from "react";
import { getDailyCheckin, saveDailyCheckin } from "@/app/checkin/actions";
import {
  CHECKIN_NOTE_MAX,
  CHECKIN_WATER_MAX,
  emptyCheckin,
  hasCheckinContent,
  parseCheckin,
  type CheckinValues,
} from "@/lib/checkin";
import { isMeasurementDate, localDate } from "@/lib/daily-metrics";
import { saveOfflineMutation, useOffline } from "@/lib/offline/client";
import { readOfflineDatabase } from "@/lib/offline/store";
import { useLanguage } from "./language-provider";
import {
  Button,
  Card,
  Input,
  Message,
  NumberWell,
  Readout,
  Segmented,
  TextLink,
} from "./ui";

const subscribeToDate = () => () => {};
const serverDate = () => "";

type ScoreField = "energy" | "satiety" | "sleep" | "fatigue" | "soreness" | "stress";

const SCORE_OPTIONS = Array.from({ length: 10 }, (_, idx) => {
  const num = String(idx + 1);
  return { value: num, label: num };
});

export default function CheckinCard({ chartLink = true }: { chartLink?: boolean }) {
  const today = useSyncExternalStore(subscribeToDate, localDate, serverDate);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const date = selectedDate ?? today;

  if (!date) return null;
  return (
    <CheckinRuleSection
      key={date}
      date={date}
      today={today}
      onDateChange={setSelectedDate}
      chartLink={chartLink}
    />
  );
}

function computeReadinessSummary(values: CheckinValues): number | null {
  // Positive factors (energy, satiety, sleep) plus inverted strain (11 - fatigue/soreness/stress) -> 1..10 mean.
  const positive = [values.energy, values.satiety, values.sleep].filter((v): v is number => v !== null);
  const strain = [values.fatigue, values.soreness, values.stress]
    .filter((v): v is number => v !== null)
    .map((v) => 11 - v);
  const all = [...positive, ...strain];
  if (all.length === 0) return null;
  const mean = all.reduce((sum, n) => sum + n, 0) / all.length;
  return Math.round(mean * 10) / 10;
}

function CheckinRuleSection({
  date,
  today,
  onDateChange,
  chartLink,
}: {
  date: string;
  today: string;
  onDateChange: (date: string) => void;
  chartLink: boolean;
}) {
  const { t, language } = useLanguage();
  const { ownerId } = useOffline();
  const [values, setValues] = useState<CheckinValues>(emptyCheckin);
  const [saved, setSaved] = useState<CheckinValues | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);
  const [retry, setRetry] = useState(0);
  const [pending, startTransition] = useTransition();

  function errorText(code: string) {
    switch (code) {
      case "unauthorized":
        return t("Sesiune expirată. Autentifică-te din nou.", "Session expired. Please sign in again.");
      case "invalid-date":
        return t("Alege o dată validă, cel târziu azi.", "Choose a valid date no later than today.");
      case "invalid-checkin":
        return t(
          `Alege cel puțin un scor (1–10), cantitatea de apă (0–${CHECKIN_WATER_MAX} L) sau o notiță (max ${CHECKIN_NOTE_MAX} caractere).`,
          `Pick at least one score (1–10), water intake (0–${CHECKIN_WATER_MAX} L), or a note (up to ${CHECKIN_NOTE_MAX} characters).`,
        );
      case "setup":
        return t("Check-in-ul necesită migrarea bazei de date.", "Check-ins require the database migration.");
      default:
        return t("Nu am putut salva sau încărca check-in-ul. Reîncearcă.", "Unable to save or load your check-in. Please retry.");
    }
  }

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        let found: CheckinValues | null;
        if (ownerId) {
          const state = await readOfflineDatabase();
          if (state.activeOwner !== ownerId) throw new Error("Account changed.");
          const entry = state.accounts[ownerId]?.snapshot.checkins?.find((row) => row.date === date);
          found = entry ? { ...emptyCheckin(), ...entry, note: entry.note ?? "" } : null;
        } else {
          const result = await getDailyCheckin(date);
          if (!result.success) {
            if (!cancelled) {
              setError(result.error);
              setLoadFailed(true);
            }
            return;
          }
          found = result.checkin;
        }
        if (cancelled) return;
        setSaved(found);
        setValues(found ?? emptyCheckin());
      } catch {
        if (!cancelled) {
          setError("storage");
          setLoadFailed(true);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [date, ownerId, retry]);

  const same = (a: CheckinValues | null, b: CheckinValues) =>
    a !== null &&
    a.energy === b.energy &&
    a.satiety === b.satiety &&
    a.sleep === b.sleep &&
    a.waterLiters === b.waterLiters &&
    a.fatigue === b.fatigue &&
    a.soreness === b.soreness &&
    a.stress === b.stress &&
    a.note === b.note.trim();

  const changed = hasCheckinContent(values) && !same(saved, values);
  const disabled = pending || loading || loadFailed;

  function toggleScore(field: ScoreField, raw: string) {
    if (disabled) return;
    const numeric = Number(raw);
    setValues((current) => ({
      ...current,
      [field]: current[field] === numeric ? null : numeric,
    }));
    setJustSaved(false);
    setError(null);
  }

  function submit() {
    setError(null);
    setJustSaved(false);
    const parsed = parseCheckin({
      ...values,
      waterLiters: values.waterLiters === null ? "" : String(values.waterLiters),
    });
    if (!parsed) {
      setError("invalid-checkin");
      return;
    }
    startTransition(async () => {
      try {
        if (ownerId) {
          await saveOfflineMutation({ kind: "checkin", date, ...parsed }, ownerId);
        } else {
          const formData = new FormData();
          formData.set("date", date);
          for (const field of ["energy", "satiety", "sleep", "fatigue", "soreness", "stress"] as const) {
            formData.set(field, parsed[field] === null ? "" : String(parsed[field]));
          }
          formData.set("waterLiters", parsed.waterLiters === null ? "" : String(parsed.waterLiters));
          formData.set("note", parsed.note);
          const result = await saveDailyCheckin(formData);
          if (!result.success) {
            setError(result.error);
            return;
          }
        }
        setSaved(parsed);
        setValues(parsed);
        setJustSaved(true);
      } catch {
        setError("storage");
      }
    });
  }

  const readinessScore = computeReadinessSummary(values);
  const formattedScore =
    readinessScore !== null
      ? language === "ro"
        ? readinessScore.toFixed(1).replace(".", ",")
        : readinessScore.toFixed(1)
      : "—";

  const rows: Array<{ field: ScoreField; labelRo: string; labelEn: string }> = [
    { field: "energy", labelRo: "Energie", labelEn: "Energy" },
    { field: "satiety", labelRo: "Sațietate", labelEn: "Satiety" },
    { field: "sleep", labelRo: "Somn", labelEn: "Sleep" },
    { field: "fatigue", labelRo: "Oboseală", labelEn: "Fatigue" },
    { field: "soreness", labelRo: "Febră musculară", labelEn: "Soreness" },
    { field: "stress", labelRo: "Stres", labelEn: "Stress" },
  ];

  return (
    <Card
      variant="rule"
      aria-labelledby="readiness-heading"
      header={{
        title: (
          <span id="readiness-heading">{t("Pregătire zilnică", "Readiness")}</span>
        ),
        meta: date === today ? t("AZI", "TODAY") : date,
        action: (
          <div className="flex items-center gap-3">
            <Readout
              value={formattedScore}
              unit={readinessScore !== null ? "/ 10" : undefined}
              size="m"
            />
            {chartLink && <TextLink href="/stats?mode=checkin">{t("Grafic", "Chart")}</TextLink>}
          </div>
        ),
      }}
    >
      <div className="flex flex-col gap-3.5 pt-4">
        {/* 6 LED rating rows (1..10 preserving exact backend payload) */}
        {rows.map((row) => {
          const val = values[row.field];
          return (
            <div
              key={row.field}
              className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4"
            >
              <div className="flex min-w-36 shrink-0 items-baseline justify-between gap-2">
                <span className="type-body text-text">{t(row.labelRo, row.labelEn)}</span>
                <span className="type-micro text-text-3 sm:hidden">
                  {val === null ? "—" : `${val}/10`}
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <Segmented
                  variant="led"
                  label={t(row.labelRo, row.labelEn)}
                  value={val === null ? "" : String(val)}
                  onChange={(next) => toggleScore(row.field, next)}
                  options={SCORE_OPTIONS}
                />
              </div>
            </div>
          );
        })}

        {/* 7th row: Water liters */}
        <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-center sm:gap-4">
          <span className="type-body min-w-36 shrink-0 text-text">{t("Apă", "Water")}</span>
          <div className="min-w-0 flex-1">
            <NumberWell
              label={t("HIDRATARE", "HYDRATION")}
              unit="L"
              value={values.waterLiters ?? 0}
              onChange={(next) => {
                setValues((cur) => ({ ...cur, waterLiters: next > 0 ? next : null }));
                setJustSaved(false);
                setError(null);
              }}
              step={0.25}
              min={0}
              max={CHECKIN_WATER_MAX}
              precision={2}
              size="md"
              disabled={disabled}
            />
          </div>
        </div>

        {/* Date + optional note + Save control (secondary so dashboard keeps 1 lime primary) */}
        <div className="grid grid-cols-1 gap-3 border-t border-line pt-4 sm:grid-cols-12 sm:items-end">
          <div className="sm:col-span-4">
            <Input
              label={t("DATA", "DATE")}
              type="date"
              value={date}
              max={today || undefined}
              disabled={pending}
              onChange={(event) => {
                const next = event.target.value;
                if (isMeasurementDate(next)) onDateChange(next);
              }}
            />
          </div>
          <div className="sm:col-span-5">
            <Input
              label={t("NOTIȚĂ OPȚIONALĂ", "OPTIONAL NOTE")}
              value={values.note}
              maxLength={CHECKIN_NOTE_MAX}
              disabled={disabled}
              placeholder={t("ex. somn bun, energie ridicată", "e.g. solid sleep, high energy")}
              onChange={(event) => {
                setValues((cur) => ({ ...cur, note: event.target.value }));
                setJustSaved(false);
                setError(null);
              }}
            />
          </div>
          <div className="sm:col-span-3">
            <Button
              variant="secondary"
              size="md"
              block
              loading={pending}
              disabled={disabled || !changed}
              onClick={submit}
            >
              {t("Salvează", "Save")}
            </Button>
          </div>
        </div>

        {justSaved && (
          <Message tone="accent">
            {ownerId
              ? t("Salvat local; sincronizare în așteptare.", "Saved locally; pending sync.")
              : t("Check-in-ul a fost salvat.", "Readiness saved.")}
          </Message>
        )}

        {error && (
          <Message
            tone="red"
            action={
              loadFailed ? (
                <Button variant="ghost" size="sm" onClick={() => setRetry((n) => n + 1)}>
                  {t("Reîncearcă", "Retry")}
                </Button>
              ) : undefined
            }
          >
            {errorText(error)}
          </Message>
        )}
      </div>
    </Card>
  );
}

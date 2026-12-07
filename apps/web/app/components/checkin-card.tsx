"use client";

import { useEffect, useState, useSyncExternalStore, useTransition } from "react";
import { ChevronDown, Droplets, Loader2, X } from "lucide-react";
import { getDailyCheckin, saveDailyCheckin } from "@/app/checkin/actions";
import {
  CHECKIN_NOTE_MAX,
  CHECKIN_WATER_MAX,
  emptyCheckin,
  hasCheckinContent,
  parseCheckin,
  parseWaterLiters,
  type CheckinValues,
} from "@/lib/checkin";
import { isMeasurementDate, localDate } from "@/lib/daily-metrics";
import { saveOfflineMutation, useOffline } from "@/lib/offline/client";
import { readOfflineDatabase } from "@/lib/offline/store";
import { useLanguage } from "./language-provider";
import { Card, Eyebrow, TextLink, buttonClass, cx, inputClass } from "./ui";

const subscribeToDate = () => () => {};
const serverDate = () => "";

type ScoreField = "energy" | "satiety" | "sleep" | "fatigue" | "soreness" | "stress";

// Ten tap targets, 1 to 10. Tapping the chosen one again clears the answer (every score is optional).
function ScorePicker({ label, low, high, value, disabled, onChange }: {
  label: string; low: string; high: string; value: number | null; disabled: boolean; onChange: (value: number | null) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="pl-0.5 text-[12.5px] font-medium text-soft">{label}</span>
        <span className="font-mono text-[11.5px] font-semibold text-muted tabular-nums">{value === null ? "—" : `${value}/10`}</span>
      </div>
      <div className="grid grid-cols-10 gap-1">
        {Array.from({ length: 10 }, (_, index) => index + 1).map((score) => {
          const active = score === value;
          return (
            <button
              key={score}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={disabled}
              onClick={() => onChange(active ? null : score)}
              className={cx(
                "min-h-9 rounded-sm border text-[13px] font-semibold tabular-nums transition-colors disabled:opacity-50",
                active
                  ? "border-transparent bg-lime text-on-solid"
                  : "border-card-border bg-inner text-soft hover:border-card-border-strong hover:text-foreground",
              )}
            >
              {score}
            </button>
          );
        })}
      </div>
      <div className="flex justify-between px-0.5 font-mono text-[10px] uppercase tracking-[0.04em] text-muted">
        <span>{low}</span>
        <span>{high}</span>
      </div>
    </div>
  );
}

// Daily readiness / check-in instrument: displays compact score meters when collapsed, expands smoothly to edit.
export default function CheckinCard({ chartLink = true }: { chartLink?: boolean }) {
  const today = useSyncExternalStore(subscribeToDate, localDate, serverDate);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const date = selectedDate ?? today;
  const [open, setOpen] = useState(false);
  return (
    <Card aria-labelledby="checkin-title" className="justify-between">
      {date && <CheckinBody key={date} date={date} today={today} onDateChange={setSelectedDate} open={open} setOpen={setOpen} chartLink={chartLink} />}
    </Card>
  );
}

function MiniMetricPill({
  label,
  value,
  unit = "/10",
  tone,
}: {
  label: string;
  value: number | null;
  unit?: string;
  tone: "lime" | "ice" | "lilac" | "coral" | "gold";
}) {
  const dot =
    tone === "lime"
      ? "bg-lime"
      : tone === "ice"
        ? "bg-ice"
        : tone === "coral"
          ? "bg-coral"
          : tone === "gold"
            ? "bg-gold"
            : "bg-lilac";
  return (
    <div className="flex flex-col gap-1 rounded-sm border border-card-border bg-inner px-2.5 py-2">
      <span className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.05em] text-muted">
        <span className={cx("size-1.5 shrink-0 rounded-full", dot)} />
        <span className="truncate">{label}</span>
      </span>
      <span className="text-[16px] font-bold leading-none tracking-[-0.02em] tabular-nums text-foreground">
        {value === null ? "—" : value}
        {value !== null && <span className="font-mono text-[11px] font-normal text-muted">{unit}</span>}
      </span>
    </div>
  );
}

function CheckinBody({ date, today, onDateChange, open, setOpen, chartLink }: {
  date: string; today: string; onDateChange: (date: string) => void; open: boolean; setOpen: (open: boolean) => void; chartLink: boolean;
}) {
  const { t } = useLanguage();
  const { ownerId } = useOffline();
  const [values, setValues] = useState<CheckinValues>(emptyCheckin);
  const [waterText, setWaterText] = useState("");
  const [saved, setSaved] = useState<CheckinValues | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);
  const [retry, setRetry] = useState(0);
  const [pending, startTransition] = useTransition();

  function errorText(code: string) {
    switch (code) {
      case "unauthorized": return t("Sesiune expirată. Autentifică-te din nou.", "Session expired. Please sign in again.");
      case "invalid-date": return t("Alege o dată validă, cel târziu azi.", "Choose a valid date no later than today.");
      case "invalid-checkin":
        return t(
          `Alege cel puțin un scor (1–10), cantitatea de apă (0–${CHECKIN_WATER_MAX} L) sau o notiță (max ${CHECKIN_NOTE_MAX} caractere).`,
          `Pick at least one score (1–10), water intake (0–${CHECKIN_WATER_MAX} L), or a note (up to ${CHECKIN_NOTE_MAX} characters).`,
        );
      case "setup": return t("Check-in-ul necesită migrarea bazei de date. Consultă README.", "Check-ins require the database migration. See README.");
      default: return t("Nu am putut salva sau încărca check-in-ul. Reîncearcă.", "Unable to save or load your check-in. Please retry.");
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
          if (!result.success) { if (!cancelled) { setError(result.error); setLoadFailed(true); } return; }
          found = result.checkin;
        }
        if (cancelled) return;
        setSaved(found);
        const next = found ?? emptyCheckin();
        setValues(next);
        setWaterText(next.waterLiters === null ? "" : String(next.waterLiters));
      } catch {
        if (!cancelled) { setError("storage"); setLoadFailed(true); }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => { cancelled = true; };
  }, [date, ownerId, retry]);

  const parsedWater = parseWaterLiters(waterText);
  const waterInvalid = parsedWater === undefined;
  const effectiveValues: CheckinValues = { ...values, waterLiters: waterInvalid ? null : parsedWater };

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

  const changed = !waterInvalid && hasCheckinContent(effectiveValues) && !same(saved, effectiveValues);
  const setScore = (field: ScoreField, value: number | null) => {
    setValues((current) => ({ ...current, [field]: value }));
    setJustSaved(false);
    setError(null);
  };

  function bumpWater(delta: number) {
    const base = parsedWater ?? 0;
    const next = Math.min(CHECKIN_WATER_MAX, Math.round((base + delta) * 100) / 100);
    setWaterText(String(next));
    setValues((current) => ({ ...current, waterLiters: next }));
    setJustSaved(false);
    setError(null);
  }

  function submit() {
    setError(null);
    setJustSaved(false);
    if (waterInvalid) { setError("invalid-checkin"); return; }
    const parsed = parseCheckin({ ...values, waterLiters: waterText });
    if (!parsed) { setError("invalid-checkin"); return; }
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
          if (!result.success) { setError(result.error); return; }
        }
        setSaved(parsed);
        setValues(parsed);
        setWaterText(parsed.waterLiters === null ? "" : String(parsed.waterLiters));
        setJustSaved(true);
        setOpen(false);
      } catch {
        setError("storage");
      }
    });
  }

  const disabled = pending || loading || loadFailed;
  const isToday = date === today;
  const hasExtraSaved =
    saved != null && (saved.fatigue !== null || saved.soreness !== null || saved.stress !== null);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <span id="checkin-title">
          <Eyebrow>{isToday ? t("Check-in zilnic", "Daily readiness") : `Check-in · ${date}`}</Eyebrow>
        </span>
        {chartLink && <TextLink href="/stats?mode=checkin">{t("Grafic", "Chart")}</TextLink>}
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <MiniMetricPill label={t("Apă", "Water")} value={saved?.waterLiters ?? null} unit=" L" tone="ice" />
        <MiniMetricPill label={t("Energie", "Energy")} value={saved?.energy ?? null} tone="lime" />
        <MiniMetricPill label={t("Sațietate", "Satiety")} value={saved?.satiety ?? null} tone="gold" />
        <MiniMetricPill label={t("Somn", "Sleep")} value={saved?.sleep ?? null} tone="lilac" />
      </div>

      {hasExtraSaved && (
        <div className="grid grid-cols-3 gap-2">
          <MiniMetricPill label={t("Oboseală", "Fatigue")} value={saved?.fatigue ?? null} tone="coral" />
          <MiniMetricPill label={t("Febră m.", "Soreness")} value={saved?.soreness ?? null} tone="gold" />
          <MiniMetricPill label={t("Stres", "Stress")} value={saved?.stress ?? null} tone="lilac" />
        </div>
      )}

      <button
        type="button"
        aria-expanded={open}
        aria-controls="checkin-panel"
        onClick={() => setOpen(!open)}
        className="flex h-9 w-full items-center justify-between rounded-sm border border-card-border bg-inner px-3 text-[12.5px] font-semibold text-soft transition-colors hover:border-card-border-strong hover:text-foreground"
      >
        <span>
          {loadFailed
            ? t("Nu am putut încărca", "Could not load")
            : loading
              ? t("Se încarcă...", "Loading...")
              : open
                ? t("Ascunde formularul", "Hide check-in")
                : saved
                  ? t("Editează check-in-ul", "Edit check-in")
                  : t("Completează azi", "Log today's feel")}
        </span>
        <ChevronDown className={cx("size-4 shrink-0 text-muted transition-transform", open && "rotate-180")} />
      </button>

      {open && (
        <div id="checkin-panel" className="flex flex-col gap-3.5 border-t border-card-border pt-3.5">
          <div className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <span className="flex items-center gap-1.5 pl-0.5 text-[12.5px] font-medium text-soft">
                <Droplets className="size-3.5 text-ice-text" />
                {t("Apă băută (litri)", "Water intake (liters)")}
              </span>
              <span className="font-mono text-[11.5px] font-semibold text-muted tabular-nums">
                {!waterInvalid && parsedWater !== null ? `${parsedWater} L` : "—"}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="relative min-w-[110px] flex-1">
                <input
                  type="text"
                  inputMode="decimal"
                  value={waterText}
                  disabled={disabled}
                  aria-label={t("Apă (litri)", "Water (liters)")}
                  placeholder="2.5"
                  onChange={(event) => {
                    setWaterText(event.target.value);
                    setJustSaved(false);
                    setError(null);
                  }}
                  className={inputClass({ compact: true, className: "pr-8 tabular-nums" })}
                />
                {waterText && (
                  <button
                    type="button"
                    disabled={disabled}
                    aria-label={t("Șterge apa", "Clear water")}
                    onClick={() => { setWaterText(""); setValues((c) => ({ ...c, waterLiters: null })); setJustSaved(false); setError(null); }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-muted hover:text-foreground"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </div>
              {[0.25, 0.5, 1].map((step) => (
                <button
                  key={step}
                  type="button"
                  disabled={disabled}
                  onClick={() => bumpWater(step)}
                  className="h-9 rounded-sm border border-card-border bg-inner px-2.5 font-mono text-[12px] font-semibold text-soft transition-colors hover:border-card-border-strong hover:text-foreground disabled:opacity-50"
                >
                  +{step}L
                </button>
              ))}
            </div>
            {waterInvalid && (
              <p className="text-[11.5px] text-red-text">
                {t(`Introdu o valoare între 0 și ${CHECKIN_WATER_MAX} L (ex: 2.5).`, `Enter a value between 0 and ${CHECKIN_WATER_MAX} L (e.g. 2.5).`)}
              </p>
            )}
          </div>

          <ScorePicker
            label={t("Energie", "Energy")}
            low={t("epuizat", "drained")}
            high={t("plin de energie", "energized")}
            value={values.energy}
            disabled={disabled}
            onChange={(value) => setScore("energy", value)}
          />
          <ScorePicker
            label={t("Sațietate / Foame", "Satiety / Hunger")}
            low={t("flămând", "hungry")}
            high={t("sătul", "full")}
            value={values.satiety}
            disabled={disabled}
            onChange={(value) => setScore("satiety", value)}
          />
          <ScorePicker
            label={t("Somn", "Sleep")}
            low={t("slab", "poor")}
            high={t("excelent", "great")}
            value={values.sleep}
            disabled={disabled}
            onChange={(value) => setScore("sleep", value)}
          />
          <ScorePicker
            label={t("Oboseală", "Fatigue")}
            low={t("odihnit", "fresh")}
            high={t("epuizat", "exhausted")}
            value={values.fatigue}
            disabled={disabled}
            onChange={(value) => setScore("fatigue", value)}
          />
          <ScorePicker
            label={t("Febră musculară", "Muscle soreness")}
            low={t("deloc", "none")}
            high={t("intensă", "severe")}
            value={values.soreness}
            disabled={disabled}
            onChange={(value) => setScore("soreness", value)}
          />
          <ScorePicker
            label={t("Stres", "Stress")}
            low={t("calm", "calm")}
            high={t("ridicat", "high")}
            value={values.stress}
            disabled={disabled}
            onChange={(value) => setScore("stress", value)}
          />
          <input
            type="text"
            value={values.note}
            maxLength={CHECKIN_NOTE_MAX}
            disabled={disabled}
            aria-label={t("Notiță (opțional)", "Note (optional)")}
            placeholder={t("Notiță scurtă (opțional)", "Short note (optional)")}
            onChange={(event) => {
              setValues((current) => ({ ...current, note: event.target.value }));
              setJustSaved(false);
              setError(null);
            }}
            className={inputClass()}
          />
          <div className="flex items-center gap-2">
            <input
              type="date"
              required
              value={date}
              min="0001-01-01"
              max={today || undefined}
              disabled={pending}
              aria-label={t("Data", "Date")}
              onChange={(event) => {
                if (isMeasurementDate(event.target.value)) onDateChange(event.target.value);
              }}
              className="h-9 min-w-0 flex-1 rounded-sm border border-card-border bg-inner px-2.5 font-mono text-[12px] text-soft outline-none focus:border-lime focus:text-foreground disabled:opacity-50"
            />
            {changed && !loadFailed && (
              <button type="button" onClick={submit} disabled={disabled} className={buttonClass({ small: true })}>
                {pending && <Loader2 className="size-3.5 animate-spin" />}
                {t("Salvează", "Save")}
              </button>
            )}
          </div>
          {justSaved && (
            <p role="status" className="text-[12px] font-semibold text-lime-text">
              {ownerId
                ? t("Salvat local; sincronizare în așteptare.", "Saved locally; pending sync.")
                : t("Check-in salvat.", "Check-in saved.")}
            </p>
          )}
          {error && (
            <div role="alert" className="text-[12px] font-semibold text-red-text">
              <p>{errorText(error)}</p>
              {loadFailed && (
                <button
                  type="button"
                  onClick={() => {
                    setLoading(true);
                    setLoadFailed(false);
                    setError(null);
                    setRetry((value) => value + 1);
                  }}
                  className="mt-1 underline"
                >
                  {t("Reîncearcă", "Retry")}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

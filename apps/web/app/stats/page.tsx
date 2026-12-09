"use client";

// Instrument Analytics & Progress (Section 4.4):
// Segmented md scroll tabs (Strength, Cardio, Steps, Body weight, Readiness, Heatmap),
// 3-column summary Readout strip divided by vertical hairlines, L2 well charts styled exclusively via chartTheme
// (horizontal grid only, 1.75px strokes, PR lime diamonds, zero gradients, zero hex literals).

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Download, Share2 } from "lucide-react";
import { buildWrappedSummary, type HeatmapSetInput } from "@replog/shared";
import { BodyHeatmapCard } from "@/app/components/body-heatmap";
import { ShareCardDialog } from "@/app/components/share-card-dialog";
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { EXERCISES, CARDIO_ACTIVITIES } from "@/lib/workout-data";
import { clientApi } from "@/lib/api/client";
import { ApiError, type ApiProfile } from "@/lib/api/types";
import {
  getStrengthProgression,
  strengthProgressionCsv,
  withBodyWeights,
  type StrengthWorkout,
} from "@/lib/strength-progression";
import { chartMode, localDate, measurementPoints } from "@/lib/daily-metrics";
import { checkinSeries, type CheckinValues } from "@/lib/checkin";
import { chartTheme } from "@/lib/chart-theme";
import { useUnits } from "@/app/components/units-provider";
import { useLanguage } from "@/app/components/language-provider";
import { cardioName, exerciseName as localizedExercise } from "@/lib/exercise-catalog";
import {
  Button,
  Card,
  Field,
  Message,
  Readout,
  Screen,
  Segmented,
  Select,
  TextLink,
  cx,
} from "@/app/components/ui";

type StatsTab = "strength" | "cardio" | "steps" | "weight" | "checkin" | "heatmap";
type Workout = StrengthWorkout & {
  cardio_sessions: { activity: string; duration_min: number | null }[] | null;
};
type Measurement = { date: string; value: number };
type ChartPoint = {
  date: string;
  weight?: number;
  reps?: number;
  bodyWeight?: number | null;
  isPr?: boolean;
  duration?: number;
  value?: number;
  avg7?: number;
  target?: number;
  energy?: number | null;
  satiety?: number | null;
  sleep?: number | null;
  waterLiters?: number | null;
  fatigue?: number | null;
  soreness?: number | null;
  stress?: number | null;
};

type ReadinessFactorKey = "energy" | "sleep" | "satiety" | "fatigue" | "soreness" | "stress" | "waterLiters";

const READINESS_FACTORS: {
  key: ReadinessFactorKey;
  labelRo: string;
  labelEn: string;
  stroke: string;
  axis: "score" | "water";
}[] = [
  { key: "energy", labelRo: "Energie", labelEn: "Energy", stroke: chartTheme.colors.accentText, axis: "score" },
  { key: "sleep", labelRo: "Somn", labelEn: "Sleep", stroke: chartTheme.colors.lilac, axis: "score" },
  { key: "satiety", labelRo: "Sațietate", labelEn: "Satiety", stroke: chartTheme.colors.gold, axis: "score" },
  { key: "fatigue", labelRo: "Oboseală", labelEn: "Fatigue", stroke: chartTheme.colors.coral, axis: "score" },
  { key: "soreness", labelRo: "Febră", labelEn: "Soreness", stroke: chartTheme.colors.red, axis: "score" },
  { key: "stress", labelRo: "Stres", labelEn: "Stress", stroke: chartTheme.colors.text2, axis: "score" },
  { key: "waterLiters", labelRo: "Apă (L)", labelEn: "Water (L)", stroke: chartTheme.colors.ice, axis: "water" },
];

// 8px lime diamond PR point marker (Section 3.12 & 4.4)
function PrDiamondDot(props: { cx?: number; cy?: number; payload?: ChartPoint }) {
  const { cx: x, cy: y, payload } = props;
  if (typeof x !== "number" || typeof y !== "number") return null;
  if (payload?.isPr) {
    const r = chartTheme.series.prDiamondSize / 2;
    return (
      <polygon
        points={`${x},${y - r} ${x + r},${y} ${x},${y + r} ${x - r},${y}`}
        fill={chartTheme.colors.accent}
        stroke={chartTheme.colors.accentText}
        strokeWidth={1.5}
      />
    );
  }
  return <circle cx={x} cy={y} r={2.5} fill={chartTheme.colors.coral} />;
}

// 40% coral small squares for reps on secondary axis
function RepsSquareDot(props: { cx?: number; cy?: number }) {
  const { cx: x, cy: y } = props;
  if (typeof x !== "number" || typeof y !== "number") return null;
  return <rect x={x - 2.5} y={y - 2.5} width={5} height={5} fill={chartTheme.colors.coral} opacity={0.45} />;
}

export default function StatsPage() {
  return (
    <Suspense>
      <StatsContent />
    </Suspense>
  );
}

function StatsContent() {
  const { t, locale, language } = useLanguage();
  const { unit, toUnit } = useUnits();
  const router = useRouter();
  const params = useSearchParams();
  const rawMode = params.get("mode");
  const tab: StatsTab = rawMode === "heatmap" ? "heatmap" : chartMode(rawMode);
  const fetchMode = tab === "heatmap" ? "strength" : tab;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [loadedKey, setLoadedKey] = useState("");
  const [workoutData, setWorkoutData] = useState<Workout[]>([]);
  const [bodyWeights, setBodyWeights] = useState<{ date: string; weight_kg: number }[]>([]);
  const [bodyWeightError, setBodyWeightError] = useState<string | null>(null);
  const [measurements, setMeasurements] = useState<Measurement[]>([]);
  const [checkins, setCheckins] = useState<({ date: string } & CheckinValues)[]>([]);
  const [stepsGoal, setStepsGoal] = useState(10000);
  const [selectedExercise, setSelectedExercise] = useState<string>(EXERCISES[0]);
  const [selectedCardio, setSelectedCardio] = useState<string>(CARDIO_ACTIVITIES[0]);
  const [timeRange, setTimeRange] = useState(30);
  const [wrappedOpen, setWrappedOpen] = useState(false);
  const [activeFactors, setActiveFactors] = useState<Set<ReadinessFactorKey>>(
    () => new Set<ReadinessFactorKey>(["energy", "sleep", "fatigue", "waterLiters"]),
  );

  const requestKey = `${fetchMode}:${timeRange}:${retry}`;
  const isLoading = loading || loadedKey !== requestKey;

  useEffect(() => {
    let cancelled = false;
    async function fetchData() {
      setLoading(true);
      setError(null);
      setWorkoutData([]);
      setBodyWeights([]);
      setBodyWeightError(null);
      setMeasurements([]);
      setCheckins([]);
      try {
        const cutoff = new Date();
        cutoff.setDate(cutoff.getDate() - timeRange);
        const cutoffStr = timeRange === 7300 ? "1970-01-01" : localDate(cutoff);
        const endDate = localDate();

        if (fetchMode === "strength" || fetchMode === "cardio") {
          type ApiWorkoutList = {
            items: {
              performedOn: string;
              workoutMode: string;
              sets: { exercise: string; weight: number; reps: number; setType: string }[];
              cardio: { activity: string; durationMin: number }[];
            }[];
            total: number;
          };
          const rows: Workout[] = [];
          const PAGE = 500;
          for (let offset = 0; ; offset += PAGE) {
            const q = new URLSearchParams({
              mode: fetchMode,
              from: cutoffStr,
              to: endDate,
              limit: String(PAGE),
              offset: String(offset),
            });
            const res = await clientApi<ApiWorkoutList>(`/workouts?${q.toString()}`);
            if (cancelled) return;
            rows.push(
              ...res.items.map((w) => ({
                performed_on: w.performedOn,
                workout_mode: w.workoutMode,
                workout_sets: w.sets.map((s) => ({
                  exercise: s.exercise,
                  weight: s.weight,
                  reps: s.reps,
                  set_type: s.setType,
                })),
                cardio_sessions: w.cardio.map((c) => ({
                  activity: c.activity,
                  duration_min: c.durationMin,
                })),
              })),
            );
            if (rows.length >= res.total || res.items.length < PAGE) break;
          }
          rows.sort((a, b) => a.performed_on.localeCompare(b.performed_on));
          setWorkoutData(rows);
          if (fetchMode === "strength") {
            try {
              const q = new URLSearchParams({ from: cutoffStr, to: endDate });
              const data = await clientApi<{ date: string; weightKg: number }[]>(`/metrics/weight?${q.toString()}`);
              if (cancelled) return;
              setBodyWeights(data.map((entry) => ({ date: entry.date, weight_kg: Number(entry.weightKg) })));
            } catch (err) {
              if (!cancelled) setBodyWeightError(err instanceof Error ? err.message : "load-failed");
            }
          }
        } else if (fetchMode === "checkin") {
          const q = new URLSearchParams({ from: cutoffStr, to: endDate });
          const data = await clientApi<({ date: string } & CheckinValues)[]>(`/metrics/checkin?${q.toString()}`);
          if (cancelled) return;
          setCheckins(data.map((row) => ({ ...row, note: row.note ?? "" })));
        } else {
          const q = new URLSearchParams({ from: cutoffStr, to: endDate });
          if (fetchMode === "steps") {
            const [stepRows, profile] = await Promise.all([
              clientApi<{ date: string; steps: number }[]>(`/metrics/steps?${q.toString()}`),
              clientApi<ApiProfile>("/profile"),
            ]);
            if (cancelled) return;
            setStepsGoal(profile.dailyStepsGoal || 10000);
            setMeasurements(stepRows.map((row) => ({ date: row.date, value: Number(row.steps) })));
          } else {
            const weightRows = await clientApi<{ date: string; weightKg: number }[]>(`/metrics/weight?${q.toString()}`);
            if (cancelled) return;
            setMeasurements(weightRows.map((row) => ({ date: row.date, value: Number(row.weightKg) })));
          }
        }
      } catch (err) {
        if (!cancelled) {
          if (err instanceof ApiError && err.status === 401) setError("unauthorized");
          else setError(err instanceof Error ? err.message : "load-failed");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
          setLoadedKey(`${fetchMode}:${timeRange}:${retry}`);
        }
      }
    }
    void fetchData();
    return () => {
      cancelled = true;
    };
  }, [timeRange, retry, fetchMode]);

  const strengthData = useMemo(() => {
    const base = withBodyWeights(
      getStrengthProgression(workoutData, selectedExercise, locale),
      bodyWeights,
    );
    const out: (ReturnType<typeof withBodyWeights>[number] & { isPr: boolean })[] = [];
    let bestSoFar = 0;
    for (const pt of base) {
      const wUnit = toUnit(pt.weight);
      const isPr = wUnit > bestSoFar && wUnit > 0;
      if (isPr) bestSoFar = wUnit;
      out.push({
        ...pt,
        weight: wUnit,
        bodyWeight: pt.bodyWeight == null ? pt.bodyWeight : toUnit(pt.bodyWeight),
        isPr,
      });
    }
    return out;
  }, [workoutData, selectedExercise, locale, bodyWeights, toUnit]);

  const hasBodyWeights = strengthData.some((point) => point.bodyWeight != null);

  const chartData: ChartPoint[] = useMemo(() => {
    if (fetchMode === "strength") return strengthData;
    if (fetchMode === "cardio") {
      return workoutData.flatMap((workout) => {
        const sessions = workout.cardio_sessions?.filter((session) => session.activity === selectedCardio);
        return sessions?.length
          ? [
              {
                date: new Date(`${workout.performed_on}T00:00:00`).toLocaleDateString(locale, {
                  month: "short",
                  day: "numeric",
                }),
                duration: sessions.reduce((sum, session) => sum + Number(session.duration_min || 0), 0),
              },
            ]
          : [];
      });
    }
    if (fetchMode === "checkin") {
      return checkinSeries(checkins).map((row) => ({
        date: new Date(`${row.date}T00:00:00`).toLocaleDateString(locale, {
          month: "short",
          day: "numeric",
        }),
        energy: row.energy,
        satiety: row.satiety,
        sleep: row.sleep,
        waterLiters: row.waterLiters,
        fatigue: row.fatigue,
        soreness: row.soreness,
        stress: row.stress,
      }));
    }
    const pts = measurementPoints(measurements, locale);
    const converted = pts.map((day) => ({
      date: day.label,
      value: fetchMode === "weight" ? toUnit(day.value) : day.value,
      ...(fetchMode === "steps" ? { target: stepsGoal } : {}),
    }));
    if (fetchMode === "weight") {
      return converted.map((pt, idx) => {
        const windowSlice = converted.slice(Math.max(0, idx - 6), idx + 1);
        const avg = windowSlice.reduce((s, item) => s + (item.value ?? 0), 0) / windowSlice.length;
        return { ...pt, avg7: Math.round(avg * 100) / 100 };
      });
    }
    return converted;
  }, [fetchMode, strengthData, workoutData, selectedCardio, locale, checkins, measurements, toUnit, stepsGoal]);

  // 3 summary Readout values separated by vertical rules above each chart (Section 4.4)
  const summaryStats = useMemo((): { label: string; value: string; unit?: string; tone?: "accent" }[] => {
    if (isLoading || chartData.length === 0) return [];
    const fmtNum = (n: number, digits = 1) => Number(n.toFixed(digits)).toLocaleString(locale);

    if (fetchMode === "strength") {
      const weights = chartData.map((p) => p.weight ?? 0);
      const peak = Math.max(...weights);
      const first = chartData[0];
      const latest = chartData[chartData.length - 1];
      const delta = (latest.weight ?? 0) - (first.weight ?? 0);
      return [
        { label: t("MAXIM PERIOADĂ", "PERIOD BEST"), value: fmtNum(peak), unit: unit.toUpperCase() },
        {
          label: t("EVOLUȚIE", "CHANGE"),
          value: `${delta >= 0 ? "+" : "−"}${fmtNum(Math.abs(delta))}`,
          unit: unit.toUpperCase(),
          tone: delta > 0 ? ("accent" as const) : undefined,
        },
        {
          label: t("ULTIMUL SET", "LATEST SET"),
          value: `${fmtNum(latest.weight ?? 0)} × ${latest.reps ?? 0}`,
          unit: unit.toUpperCase(),
        },
      ];
    }
    if (fetchMode === "cardio") {
      const durations = chartData.map((p) => p.duration ?? 0);
      const total = durations.reduce((a, b) => a + b, 0);
      const peak = Math.max(...durations);
      return [
        { label: t("TOTAL", "TOTAL"), value: Math.round(total).toLocaleString(locale), unit: "MIN" },
        { label: t("MEDIE", "AVERAGE"), value: String(Math.round(total / durations.length)), unit: "MIN" },
        { label: t("MAXIM", "LONGEST"), value: String(Math.round(peak)), unit: "MIN" },
      ];
    }
    if (fetchMode === "steps") {
      const vals = chartData.map((p) => p.value ?? 0);
      const avg = Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
      const peak = Math.max(...vals);
      const hitGoal = vals.filter((v) => v >= stepsGoal).length;
      return [
        { label: t("MEDIE ZILNICĂ", "DAILY AVG"), value: avg.toLocaleString(locale) },
        { label: t("ZI DE TOP", "BEST DAY"), value: peak.toLocaleString(locale) },
        { label: t("OBIECTIV ATINS", "GOAL HIT"), value: `${hitGoal}/${vals.length}`, tone: "accent" as const },
      ];
    }
    if (fetchMode === "weight") {
      const vals = chartData.map((p) => p.value ?? 0);
      const latest = vals[vals.length - 1];
      const delta = latest - vals[0];
      const avg7 = chartData[chartData.length - 1]?.avg7 ?? latest;
      return [
        { label: t("ULTIMA", "LATEST"), value: fmtNum(latest), unit: unit.toUpperCase() },
        { label: t("MEDIE 7 ZILE", "7D TREND"), value: fmtNum(avg7), unit: unit.toUpperCase() },
        {
          label: t("SCHIMBARE", "DELTA"),
          value: `${delta >= 0 ? "+" : "−"}${fmtNum(Math.abs(delta))}`,
          unit: unit.toUpperCase(),
        },
      ];
    }
    const avgField = (field: "energy" | "sleep" | "fatigue") => {
      const vals = chartData.map((p) => p[field]).filter((v): v is number => typeof v === "number");
      return vals.length ? (vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1) : "—";
    };
    return [
      { label: t("ENERGIE", "ENERGY"), value: avgField("energy"), unit: "/10" },
      { label: t("SOMN", "SLEEP"), value: avgField("sleep"), unit: "/10" },
      { label: t("OBOSEALĂ", "FATIGUE"), value: avgField("fatigue"), unit: "/10" },
    ];
  }, [isLoading, chartData, fetchMode, unit, stepsGoal, locale, t]);

  function exportCsv() {
    try {
      const url = URL.createObjectURL(
        new Blob([strengthProgressionCsv(strengthData, selectedExercise, unit)], {
          type: "text/csv;charset=utf-8;",
        }),
      );
      const link = document.createElement("a");
      link.href = url;
      const slug = selectedExercise.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase();
      link.download = `strength-${slug}-${timeRange === 7300 ? "all" : `${timeRange}d`}.csv`;
      document.body.appendChild(link);
      try {
        link.click();
      } finally {
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch {
      setError("export-failed");
    }
  }

  function toggleFactor(key: ReadinessFactorKey) {
    setActiveFactors((prev) => {
      const next = new Set(prev);
      if (next.has(key) && next.size > 1) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  const heatmapSets: HeatmapSetInput[] = useMemo(() => {
    if (fetchMode !== "strength") return [];
    const list: HeatmapSetInput[] = [];
    for (const w of workoutData) {
      for (const s of w.workout_sets ?? []) {
        list.push({
          performedOn: w.performed_on,
          exercise: s.exercise,
          setType: s.set_type,
          reps: Number(s.reps) || 0,
          weight: Number(s.weight) || 0,
        });
      }
    }
    return list;
  }, [fetchMode, workoutData]);

  const wrappedSummary = useMemo(() => {
    if (fetchMode !== "strength" || workoutData.length === 0) return null;
    const periodMap: Record<number, { ro: string; en: string }> = {
      7: { ro: "Ultimele 7 zile", en: "Last 7 days" },
      30: { ro: "Ultimele 30 de zile", en: "Last 30 days" },
      90: { ro: "Ultimele 3 luni", en: "Last 3 months" },
      365: { ro: "Ultimul an", en: "Last 12 months" },
      7300: { ro: "Tot istoricul", en: "All-time" },
    };
    const period = periodMap[timeRange] ?? { ro: `Ultimele ${timeRange} zile`, en: `Last ${timeRange} days` };
    return buildWrappedSummary(
      workoutData.map((w) => ({
        performedOn: w.performed_on,
        sets: (w.workout_sets ?? []).map((s) => ({
          exercise: s.exercise,
          weight: Number(s.weight) || 0,
          reps: Number(s.reps) || 0,
          setType: s.set_type,
        })),
        cardio: (w.cardio_sessions ?? []).map((c) => ({ durationMin: Number(c.duration_min) || 0 })),
      })),
      {
        today: localDate(),
        windowDays: timeRange,
        periodLabelRo: period.ro,
        periodLabelEn: period.en,
      },
    );
  }, [fetchMode, workoutData, timeRange]);

  const errorMessage =
    error === "unauthorized"
      ? t("Sesiune expirată. Autentifică-te din nou.", "Session expired. Please sign in again.")
      : error === "export-failed"
        ? t("Exportul CSV a eșuat.", "CSV export failed.")
        : t("Nu am putut încărca datele graficului.", "Unable to load chart data.");

  const measurementMode = fetchMode === "steps" || fetchMode === "weight";
  const checkinMode = fetchMode === "checkin";

  return (
    <Screen
      width="wide"
      back={false}
      eyebrow={t("ANALITICĂ & TELEMETRIE", "ANALYTICS & TELEMETRY")}
      title={t("Progres", "Progress")}
      actions={
        fetchMode === "strength" ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              icon={Share2}
              onClick={() => setWrappedOpen(true)}
              disabled={isLoading || !wrappedSummary}
            >
              Wrapped
            </Button>
            <Button
              variant="secondary"
              size="sm"
              icon={Download}
              onClick={exportCsv}
              disabled={isLoading || !strengthData.length}
            >
              CSV
            </Button>
          </div>
        ) : undefined
      }
    >
      <Segmented
        size="md"
        scroll
        label={t("Tip analiză", "Analytics tab")}
        value={tab}
        onChange={(value) => router.replace(`/stats?mode=${value}`, { scroll: false })}
        options={[
          { value: "strength", label: t("Forță", "Strength") },
          { value: "cardio", label: "Cardio" },
          { value: "steps", label: t("Pași", "Steps") },
          { value: "weight", label: t("Greutate", "Body weight") },
          { value: "checkin", label: t("Pregătire", "Readiness") },
          { value: "heatmap", label: t("Hartă musculară", "Heatmap") },
        ]}
      />

      {error && !isLoading && (
        <Message
          tone="red"
          action={
            <Button variant="ghost" size="sm" onClick={() => setRetry((n) => n + 1)}>
              {t("Reîncearcă", "Retry")}
            </Button>
          }
        >
          {errorMessage}
        </Message>
      )}

      {/* Heatmap-only tab view */}
      {tab === "heatmap" ? (
        isLoading ? (
          <p role="status" className="type-micro py-12 text-center text-text-3">
            {t("SE ÎNCARCĂ HARTA MUSCULARĂ...", "LOADING HEATMAP...")}
          </p>
        ) : (
          <BodyHeatmapCard sets={heatmapSets} today={localDate()} maxWindowDays={Math.max(30, timeRange)} />
        )
      ) : (
        <Card variant="rule" pad="none" className="gap-5 pt-5">
          {/* Controls row: exercise/cardio Select + range Segmented sm */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            {!measurementMode && !checkinMode ? (
              <div className="w-full sm:max-w-xs">
                <Field
                  label={
                    fetchMode === "strength"
                      ? t("EXERCIȚIU", "EXERCISE")
                      : t("ACTIVITATE CARDIO", "CARDIO ACTIVITY")
                  }
                >
                  {fetchMode === "strength" ? (
                    <Select
                      searchable
                      title={t("Exercițiu", "Exercise")}
                      value={selectedExercise}
                      onChange={setSelectedExercise}
                      options={EXERCISES.map((ex) => ({ value: ex, label: localizedExercise(ex, language) }))}
                    />
                  ) : (
                    <Select
                      title={t("Activitate", "Activity")}
                      value={selectedCardio}
                      onChange={setSelectedCardio}
                      options={CARDIO_ACTIVITIES.map((act) => ({ value: act, label: cardioName(act, language) }))}
                    />
                  )}
                </Field>
              </div>
            ) : (
              <div />
            )}

            <Segmented
              size="sm"
              scroll
              label={t("Perioadă", "Range")}
              value={String(timeRange)}
              onChange={(val) => setTimeRange(Number(val))}
              options={[
                { value: "7", label: "7D" },
                { value: "30", label: "1M" },
                { value: "90", label: "3M" },
                { value: "180", label: "6M" },
                { value: "365", label: "1Y" },
                { value: "7300", label: t("TOT", "ALL") },
              ]}
            />
          </div>

          {/* 3-column summary Readout strip divided by vertical rules */}
          {summaryStats.length > 0 && (
            <div className="grid grid-cols-1 divide-y divide-line border-y border-line sm:grid-cols-3 sm:divide-x sm:divide-y-0">
              {summaryStats.map((stat) => (
                <div key={stat.label} className="px-4 py-3 first:pl-0">
                  <Readout
                    label={stat.label}
                    value={stat.value}
                    unit={stat.unit}
                    tone={stat.tone}
                    size="m"
                  />
                </div>
              ))}
            </div>
          )}

          {/* Readiness factor toggle chips (Section 4.4: no legend box) */}
          {checkinMode && (
            <div className="flex flex-wrap gap-2">
              {READINESS_FACTORS.map((f) => {
                const active = activeFactors.has(f.key);
                return (
                  <button
                    key={f.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleFactor(f.key)}
                    className={cx(
                      "type-micro inline-flex h-8 items-center gap-1.5 rounded-sm border px-2.5 transition-colors dur-fast",
                      active
                        ? "border-line-strong bg-control text-text"
                        : "border-line bg-well text-text-3 hover:text-text-2",
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className="size-2 rounded-full"
                      style={{ backgroundColor: f.stroke, opacity: active ? 1 : 0.35 }}
                    />
                    {t(f.labelRo, f.labelEn)}
                  </button>
                );
              })}
            </div>
          )}

          {/* Chart plot inside L2 well: 280px mobile / 360px desktop */}
          <Card variant="well" pad="md">
            {isLoading ? (
              <p role="status" className="type-micro flex h-72 items-center justify-center text-text-3 lg:h-96">
                {t("SE ÎNCARCĂ DATELE...", "LOADING DATA...")}
              </p>
            ) : chartData.length === 0 || (error && error !== "export-failed") ? (
              <div className="flex h-72 flex-col items-center justify-center gap-3 text-center lg:h-96">
                <p className="type-body-s text-text-3">
                  {t("Nu există înregistrări în această perioadă.", "No entries in this period.")}
                </p>
                {(measurementMode || checkinMode) && (
                  <TextLink href="/">{t("Adaugă o înregistrare", "Add an entry")}</TextLink>
                )}
              </div>
            ) : (
              <div className="h-72 w-full min-w-0 lg:h-96">
                <ResponsiveContainer width="100%" height="100%">
                  {checkinMode ? (
                    <ComposedChart data={chartData} margin={{ top: 12, right: 12, left: -12, bottom: 4 }}>
                      <CartesianGrid {...chartTheme.grid} />
                      <XAxis dataKey="date" {...chartTheme.axis} />
                      <YAxis
                        yAxisId="score"
                        {...chartTheme.axis}
                        axisLine={false}
                        domain={[1, 10]}
                        ticks={[1, 3, 5, 7, 10]}
                        allowDecimals={false}
                      />
                      {activeFactors.has("waterLiters") && (
                        <YAxis
                          yAxisId="water"
                          orientation="right"
                          {...chartTheme.axis}
                          axisLine={false}
                          domain={[0, (max: number) => Math.max(4, Math.ceil(max + 0.5))]}
                          unit=" L"
                        />
                      )}
                      <Tooltip
                        cursor={chartTheme.tooltip.cursor}
                        contentStyle={chartTheme.tooltip.contentStyle}
                        labelStyle={chartTheme.tooltip.labelStyle}
                        itemStyle={chartTheme.tooltip.itemStyle}
                      />
                      {READINESS_FACTORS.filter((f) => activeFactors.has(f.key)).map((f) => (
                        <Line
                          key={f.key}
                          yAxisId={f.axis}
                          type="monotone"
                          dataKey={f.key}
                          name={t(f.labelRo, f.labelEn)}
                          stroke={f.stroke}
                          strokeWidth={chartTheme.series.strokeWidth}
                          dot={false}
                          activeDot={{ ...chartTheme.series.activeDot, fill: f.stroke }}
                          connectNulls
                          isAnimationActive={false}
                        />
                      ))}
                    </ComposedChart>
                  ) : fetchMode === "steps" ? (
                    <ComposedChart data={chartData} margin={{ top: 12, right: 12, left: -8, bottom: 4 }}>
                      <CartesianGrid {...chartTheme.grid} />
                      <XAxis dataKey="date" {...chartTheme.axis} />
                      <YAxis
                        {...chartTheme.axis}
                        axisLine={false}
                        domain={[0, (max: number) => Math.max(max, stepsGoal) + 1500]}
                      />
                      <Tooltip
                        cursor={chartTheme.tooltip.cursor}
                        contentStyle={chartTheme.tooltip.contentStyle}
                        labelStyle={chartTheme.tooltip.labelStyle}
                        itemStyle={chartTheme.tooltip.itemStyle}
                      />
                      <ReferenceLine
                        y={stepsGoal}
                        stroke={chartTheme.colors.text3}
                        strokeDasharray="4 4"
                        strokeWidth={1}
                      />
                      <Bar
                        dataKey="value"
                        name={t("Pași", "Steps")}
                        fill={chartTheme.colors.ice}
                        radius={[2, 2, 0, 0]}
                        isAnimationActive={false}
                      />
                    </ComposedChart>
                  ) : fetchMode === "weight" ? (
                    <ComposedChart data={chartData} margin={{ top: 12, right: 12, left: -8, bottom: 4 }}>
                      <CartesianGrid {...chartTheme.grid} />
                      <XAxis dataKey="date" {...chartTheme.axis} />
                      <YAxis
                        {...chartTheme.axis}
                        axisLine={false}
                        domain={[(min: number) => Math.max(0, Math.floor(min - 1)), (max: number) => Math.ceil(max + 1)]}
                        unit={` ${unit}`}
                      />
                      <Tooltip
                        cursor={chartTheme.tooltip.cursor}
                        contentStyle={chartTheme.tooltip.contentStyle}
                        labelStyle={chartTheme.tooltip.labelStyle}
                        itemStyle={chartTheme.tooltip.itemStyle}
                      />
                      <Scatter
                        dataKey="value"
                        name={t(`Cântărire (${unit})`, `Raw (${unit})`)}
                        fill={chartTheme.colors.text}
                        fillOpacity={0.4}
                        isAnimationActive={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="avg7"
                        name={t("Medie 7 zile", "7-day avg")}
                        stroke={chartTheme.colors.text}
                        strokeWidth={chartTheme.series.strokeWidth}
                        dot={false}
                        activeDot={{ ...chartTheme.series.activeDot, fill: chartTheme.colors.text }}
                        isAnimationActive={false}
                      />
                    </ComposedChart>
                  ) : fetchMode === "cardio" ? (
                    <ComposedChart data={chartData} margin={{ top: 12, right: 12, left: -8, bottom: 4 }}>
                      <CartesianGrid {...chartTheme.grid} />
                      <XAxis dataKey="date" {...chartTheme.axis} />
                      <YAxis {...chartTheme.axis} axisLine={false} unit=" min" />
                      <Tooltip
                        cursor={chartTheme.tooltip.cursor}
                        contentStyle={chartTheme.tooltip.contentStyle}
                        labelStyle={chartTheme.tooltip.labelStyle}
                        itemStyle={chartTheme.tooltip.itemStyle}
                      />
                      <Area
                        type="monotone"
                        dataKey="duration"
                        name={t("Durată (min)", "Duration (min)")}
                        stroke={chartTheme.colors.ice}
                        strokeWidth={chartTheme.series.strokeWidth}
                        fill={chartTheme.colors.ice}
                        fillOpacity={chartTheme.series.areaFillOpacity}
                        dot={false}
                        activeDot={{ ...chartTheme.series.activeDot, fill: chartTheme.colors.ice }}
                        isAnimationActive={false}
                      />
                    </ComposedChart>
                  ) : (
                    /* Strength: coral weight + PR lime diamonds + 40% coral reps squares + 1px text-3 bodyweight line */
                    <ComposedChart data={chartData} margin={{ top: 12, right: 8, left: -4, bottom: 4 }}>
                      <CartesianGrid {...chartTheme.grid} />
                      <XAxis dataKey="date" {...chartTheme.axis} />
                      <YAxis
                        yAxisId="primary"
                        width={52}
                        {...chartTheme.axis}
                        axisLine={false}
                        domain={[0, "auto"]}
                        unit={` ${unit}`}
                      />
                      <YAxis
                        yAxisId="reps"
                        orientation="right"
                        width={30}
                        {...chartTheme.axis}
                        axisLine={false}
                        allowDecimals={false}
                        domain={[0, "auto"]}
                      />
                      <Tooltip
                        cursor={chartTheme.tooltip.cursor}
                        contentStyle={chartTheme.tooltip.contentStyle}
                        labelStyle={chartTheme.tooltip.labelStyle}
                        itemStyle={chartTheme.tooltip.itemStyle}
                      />
                      <Area
                        yAxisId="primary"
                        type="monotone"
                        dataKey="weight"
                        name={t(`Greutate (${unit})`, `Weight (${unit})`)}
                        stroke={chartTheme.colors.coral}
                        strokeWidth={chartTheme.series.strokeWidth}
                        fill={chartTheme.colors.coral}
                        fillOpacity={chartTheme.series.areaFillOpacity}
                        dot={<PrDiamondDot />}
                        activeDot={{ ...chartTheme.series.activeDot, fill: chartTheme.colors.coral }}
                        isAnimationActive={false}
                      />
                      <Line
                        yAxisId="reps"
                        type="monotone"
                        dataKey="reps"
                        name={t("Repetări", "Reps")}
                        stroke="transparent"
                        dot={<RepsSquareDot />}
                        activeDot={{ ...chartTheme.series.activeDot, fill: chartTheme.colors.coral }}
                        isAnimationActive={false}
                      />
                      {hasBodyWeights && (
                        <Line
                          yAxisId="primary"
                          type="monotone"
                          dataKey="bodyWeight"
                          name={t(`Greutate corporală (${unit})`, `Body weight (${unit})`)}
                          stroke={chartTheme.colors.text3}
                          strokeWidth={1}
                          dot={false}
                          connectNulls
                          isAnimationActive={false}
                        />
                      )}
                    </ComposedChart>
                  )}
                </ResponsiveContainer>
              </div>
            )}
          </Card>

          {fetchMode === "strength" && bodyWeightError && !isLoading && (
            <Message
              tone="gold"
              action={
                <Button variant="ghost" size="sm" onClick={() => setRetry((n) => n + 1)}>
                  {t("Reîncearcă", "Retry")}
                </Button>
              }
            >
              {t(
                "Greutatea corporală nu a putut fi încărcată. Datele de forță sunt afișate în continuare.",
                "Body weight could not be loaded. Strength data is still shown.",
              )}
            </Message>
          )}
        </Card>
      )}

      {/* Strength tab also displays Body Heatmap right below for convenience */}
      {tab === "strength" && !isLoading && (
        <BodyHeatmapCard sets={heatmapSets} today={localDate()} maxWindowDays={Math.max(30, timeRange)} />
      )}

      {wrappedOpen && wrappedSummary && (
        <ShareCardDialog
          payload={{ kind: "wrapped", data: wrappedSummary }}
          onClose={() => setWrappedOpen(false)}
        />
      )}
    </Screen>
  );
}

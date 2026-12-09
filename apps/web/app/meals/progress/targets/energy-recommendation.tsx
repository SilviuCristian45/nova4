"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Text, useLanguage } from "@/app/components/language-provider";
import { useUnits } from "@/app/components/units-provider";
import { localDate } from "@/lib/daily-metrics";
import {
  ACTIVITY_LEVELS,
  recommendEnergy,
  WINDOW_DAYS,
  type ActivityLevel,
  type EnergyInput,
} from "@/lib/energy";
import { getEnergyData, saveEnergyGoal } from "./actions";
import { Badge, Button, Card, Field, Message, Readout, Select } from "@/app/components/ui";

type Targets = { kcal: number; protein: number; carbs: number; fat: number; fiber: number };

const GOALS = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5];

export function EnergyRecommendation({ onApply }: { onApply: (targets: Targets) => void }) {
  const { t, locale } = useLanguage();
  const { format } = useUnits();
  const [today] = useState(() => localDate());
  const [input, setInput] = useState<Omit<EnergyInput, "today"> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void getEnergyData(today).then((res) => {
      if (cancelled) return;
      if (res.error) setError(res.error);
      else setInput(res.input ?? null);
    });
    return () => {
      cancelled = true;
    };
  }, [today]);

  // Preserve recommendEnergy output byte-identically (M5 gate)
  const result = useMemo(() => input && recommendEnergy({ ...input, today }), [input, today]);

  async function update(activityLevel: ActivityLevel | null, goalKgPerWeek: number) {
    if (!input) return;
    setInput({ ...input, activityLevel, goalKgPerWeek });
    setSaveError(null);
    if (!activityLevel) return;
    const res = await saveEnergyGoal(activityLevel, goalKgPerWeek);
    if (res.error) setSaveError(res.error);
  }

  if (error) return <Message tone="red">{error}</Message>;
  if (!input || !result) {
    return (
      <Card variant="plate" pad="md">
        <div role="status" className="flex justify-center py-6">
          <span className="type-micro text-text-3">
            <Text ro="SE CALCULEAZĂ TDEE…" en="COMPUTING TDEE…" />
          </span>
        </div>
      </Card>
    );
  }

  const kcal = (n: number) => `${n.toLocaleString(locale)} kcal`;
  const rate = (kg: number) => `${kg > 0 ? "+" : kg < 0 ? "−" : ""}${format(Math.abs(kg))}`;
  const activityLabels: Record<ActivityLevel, string> = {
    sedentary: t("Sedentar (birou, fără sport)", "Sedentary (desk job, no exercise)"),
    light: t("Ușor activ (1–3 antrenamente/săpt.)", "Lightly active (1–3 workouts/week)"),
    moderate: t("Moderat activ (3–5 antrenamente/săpt.)", "Moderately active (3–5 workouts/week)"),
    active: t("Foarte activ (6–7 antrenamente/săpt.)", "Very active (6–7 workouts/week)"),
    very_active: t("Extrem de activ (muncă fizică + sport)", "Extremely active (physical job + training)"),
  };
  const missingLabels = {
    sex: t("sexul", "sex"),
    height: t("înălțimea", "height"),
    birthDate: t("data nașterii", "birth date"),
    activity: t("nivelul de activitate", "activity level"),
    weight: t("o cântărire recentă", "a recent weigh-in"),
  };
  const profileMissing = result.missing.filter((m) => m !== "activity" && m !== "weight");

  const trend = result.trendKgPerWeek;
  const trendText =
    trend === null
      ? null
      : Math.abs(trend) < 0.05
        ? t("Greutatea ta e stabilă", "Your weight is stable")
        : trend < 0
          ? t(`Slăbești ${format(-trend)}/săpt.`, `You are losing ${format(-trend)}/week`)
          : t(`Iei ${format(trend)}/săpt.`, `You are gaining ${format(trend)}/week`);
  const goal = input.goalKgPerWeek;
  const goalText =
    goal < 0
      ? t(`Ca să slăbești ${format(-goal)}/săpt.`, `To lose ${format(-goal)}/week`)
      : goal > 0
        ? t(`Ca să iei ${format(goal)}/săpt.`, `To gain ${format(goal)}/week`)
        : t("Ca să-ți menții greutatea", "To maintain your weight");
  const change = result.intakeChange;
  const changeText =
    change === null
      ? null
      : Math.abs(change) < 50
        ? t("continuă să mănânci la fel", "keep eating the same")
        : change < 0
          ? t(`mănâncă cu ~${kcal(-change)} mai puțin pe zi`, `eat ~${kcal(-change)} less per day`)
          : t(`mănâncă cu ~${kcal(change)} mai mult pe zi`, `eat ~${kcal(change)} more per day`);

  return (
    <Card
      variant="plate"
      pad="lg"
      header={{
        title: t("Recomandare adaptivă TDEE", "Adaptive TDEE recommendation"),
        meta:
          result.tdee !== null ? (
            <Badge tone={result.source === "adaptive" ? "accent" : "neutral"}>
              {result.source === "adaptive"
                ? t(`ADAPTIV · ${WINDOW_DAYS}Z`, `ADAPTIVE · ${WINDOW_DAYS}D`)
                : "MIFFLIN-ST JEOR"}
            </Badge>
          ) : undefined,
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("Nivel de activitate", "Activity level")}>
          <Select
            title={t("Nivel de activitate", "Activity level")}
            placeholder={t("Alege…", "Choose…")}
            value={input.activityLevel ?? ""}
            onChange={(value) => void update((value || null) as ActivityLevel | null, goal)}
            options={(Object.keys(ACTIVITY_LEVELS) as ActivityLevel[]).map((level) => ({
              value: level,
              label: activityLabels[level],
            }))}
          />
        </Field>
        <Field label={t("Ritm obiectiv", "Goal rate")}>
          <Select
            title={t("Obiectiv", "Goal")}
            value={String(goal)}
            onChange={(value) => void update(input.activityLevel, Number(value))}
            options={GOALS.map((g) => ({
              value: String(g),
              label: g === 0 ? t("Menținere", "Maintain") : `${rate(g)} / ${t("săpt.", "week")}`,
            }))}
          />
        </Field>
      </div>

      {saveError && <Message tone="red">{saveError}</Message>}

      {profileMissing.length > 0 && (
        <Message tone="gold">
          {t("Pentru estimarea din formulă completează în", "For the formula estimate, fill in")}{" "}
          <Link href="/settings" className="font-semibold text-accent-text underline">
            {t("Setări", "Settings")}
          </Link>
          : {profileMissing.map((m) => missingLabels[m]).join(", ")}.
        </Message>
      )}
      {result.missing.includes("weight") && (
        <Message tone="ice">
          {t(
            `Nu ai nicio cântărire în ultimele ${WINDOW_DAYS} de zile. Adaug-o pe dashboard.`,
            `No weigh-in in the last ${WINDOW_DAYS} days. Add one on the dashboard.`,
          )}
        </Message>
      )}

      {/* Telemetry L2 well strip */}
      <Card variant="well" pad="none">
        <dl className="grid grid-cols-2 divide-y divide-line sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          {[
            [t("GREUTATE", "WEIGHT"), result.weightKg === null ? "—" : format(result.weightKg)],
            [t("TREND", "TREND"), trend === null ? "—" : `${rate(trend)}/${t("săpt.", "wk")}`],
            ["BMR", result.bmr === null ? "—" : kcal(result.bmr)],
            [
              t(`APORT (${result.loggedDays}Z)`, `INTAKE (${result.loggedDays}D)`),
              result.averageIntake === null ? "—" : kcal(result.averageIntake),
            ],
          ].map(([label, value], idx) => (
            <div
              key={label}
              className={`flex flex-col gap-1 p-3.5 ${idx % 2 === 1 ? "border-l border-line sm:border-l-0" : ""}`}
            >
              <dt className="type-micro text-text-3">{label}</dt>
              <dd className="type-readout-s text-text">{value}</dd>
            </div>
          ))}
        </dl>
      </Card>

      {/* Output block: hero maintenance kcal + source line */}
      {result.tdee !== null && (
        <div className="flex flex-col gap-1.5 border-t border-line pt-4">
          <Readout
            label={t("MENTENANȚĂ ZILNICĂ (TDEE)", "DAILY MAINTENANCE (TDEE)")}
            value={result.tdee.toLocaleString(locale)}
            unit="KCAL"
            size="l"
          />
          <p className="type-body-s text-text-2">
            {result.source === "adaptive"
              ? t(
                  `Calculat adaptiv din aportul alimentar și trendul greutății în ultimele ${WINDOW_DAYS} de zile.`,
                  `Adaptively calculated from food intake and weight trend over the last ${WINDOW_DAYS} days.`,
                )
              : t(
                  "Estimat cu formula Mifflin-St Jeor. Devine adaptiv după ~10 zile de mese logate și cântăriri.",
                  "Estimated with Mifflin-St Jeor. Switches to adaptive after ~10 days of logged meals and weigh-ins.",
                )}
          </p>
        </div>
      )}

      {trendText && changeText && (
        <Message tone="accent">
          {trendText}. {goalText}, {changeText}.
        </Message>
      )}

      {/* Recommended target rows (Readout m per macro) */}
      {result.targets && (
        <Card variant="well" pad="md">
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
              <Readout
                label={t("ȚINTĂ", "TARGET")}
                value={result.targets.kcal.toLocaleString(locale)}
                unit="KCAL"
                size="m"
                tone="accent"
              />
              <Readout
                label={t("PROTEINE", "PROTEIN")}
                value={result.targets.protein}
                unit="G"
                size="m"
                tone="coral"
              />
              <Readout
                label={t("CARBO", "CARBS")}
                value={result.targets.carbs}
                unit="G"
                size="m"
                tone="ice"
              />
              <Readout
                label={t("GRĂSIMI", "FAT")}
                value={result.targets.fat}
                unit="G"
                size="m"
                tone="lilac"
              />
              <Readout
                label={t("FIBRE", "FIBRE")}
                value={result.targets.fiber}
                unit="G"
                size="m"
              />
            </div>

            {result.floorApplied && (
              <Message tone="gold">
                {t(
                  "Am limitat targetul la un minim sigur. Pentru un ritm mai rapid discută cu un medic sau nutriționist.",
                  "The target was raised to a safe minimum. For a faster rate, talk to a doctor or dietitian.",
                )}
              </Message>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
              <Button variant="secondary" size="md" onClick={() => onApply(result.targets!)}>
                <Text ro="Folosește aceste valori" en="Use these values" />
              </Button>
              <span className="type-micro text-text-3">
                {t("COMPLETEAZĂ FORMULARUL DE MAI JOS", "FILLS THE TARGET FORM BELOW")}
              </span>
            </div>
          </div>
        </Card>
      )}
    </Card>
  );
}

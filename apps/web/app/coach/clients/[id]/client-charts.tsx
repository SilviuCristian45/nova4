"use client";

import { useMemo, useState } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Text, useLanguage } from "@/app/components/language-provider";
import { useUnits } from "@/app/components/units-provider";
import { chartTheme } from "@/lib/chart-theme";
import { exerciseName } from "@/lib/exercise-catalog";
import { getStrengthProgression, type StrengthWorkout } from "@/lib/strength-progression";
import { measurementPoints, type DailyWeight } from "@/lib/daily-metrics";
import { Card, Field, Select } from "@/app/components/ui";

const SHOW_DOTS_MAX = 20;

export function ClientCharts({
  workouts,
  weights,
  exercises,
}: {
  workouts: StrengthWorkout[];
  weights: DailyWeight[];
  exercises: string[];
}) {
  const { t, locale, language } = useLanguage();
  const { unit, toUnit } = useUnits();
  const [selectedExercise, setSelectedExercise] = useState<string>(exercises[0] ?? "");

  const activeExercise = exercises.includes(selectedExercise) ? selectedExercise : (exercises[0] ?? "");

  const strengthSeries = useMemo(() => {
    if (!activeExercise) return [];
    const chronological = [...workouts].sort((a, b) => a.performed_on.localeCompare(b.performed_on));
    return getStrengthProgression(chronological, activeExercise, locale).map((pt) => ({
      ...pt,
      weight: Number(toUnit(pt.weight).toFixed(1)),
    }));
  }, [workouts, activeExercise, locale, toUnit]);

  const weightSeries = useMemo(() => {
    const sorted = [...weights].sort((a, b) => a.date.localeCompare(b.date));
    return measurementPoints(
      sorted.map((w) => ({ date: w.date, value: Number(toUnit(w.weight_kg).toFixed(1)) })),
      locale,
    );
  }, [weights, locale, toUnit]);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      {/* Strength Progression Chart (chartTheme: horizontal grid only, zero gradients) */}
      <Card
        variant="rule"
        pad="none"
        header={{
          title: t("Progresie forță", "Strength progression"),
          meta: (
            <span className="type-micro text-text-3">
              {t("GREUTATE (CORAL) · REP (ICE)", "WEIGHT (CORAL) · REPS (ICE)")}
            </span>
          ),
        }}
      >
        <div className="flex flex-col gap-3 pt-3">
          {exercises.length === 0 ? (
            <Card variant="well" pad="md">
              <p className="type-body-s py-4 text-center text-text-3">
                <Text
                  ro="Niciun exercițiu de forță în acest interval."
                  en="No strength exercises logged in this period."
                />
              </p>
            </Card>
          ) : (
            <>
              <Field label={t("Exercițiu", "Exercise")}>
                <Select
                  searchable
                  title={t("Selectează exercițiul", "Select exercise")}
                  value={activeExercise}
                  onChange={setSelectedExercise}
                  options={exercises.map((ex) => ({ value: ex, label: exerciseName(ex, language) }))}
                />
              </Field>

              {strengthSeries.length === 0 ? (
                <Card variant="well" pad="md">
                  <p className="type-body-s py-4 text-center text-text-3">
                    <Text
                      ro="Nu există seturi de lucru pentru acest exercițiu."
                      en="No working sets for this exercise."
                    />
                  </p>
                </Card>
              ) : (
                <Card variant="well" pad="md">
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={strengthSeries} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                        <CartesianGrid {...chartTheme.grid} />
                        <XAxis
                          dataKey="date"
                          tickLine={false}
                          axisLine={chartTheme.axis.axisLine}
                          tick={chartTheme.axis.tick}
                          dy={6}
                        />
                        <YAxis
                          yAxisId="left"
                          tickLine={false}
                          axisLine={false}
                          tick={chartTheme.axis.tick}
                          domain={[0, "auto"]}
                          unit={` ${unit}`}
                        />
                        <YAxis
                          yAxisId="right"
                          orientation="right"
                          tickLine={false}
                          axisLine={false}
                          allowDecimals={false}
                          tick={{ ...chartTheme.axis.tick, fill: chartTheme.colors.ice }}
                          domain={[0, "auto"]}
                        />
                        <Tooltip
                          cursor={chartTheme.tooltip.cursor}
                          contentStyle={chartTheme.tooltip.contentStyle}
                          labelStyle={chartTheme.tooltip.labelStyle}
                          itemStyle={chartTheme.tooltip.itemStyle}
                        />
                        <Area
                          yAxisId="left"
                          type="monotone"
                          dataKey="weight"
                          name={`${t("Greutate", "Weight")} (${unit})`}
                          stroke={chartTheme.colors.coral}
                          strokeWidth={chartTheme.series.strokeWidth}
                          fill={chartTheme.colors.coral}
                          fillOpacity={chartTheme.series.areaFillOpacity}
                          dot={
                            strengthSeries.length <= SHOW_DOTS_MAX
                              ? { r: 3, fill: chartTheme.colors.coral, stroke: chartTheme.colors.well, strokeWidth: 1.5 }
                              : false
                          }
                          activeDot={{ ...chartTheme.series.activeDot, fill: chartTheme.colors.coral }}
                          isAnimationActive={false}
                        />
                        <Line
                          yAxisId="right"
                          type="monotone"
                          dataKey="reps"
                          name={t("Repetări", "Reps")}
                          stroke={chartTheme.colors.ice}
                          strokeDasharray="4 4"
                          strokeWidth={chartTheme.series.strokeWidth}
                          dot={
                            strengthSeries.length <= SHOW_DOTS_MAX
                              ? { r: 2.5, fill: chartTheme.colors.ice, stroke: chartTheme.colors.well, strokeWidth: 1.5 }
                              : false
                          }
                          activeDot={{ ...chartTheme.series.activeDot, fill: chartTheme.colors.ice }}
                          isAnimationActive={false}
                        />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                </Card>
              )}
            </>
          )}
        </div>
      </Card>

      {/* Body Weight Chart (chartTheme: horizontal grid only, zero gradients) */}
      <Card
        variant="rule"
        pad="none"
        header={{
          title: t("Evoluție greutate corporală", "Body weight trend"),
          meta: <span className="type-micro text-text-3">{unit.toUpperCase()}</span>,
        }}
      >
        <div className="pt-3">
          {weightSeries.length === 0 ? (
            <Card variant="well" pad="md">
              <p className="type-body-s py-4 text-center text-text-3">
                <Text
                  ro="Nicio cântărire înregistrată în acest interval."
                  en="No weigh-ins logged in this period."
                />
              </p>
            </Card>
          ) : (
            <Card variant="well" pad="md">
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={weightSeries} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                    <CartesianGrid {...chartTheme.grid} />
                    <XAxis
                      dataKey="label"
                      tickLine={false}
                      axisLine={chartTheme.axis.axisLine}
                      tick={chartTheme.axis.tick}
                      dy={6}
                    />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      domain={[
                        (min: number) => Math.max(0, Math.floor(min - 1)),
                        (max: number) => Math.ceil(max + 1),
                      ]}
                      tick={chartTheme.axis.tick}
                      unit={` ${unit}`}
                    />
                    <Tooltip
                      cursor={chartTheme.tooltip.cursor}
                      contentStyle={chartTheme.tooltip.contentStyle}
                      labelStyle={chartTheme.tooltip.labelStyle}
                      itemStyle={chartTheme.tooltip.itemStyle}
                    />
                    <Area
                      type="monotone"
                      dataKey="value"
                      name={`${t("Greutate", "Weight")} (${unit})`}
                      stroke={chartTheme.colors.text}
                      strokeWidth={chartTheme.series.strokeWidth}
                      fill={chartTheme.colors.text}
                      fillOpacity={chartTheme.series.areaFillOpacity}
                      dot={
                        weightSeries.length <= SHOW_DOTS_MAX
                          ? { r: 3, fill: chartTheme.colors.text, stroke: chartTheme.colors.well, strokeWidth: 1.5 }
                          : false
                      }
                      activeDot={{ ...chartTheme.series.activeDot, fill: chartTheme.colors.text }}
                      isAnimationActive={false}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </Card>
          )}
        </div>
      </Card>
    </div>
  );
}

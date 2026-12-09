"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Plus, Target } from "lucide-react";
import { Text, useLanguage } from "@/app/components/language-provider";
import { MacroInstrument } from "@/app/components/macro-instrument";
import { Button, Card, IconButton, Screen, TextLink, buttonClass } from "@/app/components/ui";
import { clientApi } from "@/lib/api/client";
import { getUserTargets } from "@/app/meals/action";

export default function ProgressDashboardPage() {
  const { t, locale } = useLanguage();

  const [currentDate, setCurrentDate] = useState(() => new Date());
  const [isLoading, setIsLoading] = useState(true);

  const [totals, setTotals] = useState({ kcal: 0, p: 0, c: 0, f: 0, fiber: 0 });
  const [goals, setGoals] = useState({ kcal: 2200, protein: 160, carbs: 250, fat: 70, fiber: 30 });

  const [todayString] = useState(() => new Date().toISOString().split("T")[0]);
  const [yesterdayString] = useState(() => new Date(Date.now() - 86400000).toISOString().split("T")[0]);
  const dateString = currentDate.toISOString().split("T")[0];
  const isToday = dateString === todayString;

  useEffect(() => {
    let active = true;
    async function fetchDashboardData() {
      setIsLoading(true);

      type ApiMeal = {
        items: {
          consumedWeightG: number;
          totalKcal: number;
          totalProteinG: number;
          totalCarbsG: number;
          totalFatG: number;
          food: { fiberPer100g: number } | null;
        }[];
      };

      try {
        const [meals, targetsRes] = await Promise.all([
          clientApi<ApiMeal[]>(`/meals?date=${encodeURIComponent(dateString)}`),
          getUserTargets(),
        ]);

        if (!active) return;
        if (targetsRes.targets) setGoals(targetsRes.targets);

        let dayKcal = 0;
        let dayP = 0;
        let dayC = 0;
        let dayF = 0;
        let dayFiber = 0;

        meals.forEach((meal) => {
          meal.items.forEach((item) => {
            dayKcal += item.totalKcal || 0;
            dayP += item.totalProteinG || 0;
            dayC += item.totalCarbsG || 0;
            dayF += item.totalFatG || 0;

            if (item.food?.fiberPer100g) {
              dayFiber += (item.food.fiberPer100g / 100) * item.consumedWeightG;
            }
          });
        });

        setTotals({
          kcal: Math.round(dayKcal),
          p: Math.round(dayP * 10) / 10,
          c: Math.round(dayC * 10) / 10,
          f: Math.round(dayF * 10) / 10,
          fiber: Math.round(dayFiber * 10) / 10,
        });
      } catch (err) {
        console.error(err);
      } finally {
        if (active) setIsLoading(false);
      }
    }

    void fetchDashboardData();
    return () => {
      active = false;
    };
  }, [dateString]);

  const changeDate = (days: number) => {
    const newDate = new Date(currentDate);
    newDate.setDate(newDate.getDate() + days);
    setCurrentDate(newDate);
  };

  const getDisplayDate = () => {
    if (dateString === todayString) return t("Astăzi", "Today");
    if (dateString === yesterdayString) return t("Ieri", "Yesterday");
    return currentDate.toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" });
  };

  return (
    <Screen
      width="wide"
      eyebrow={dateString}
      title={<Text ro="Statistici nutriție" en="Nutrition stats" />}
      back="/meals"
      actions={
        <Link href="/meals/insert" className={buttonClass({ variant: "primary", size: "md" })}>
          <Plus className="size-4.5" strokeWidth={2} />
          <span><Text ro="Adaugă masă" en="Add meal" /></span>
        </Link>
      }
    >
      {/* Day header: ← / → IconButtons + Today ghost button (Section 4.6) */}
      <Card variant="plate" pad="sm">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <IconButton
              icon={ChevronLeft}
              label={t("Ziua anterioară", "Previous day")}
              variant="ghost"
              size="md"
              onClick={() => changeDate(-1)}
            />
            <span className="type-heading min-w-28 text-center capitalize text-text">
              {getDisplayDate()}
            </span>
            <IconButton
              icon={ChevronRight}
              label={t("Ziua următoare", "Next day")}
              variant="ghost"
              size="md"
              onClick={() => changeDate(1)}
              disabled={isToday}
            />
          </div>
          <div className="flex items-center gap-2">
            {!isToday && (
              <Button variant="ghost" size="sm" onClick={() => setCurrentDate(new Date())}>
                <Text ro="Astăzi" en="Today" />
              </Button>
            )}
            <Link
              href="/meals/progress/targets"
              className={buttonClass({ variant: "secondary", size: "sm" })}
            >
              <Target className="size-4" strokeWidth={1.75} />
              <span><Text ro="Obiective & TDEE" en="Targets & TDEE" /></span>
            </Link>
          </div>
        </div>
      </Card>

      {/* Macro Instrument: 270° arc gauge + P/C/F/Fibre bars */}
      <MacroInstrument
        kcal={totals.kcal}
        targetKcal={goals.kcal}
        protein={totals.p}
        targetProtein={goals.protein}
        carbs={totals.c}
        targetCarbs={goals.carbs}
        fat={totals.f}
        targetFat={goals.fat}
        fiber={totals.fiber}
        targetFiber={goals.fiber}
        loading={isLoading}
        footer={
          <>
            <TextLink href="/meals/history">{t("Deschide jurnalul alimentar", "Open food diary")}</TextLink>
            <TextLink href="/meals/progress/targets">{t("Ajustează țintele", "Adjust targets")}</TextLink>
          </>
        }
      />
    </Screen>
  );
}

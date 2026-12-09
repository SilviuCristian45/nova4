"use client";

// Instrument Editorial Meal Plan Viewer (Section 4.1 & 4.6):
// Print-first layout: days as rule sections, meals as tables with mono macro columns,
// daily totals in readout-s 600, preserving onLogMeal and onApplyTargets actions.

import { useState } from "react";
import Link from "next/link";
import { Check, Clock, PlusCircle, Printer, Target, Utensils } from "lucide-react";
import { Text, useLanguage } from "@/app/components/language-provider";
import { FoodLabel } from "@/app/components/food-label";
import { MealPlanExportBar } from "@/app/components/meal-plan-export-bar";
import {
  Badge,
  Button,
  Card,
  Eyebrow,
  Message,
  Readout,
  Segmented,
  buttonClass,
  cx,
} from "@/app/components/ui";
import {
  computeDayMacros,
  computeItemMacros,
  computeMealMacros,
  mealPlanGoalLabel,
  mealTypeLabel,
  type MealPlanDocument,
} from "@/lib/coach/meal-plans";

export function MealPlanViewer({
  plan,
  publicPrintMode = false,
  onLogMeal,
  onApplyTargets,
}: {
  plan: MealPlanDocument;
  publicPrintMode?: boolean;
  onLogMeal?: (mealId: string) => Promise<{ success?: boolean; error?: string }>;
  onApplyTargets?: (planId: string) => Promise<{ success?: boolean; error?: string }>;
}) {
  const { t, locale } = useLanguage();
  const [selectedDayIdx, setSelectedDayIdx] = useState(0);
  const [loggingMealId, setLoggingMealId] = useState<string | null>(null);
  const [loggedMeals, setLoggedMeals] = useState<Record<string, boolean>>({});
  const [applyingTargets, setApplyingTargets] = useState(false);
  const [targetsApplied, setTargetsApplied] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const safeIdx = Math.min(selectedDayIdx, Math.max(0, plan.days.length - 1));
  const visibleDays = publicPrintMode ? plan.days : plan.days[safeIdx] ? [plan.days[safeIdx]] : [];

  const hasTargets =
    plan.targetKcal !== null ||
    plan.targetProteinG !== null ||
    plan.targetCarbsG !== null ||
    plan.targetFatG !== null ||
    plan.targetFiberG !== null ||
    plan.waterLiters !== null;

  const hasMacroTargetsToApply =
    plan.targetKcal !== null ||
    plan.targetProteinG !== null ||
    plan.targetCarbsG !== null ||
    plan.targetFatG !== null;

  const updatedLabel = new Date(plan.updatedAt).toLocaleDateString(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  async function handleLogMeal(mealId: string) {
    if (!onLogMeal) return;
    setLoggingMealId(mealId);
    setActionError(null);
    try {
      const res = await onLogMeal(mealId);
      if (res.error) {
        setActionError(res.error);
        return;
      }
      setLoggedMeals((prev) => ({ ...prev, [mealId]: true }));
    } finally {
      setLoggingMealId(null);
    }
  }

  async function handleApplyTargets() {
    if (!onApplyTargets) return;
    setApplyingTargets(true);
    setActionError(null);
    try {
      const res = await onApplyTargets(plan.id);
      if (res.error) {
        setActionError(res.error);
        return;
      }
      setTargetsApplied(true);
    } finally {
      setApplyingTargets(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Editorial header block */}
      <Card variant="plate" pad="lg">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="accent">{mealPlanGoalLabel(plan.goal, t)}</Badge>
              <Badge tone="outline">
                {t("ANTRENOR", "COACH")}: {plan.coachName}
              </Badge>
            </div>
            <h2 className="type-title-l text-text">{plan.title}</h2>
            <p className="type-micro text-text-3">
              {t("ACTUALIZAT", "UPDATED")} · {updatedLabel}
            </p>
          </div>

          {publicPrintMode && (
            <Button
              variant="secondary"
              size="sm"
              icon={Printer}
              onClick={() => window.print()}
              className="no-print"
            >
              {t("Tipărește", "Print")}
            </Button>
          )}
        </div>

        {plan.description && (
          <p className="type-body whitespace-pre-line text-text-2">{plan.description}</p>
        )}

        {hasTargets && (
          <Card variant="well" pad="none">
            <div className="grid grid-cols-2 divide-y divide-line sm:grid-cols-3 sm:divide-x md:grid-cols-6 md:divide-y-0">
              {plan.targetKcal !== null && (
                <div className="p-3">
                  <Readout label={t("CALORII", "KCAL")} value={plan.targetKcal} size="m" />
                </div>
              )}
              {plan.targetProteinG !== null && (
                <div className="p-3">
                  <Readout label={t("PROTEINE", "PROTEIN")} value={plan.targetProteinG} unit="G" size="m" tone="coral" />
                </div>
              )}
              {plan.targetCarbsG !== null && (
                <div className="p-3">
                  <Readout label={t("CARBO", "CARBS")} value={plan.targetCarbsG} unit="G" size="m" tone="ice" />
                </div>
              )}
              {plan.targetFatG !== null && (
                <div className="p-3">
                  <Readout label={t("GRĂSIMI", "FAT")} value={plan.targetFatG} unit="G" size="m" tone="lilac" />
                </div>
              )}
              {plan.targetFiberG !== null && (
                <div className="p-3">
                  <Readout label={t("FIBRE", "FIBER")} value={plan.targetFiberG} unit="G" size="m" />
                </div>
              )}
              {plan.waterLiters !== null && (
                <div className="p-3">
                  <Readout label={t("APĂ", "WATER")} value={plan.waterLiters} unit="L" size="m" />
                </div>
              )}
            </div>
          </Card>
        )}

        {onApplyTargets && hasMacroTargetsToApply && (
          <div className="no-print flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              icon={targetsApplied ? Check : Target}
              loading={applyingTargets}
              onClick={() => void handleApplyTargets()}
            >
              {targetsApplied ? (
                <Text ro="Obiective zilnice aplicate" en="Daily goals applied" />
              ) : (
                <Text ro="Aplică drept obiectivele mele zilnice" en="Apply as my daily goals" />
              )}
            </Button>
          </div>
        )}
      </Card>

      {!publicPrintMode && <MealPlanExportBar plan={plan} compact />}

      {actionError && <Message tone="red">{actionError}</Message>}

      {/* Day switcher (interactive in-app mode) */}
      {!publicPrintMode && plan.days.length > 1 && (
        <div className="no-print">
          <Segmented
            size="sm"
            scroll
            label={t("Zile plan alimentar", "Meal plan days")}
            value={String(safeIdx)}
            onChange={(val) => setSelectedDayIdx(Number(val))}
            options={plan.days.map((d, idx) => ({ value: String(idx), label: d.title }))}
          />
        </div>
      )}

      {/* Days as editorial rule sections */}
      {visibleDays.map((day) => {
        const dayMacros = computeDayMacros(day.meals);
        return (
          <section key={day.id} className="flex flex-col gap-5 border-t border-line pt-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h3 className="type-title text-text">{day.title}</h3>
                {day.notes && <p className="type-body-s mt-1 text-text-2">{day.notes}</p>}
              </div>
              <div className="type-readout-s flex flex-wrap items-center gap-3 font-semibold text-text">
                <span>{dayMacros.kcal} KCAL</span>
                <span className="text-coral">P {dayMacros.protein}g</span>
                <span className="text-ice">C {dayMacros.carbs}g</span>
                <span className="text-lilac">
                  {t("G", "F")} {dayMacros.fat}g
                </span>
              </div>
            </div>

            {day.meals.length === 0 ? (
              <p className="type-body-s text-text-3">
                <Text ro="Nicio masă configurată pentru această zi." en="No meals configured for this day." />
              </p>
            ) : (
              day.meals.map((meal) => {
                const mealMacros = computeMealMacros(meal.items);
                const isLogged = Boolean(loggedMeals[meal.id]);
                return (
                  <div key={meal.id} className="print-break-inside-avoid flex flex-col gap-3">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Eyebrow>{mealTypeLabel(meal.mealType, t, meal.position)}</Eyebrow>
                        <h4 className="type-heading text-text">{meal.title}</h4>
                        {meal.timeLabel && (
                          <span className="type-micro inline-flex items-center gap-1 text-text-3">
                            <Clock className="size-3" strokeWidth={1.75} />
                            {meal.timeLabel}
                          </span>
                        )}
                      </div>
                      <span className="type-readout-s text-text-2">{mealMacros.kcal} kcal</span>
                    </div>

                    {meal.items.length > 0 && (
                      <div className="overflow-x-auto border-y border-line">
                        <table className="w-full border-collapse text-left">
                          <thead>
                            <tr className="border-b border-line">
                              <th className="type-micro py-2 pr-3 text-text-3">{t("ALIMENT", "FOOD")}</th>
                              <th className="type-micro px-2 py-2 text-right text-text-3">G</th>
                              <th className="type-micro px-2 py-2 text-right text-text-3">KCAL</th>
                              <th className="type-micro px-2 py-2 text-right text-coral">P</th>
                              <th className="type-micro px-2 py-2 text-right text-ice">C</th>
                              <th className="type-micro py-2 pl-2 text-right text-lilac">{t("G", "F")}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {meal.items.map((item, idx) => {
                              const m = computeItemMacros(item);
                              return (
                                <tr key={item.id} className={cx("h-11", idx > 0 && "border-t border-line")}>
                                  <td className="type-body py-2 pr-3 text-text">
                                    <FoodLabel value={item.name} />
                                    {item.brand && (
                                      <span className="type-body-s ml-1.5 text-text-3">({item.brand})</span>
                                    )}
                                    {item.notes && <p className="type-body-s text-text-2">{item.notes}</p>}
                                  </td>
                                  <td className="type-readout-s px-2 py-2 text-right text-text-2">{item.grams}</td>
                                  <td className="type-readout-s px-2 py-2 text-right text-text">{m.kcal}</td>
                                  <td className="type-readout-s px-2 py-2 text-right text-text-2">{m.protein}</td>
                                  <td className="type-readout-s px-2 py-2 text-right text-text-2">{m.carbs}</td>
                                  <td className="type-readout-s py-2 pl-2 text-right text-text-2">{m.fat}</td>
                                </tr>
                              );
                            })}
                            <tr className="h-11 border-t border-line-strong">
                              <td className="type-micro py-2 pr-3 text-text-3">{t("TOTAL MASĂ", "MEAL TOTAL")}</td>
                              <td />
                              <td className="type-readout-s px-2 py-2 text-right font-semibold text-text">
                                {mealMacros.kcal}
                              </td>
                              <td className="type-readout-s px-2 py-2 text-right font-semibold text-coral">
                                {mealMacros.protein}
                              </td>
                              <td className="type-readout-s px-2 py-2 text-right font-semibold text-ice">
                                {mealMacros.carbs}
                              </td>
                              <td className="type-readout-s py-2 pl-2 text-right font-semibold text-lilac">
                                {mealMacros.fat}
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    )}

                    {meal.notes && (
                      <p className="type-body-s text-text-2">
                        <span className="font-medium text-text">
                          <Text ro="Notă: " en="Note: " />
                        </span>
                        {meal.notes}
                      </p>
                    )}

                    {onLogMeal && meal.items.length > 0 && (
                      <div className="no-print flex flex-wrap items-center justify-between gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          icon={isLogged ? Check : PlusCircle}
                          loading={loggingMealId === meal.id}
                          disabled={loggingMealId !== null}
                          onClick={() => void handleLogMeal(meal.id)}
                        >
                          {isLogged ? (
                            <Text ro="Masă înregistrată azi" en="Meal logged today" />
                          ) : (
                            <Text ro="Loghează această masă azi" en="Log this meal today" />
                          )}
                        </Button>
                        {isLogged && (
                          <Link
                            href="/meals/history"
                            className={buttonClass({ variant: "ghost", size: "sm" })}
                          >
                            <Utensils className="size-4" strokeWidth={1.75} />
                            <Text ro="Vezi jurnalul" en="View diary" />
                          </Link>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}

            {/* Daily totals strip */}
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-t border-line-strong pt-3">
              <Eyebrow>{t("TOTAL ZILNIC", "DAILY TOTAL")}</Eyebrow>
              <div className="type-readout-s flex flex-wrap items-center gap-4 font-semibold text-text">
                <span>{dayMacros.kcal} KCAL</span>
                <span className="text-coral">P {dayMacros.protein} G</span>
                <span className="text-ice">C {dayMacros.carbs} G</span>
                <span className="text-lilac">
                  {t("G", "F")} {dayMacros.fat} G
                </span>
              </div>
            </div>
          </section>
        );
      })}

      {/* General Coach Guidelines */}
      {plan.notes && (
        <Card variant="rule" header={{ title: t("Recomandări generale", "General guidelines") }} className="print-break-inside-avoid">
          <p className="type-body whitespace-pre-line pt-3 text-text-2">{plan.notes}</p>
        </Card>
      )}
    </div>
  );
}

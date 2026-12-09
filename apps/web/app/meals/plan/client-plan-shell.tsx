"use client";

import { useState } from "react";
import { MealPlanViewer } from "@/app/components/meal-plan-viewer";
import { useLanguage } from "@/app/components/language-provider";
import { Segmented } from "@/app/components/ui";
import type { MealPlanDocument } from "@/lib/coach/meal-plans";
import { applyMealPlanTargetsAction, logPlanMealTodayAction } from "./actions";

export function ClientMealPlanShell({ plans }: { plans: MealPlanDocument[] }) {
  const { t } = useLanguage();
  const [selectedId, setSelectedId] = useState(plans[0]?.id ?? "");
  const activePlan = plans.find((p) => p.id === selectedId) ?? plans[0];

  if (!activePlan) return null;

  return (
    <div className="flex flex-col gap-5">
      {plans.length > 1 && (
        <div className="no-print">
          <Segmented
            label={t("Plan alimentar", "Meal plan")}
            size="sm"
            scroll
            value={activePlan.id}
            onChange={setSelectedId}
            options={plans.map((p) => ({ value: p.id, label: p.title }))}
          />
        </div>
      )}

      <MealPlanViewer
        key={activePlan.id}
        plan={activePlan}
        onLogMeal={logPlanMealTodayAction}
        onApplyTargets={applyMealPlanTargetsAction}
      />
    </div>
  );
}

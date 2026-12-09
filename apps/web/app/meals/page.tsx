import Link from "next/link";
import {
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  ClipboardList,
  Plus,
  Target,
  Utensils,
} from "lucide-react";
import { Text } from "@/app/components/language-provider";
import { MacroInstrument } from "@/app/components/macro-instrument";
import { getLanguage } from "@/app/language";
import { localDate } from "@/lib/daily-metrics";
import { getSessionUser, serverApi } from "@/lib/api/server";
import { getUserTargets } from "./action";
import { Badge, Card, Screen, TextLink, buttonClass } from "@/app/components/ui";

export const dynamic = "force-dynamic";

interface ApiMeal {
  id: string;
  items: {
    totalKcal: number;
    totalProteinG: number;
    totalCarbsG: number;
    totalFatG: number;
  }[];
}

interface ApiMealPlan {
  id: string;
  title: string;
  targetKcal: number | null;
  coachName: string;
}

export default async function MealsHubPage() {
  const { t, locale } = await getLanguage();
  const user = await getSessionUser();

  let kcal = 0;
  let protein = 0;
  let carbs = 0;
  let fat = 0;
  let mealCount = 0;
  let goal = 0;
  let goalProtein = 0;
  let goalCarbs = 0;
  let goalFat = 0;
  let activePlan: { id: string; title: string; target_kcal: number | null; coachName: string } | null = null;

  if (user) {
    const [meals, targets, mealPlans] = await Promise.all([
      serverApi<ApiMeal[]>(`/meals?date=${encodeURIComponent(localDate())}`).catch(() => []),
      getUserTargets(),
      serverApi<ApiMealPlan[]>("/meals/plan").catch(() => []),
    ]);
    for (const meal of meals) {
      for (const item of meal.items ?? []) {
        kcal += Number(item.totalKcal) || 0;
        protein += Number(item.totalProteinG) || 0;
        carbs += Number(item.totalCarbsG) || 0;
        fat += Number(item.totalFatG) || 0;
      }
    }
    kcal = Math.round(kcal);
    protein = Math.round(protein);
    carbs = Math.round(carbs);
    fat = Math.round(fat);
    mealCount = meals.length;
    goal = Number(targets.targets?.kcal) || 0;
    goalProtein = Number(targets.targets?.protein) || 0;
    goalCarbs = Number(targets.targets?.carbs) || 0;
    goalFat = Number(targets.targets?.fat) || 0;

    const firstPlan = mealPlans[0];
    if (firstPlan) {
      activePlan = {
        id: firstPlan.id,
        title: firstPlan.title,
        target_kcal: firstPlan.targetKcal ?? null,
        coachName: firstPlan.coachName?.trim() || t("Antrenor", "Coach"),
      };
    }
  }

  const todayEyebrow = new Date().toLocaleDateString(locale, {
    weekday: "long",
    day: "numeric",
    month: "short",
  });

  const navTiles = [
    {
      href: "/meals/history",
      icon: CalendarDays,
      title: t("Istoric mese", "Meal history"),
      subtitle: t("Jurnalul tău alimentar zilnic", "Your daily food diary"),
    },
    {
      href: "/meals/progress",
      icon: BarChart3,
      title: t("Statistici & macro", "Stats & macros"),
      subtitle: t("Tendințe calorii și macronutrienți", "Calorie and macro trends"),
    },
    {
      href: "/meals/progress/targets",
      icon: Target,
      title: t("Obiective & TDEE", "Targets & TDEE"),
      subtitle: t("Calorii și macro zilnice adaptive", "Adaptive daily macro targets"),
    },
    {
      href: "/meals/plan",
      icon: ClipboardList,
      title: t("Plan alimentar", "Meal plan"),
      subtitle: t("Planul de la antrenor & export PDF", "Coach meal plan & PDF export"),
    },
  ];

  return (
    <Screen
      width="wide"
      eyebrow={todayEyebrow}
      title={<Text ro="Nutriție" en="Nutrition" />}
      actions={
        <Link href="/meals/insert" className={buttonClass({ variant: "primary", size: "md" })}>
          <Plus className="size-4.5" strokeWidth={2} />
          <span><Text ro="Adaugă masă" en="Add meal" /></span>
        </Link>
      }
    >
      {/* Today's Macro Instrument (L2 well: 270° kcal gauge + P/C/F bars) */}
      <Card
        variant="rule"
        pad="none"
        header={{
          title: t("Azi", "Today"),
          meta: (
            <Badge tone="neutral">
              {mealCount}{" "}
              {t(mealCount === 1 ? "MASĂ" : "MESE", mealCount === 1 ? "MEAL" : "MEALS")}
            </Badge>
          ),
          action: <TextLink href="/meals/progress">{t("Analiză completă", "Full analytics")}</TextLink>,
        }}
      >
        <div className="flex flex-col gap-4 pt-3">
          <MacroInstrument
            kcal={kcal}
            targetKcal={goal}
            protein={protein}
            targetProtein={goalProtein}
            carbs={carbs}
            targetCarbs={goalCarbs}
            fat={fat}
            targetFat={goalFat}
            footer={
              <>
                <Link href="/meals/history" className={buttonClass({ variant: "secondary", size: "sm" })}>
                  <span><Text ro="Vezi mesele de azi" en="View today's log" /></span>
                  <ArrowUpRight className="size-4 text-text-3" strokeWidth={1.75} />
                </Link>
                <TextLink href="/meals/progress/targets">
                  {t("Editează obiectivele", "Edit targets")}
                </TextLink>
              </>
            }
          />
        </div>
      </Card>

      {/* Active coach meal plan (rule section) */}
      {activePlan && (
        <Card
          variant="rule"
          pad="none"
          header={{
            title: t("Plan alimentar activ", "Active meal plan"),
            meta: activePlan.target_kcal !== null ? (
              <Badge tone="accent">{activePlan.target_kcal} KCAL</Badge>
            ) : undefined,
            action: (
              <Link href="/meals/plan" className={buttonClass({ variant: "secondary", size: "sm" })}>
                <Utensils className="size-4" strokeWidth={1.75} />
                <span><Text ro="Deschide & PDF" en="Open & PDF" /></span>
              </Link>
            ),
          }}
        >
          <div className="flex flex-col gap-1 pt-2">
            <h2 className="type-title text-text">{activePlan.title}</h2>
            <p className="type-body-s text-text-2">
              {t("Antrenor", "Coach")}: <span className="font-medium text-text">{activePlan.coachName}</span>
            </p>
          </div>
        </Card>
      )}

      {/* Navigation instruments: single L1 plate divided by hairlines (Law 4: rules before boxes) */}
      <Card
        variant="rule"
        pad="none"
        header={{ title: t("Instrumente nutriție", "Nutrition tools") }}
      >
        <div className="pt-3">
          <Card variant="plate" pad="none">
            <div className="grid grid-cols-1 divide-y divide-line sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
              {navTiles.map((tile, idx) => {
                const Icon = tile.icon;
                return (
                  <Link
                    key={tile.href}
                    href={tile.href}
                    className={`group flex flex-col justify-between gap-3 p-4 transition-[background-color,transform] dur-fast hover:bg-control/50 active:translate-y-px sm:p-5 ${
                      idx >= 2 ? "sm:border-t sm:border-line lg:border-t-0" : ""
                    } ${idx % 2 === 1 ? "sm:border-l sm:border-line lg:border-l-0" : ""}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-text">
                        <Icon className="size-4.5 shrink-0 text-text-3 group-hover:text-accent-text" strokeWidth={1.75} />
                        <span className="type-heading text-text">{tile.title}</span>
                      </span>
                      <ArrowUpRight className="size-4 shrink-0 text-text-3 group-hover:text-text" strokeWidth={1.75} />
                    </div>
                    <span className="type-body-s text-text-2">{tile.subtitle}</span>
                  </Link>
                );
              })}
            </div>
          </Card>
        </div>
      </Card>
    </Screen>
  );
}

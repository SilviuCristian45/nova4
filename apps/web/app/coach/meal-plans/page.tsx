import Link from "next/link";
import { Globe, Plus, User, Utensils } from "lucide-react";
import { Text } from "@/app/components/language-provider";
import { getLanguage } from "@/app/language";
import { requireCoach } from "@/lib/coach/auth";
import { serverApi } from "@/lib/api/server";
import {
  mealPlanGoalLabel,
  mealPlanStatusLabel,
  type MealPlanGoal,
  type MealPlanStatus,
} from "@/lib/coach/meal-plans";
import { Badge, Card, Empty, Message, Screen, buttonClass } from "@/app/components/ui";

export const dynamic = "force-dynamic";

interface ApiCoachMealPlanListItem {
  id: string;
  assignedClientId: string | null;
  clientName: string | null;
  title: string;
  description: string | null;
  goal: MealPlanGoal;
  status: MealPlanStatus;
  targetKcal: number | null;
  targetProteinG: number | null;
  targetCarbsG: number | null;
  targetFatG: number | null;
  shareToken: string | null;
  updatedAt: string;
  days?: { id: string; meals?: { id: string }[] }[];
}

const statusTone: Record<MealPlanStatus, "accent" | "gold" | "neutral"> = {
  active: "accent",
  draft: "gold",
  archived: "neutral",
};

export default async function CoachMealPlansPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string }>;
}) {
  const { t } = await getLanguage();
  await requireCoach();
  const { filter: rawFilter } = await searchParams;
  const filter =
    rawFilter === "templates" ||
    rawFilter === "assigned" ||
    rawFilter === "active" ||
    rawFilter === "draft" ||
    rawFilter === "archived"
      ? rawFilter
      : "all";

  let allPlans: ApiCoachMealPlanListItem[] = [];
  let loadError: string | null = null;
  try {
    allPlans = await serverApi<ApiCoachMealPlanListItem[]>("/coach/meal-plans");
  } catch (err) {
    loadError = err instanceof Error ? err.message : t("Eroare la încărcare.", "Failed to load.");
  }

  const plans = allPlans.filter((p) => {
    if (filter === "templates") return p.assignedClientId === null;
    if (filter === "assigned") return p.assignedClientId !== null;
    if (filter !== "all") return p.status === filter;
    return true;
  });

  const filterHref = (next: string) =>
    next === "all" ? "/coach/meal-plans" : `/coach/meal-plans?filter=${next}`;

  const filterOptions: { key: string; label: string }[] = [
    { key: "all", label: t("Toate", "All") },
    { key: "templates", label: t("Șabloane", "Templates") },
    { key: "assigned", label: t("Asignate", "Assigned") },
    { key: "active", label: mealPlanStatusLabel("active", t) },
    { key: "draft", label: mealPlanStatusLabel("draft", t) },
    { key: "archived", label: mealPlanStatusLabel("archived", t) },
  ];

  return (
    <Screen
      width="wide"
      back="/coach"
      eyebrow={`${plans.length} ${t("PLANURI", "PLANS")}`}
      title={<Text ro="Planuri alimentare" en="Meal plans" />}
      actions={
        <Link href="/coach/meal-plans/new" className={buttonClass({ variant: "primary", size: "md" })}>
          <Plus className="size-4.5" strokeWidth={2} />
          <span><Text ro="Plan nou" en="New plan" /></span>
        </Link>
      }
    >
      <nav
        aria-label={t("Filtrează planuri", "Filter meal plans")}
        className="inline-flex w-fit max-w-full flex-wrap gap-1 rounded-md border border-line bg-well p-1"
      >
        {filterOptions.map((item) => {
          const active = filter === item.key;
          return (
            <Link
              key={item.key}
              href={filterHref(item.key)}
              aria-current={active ? "page" : undefined}
              className={`type-body-s inline-flex min-h-8 items-center rounded-seg px-3 font-medium transition-[background-color,color] dur-fast ${
                active
                  ? "border border-line-strong bg-segment-indicator text-text shadow-plate"
                  : "text-text-2 hover:text-text"
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>

      {loadError ? (
        <Message tone="red">{loadError}</Message>
      ) : plans.length === 0 ? (
        <Empty icon={Utensils} title={<Text ro="Niciun plan alimentar" en="No meal plans" />}>
          <Text
            ro="Nu ai încă planuri alimentare în această categorie."
            en="You have no meal plans in this category yet."
          />
        </Empty>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {plans.map((plan) => {
            const days = plan.days ?? [];
            const mealCount = days.reduce((sum, d) => sum + (d.meals?.length ?? 0), 0);
            const clientLabel = plan.assignedClientId
              ? plan.clientName?.trim() || `${t("Client", "Client")} #${plan.assignedClientId.slice(0, 6)}`
              : null;

            return (
              <Card
                key={plan.id}
                variant="plate"
                pad="md"
                header={{
                  title: plan.title,
                  action: (
                    <Badge tone={statusTone[plan.status]}>
                      {mealPlanStatusLabel(plan.status, t)}
                    </Badge>
                  ),
                }}
                footer={
                  <div className="flex flex-wrap gap-2">
                    <Link
                      href={`/coach/meal-plans/${plan.id}`}
                      className={buttonClass({ variant: "secondary", size: "sm" })}
                    >
                      <Text ro="Editează & PDF" en="Edit & PDF" />
                    </Link>
                    {plan.assignedClientId && (
                      <Link
                        href={`/coach/clients/${plan.assignedClientId}?tab=nutrition`}
                        className={buttonClass({ variant: "ghost", size: "sm" })}
                      >
                        <Text ro="Fișa client" en="Client profile" />
                      </Link>
                    )}
                  </div>
                }
              >
                {plan.description && (
                  <p className="type-body-s line-clamp-2 text-text-2">{plan.description}</p>
                )}

                <div className="flex flex-wrap gap-1.5">
                  <Badge tone="ice">{mealPlanGoalLabel(plan.goal, t)}</Badge>
                  <Badge tone="outline">
                    {days.length} {t(days.length === 1 ? "ZI" : "ZILE", days.length === 1 ? "DAY" : "DAYS")}
                  </Badge>
                  <Badge tone="outline">
                    {mealCount} {t(mealCount === 1 ? "MASĂ" : "MESE", mealCount === 1 ? "MEAL" : "MEALS")}
                  </Badge>
                  {clientLabel ? (
                    <Badge tone="lilac">
                      <User className="size-3" strokeWidth={1.75} />
                      {clientLabel}
                    </Badge>
                  ) : (
                    <Badge tone="gold">
                      <Text ro="ȘABLON" en="TEMPLATE" />
                    </Badge>
                  )}
                  {plan.shareToken && (
                    <Badge tone="accent">
                      <Globe className="size-3" strokeWidth={1.75} />
                      <Text ro="LINK PUBLIC" en="PUBLIC LINK" />
                    </Badge>
                  )}
                </div>

                {(plan.targetKcal !== null || plan.targetProteinG !== null) && (
                  <Card variant="well" pad="sm">
                    <div className="type-micro flex flex-wrap items-center gap-x-3 gap-y-1">
                      {plan.targetKcal !== null && (
                        <span className="text-text">{plan.targetKcal} KCAL</span>
                      )}
                      {plan.targetProteinG !== null && (
                        <span className="text-coral">P {plan.targetProteinG}G</span>
                      )}
                      {plan.targetCarbsG !== null && (
                        <span className="text-ice">C {plan.targetCarbsG}G</span>
                      )}
                      {plan.targetFatG !== null && (
                        <span className="text-lilac">{t("G", "F")} {plan.targetFatG}G</span>
                      )}
                    </div>
                  </Card>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </Screen>
  );
}

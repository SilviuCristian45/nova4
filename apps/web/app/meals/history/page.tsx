"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Plus, Search, Utensils } from "lucide-react";
import { Text, useLanguage } from "@/app/components/language-provider";
import { FoodLabel } from "@/app/components/food-label";
import {
  Button,
  Card,
  Empty,
  IconButton,
  Input,
  Readout,
  Screen,
  buttonClass,
} from "@/app/components/ui";
import { clientApi } from "@/lib/api/client";

const MEAL_LABELS: Record<string, string> = {
  Breakfast: "Mic Dejun",
  Lunch: "Prânz",
  Dinner: "Cină",
  Snack: "Gustare",
};

const ITEMS_PER_PAGE = 5;

interface HistoryFoodItem {
  id: string;
  name: string;
  brand?: string | null;
  weight: number;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
}

interface HistoryMeal {
  id: string;
  mealType: string;
  createdAt: string;
  items: HistoryFoodItem[];
  totals: {
    kcal: number;
    protein: number;
    carbs: number;
    fat: number;
  };
}

interface HistoryDay {
  totalKcal: number;
  totalP: number;
  totalC: number;
  totalF: number;
  mealsList: HistoryMeal[];
}

export default function MealsHistoryPage() {
  const { t, locale } = useLanguage();

  const [isLoading, setIsLoading] = useState(true);
  const [allHistoryData, setAllHistoryData] = useState<Record<string, HistoryDay>>({});

  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  async function fetchHistory(isManualFilter = false) {
    setIsLoading(true);

    let fetchStart = startDate;
    let fetchEnd = endDate;

    if (!fetchStart || !fetchEnd) {
      const today = new Date();
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(today.getDate() - 30);

      fetchEnd = fetchEnd || today.toISOString().split("T")[0];
      fetchStart = fetchStart || thirtyDaysAgo.toISOString().split("T")[0];
    }

    type ApiMeal = {
      id: string;
      performedOn: string;
      mealType: string;
      createdAt: string;
      items: {
        id: string;
        consumedWeightG: number;
        totalKcal: number;
        totalProteinG: number;
        totalCarbsG: number;
        totalFatG: number;
        food: { name: string; brand: string | null; fiberPer100g: number } | null;
      }[];
    };

    let meals: ApiMeal[];
    try {
      const q = new URLSearchParams({ from: fetchStart, to: fetchEnd });
      meals = await clientApi<ApiMeal[]>(`/meals?${q.toString()}`);
    } catch (error) {
      console.error("Eroare la preluarea istoricului:", error);
      setIsLoading(false);
      return;
    }

    const grouped: Record<string, HistoryDay> = {};

    meals.forEach((meal) => {
      const date = meal.performedOn;

      if (!grouped[date]) {
        grouped[date] = {
          totalKcal: 0,
          totalP: 0,
          totalC: 0,
          totalF: 0,
          mealsList: [],
        };
      }

      const items: HistoryFoodItem[] = (meal.items || []).map((item) => {
        const fiber = item.food?.fiberPer100g
          ? (item.food.fiberPer100g / 100) * item.consumedWeightG
          : 0;

        return {
          id: item.id,
          name: item.food?.name || "",
          brand: item.food?.brand,
          weight: item.consumedWeightG,
          kcal: Number(item.totalKcal) || 0,
          protein: Number(item.totalProteinG) || 0,
          carbs: Number(item.totalCarbsG) || 0,
          fat: Number(item.totalFatG) || 0,
          fiber: Math.round(fiber * 10) / 10,
        };
      });

      const mealTotalKcal = items.reduce((sum, it) => sum + it.kcal, 0);
      const mealTotalProtein = items.reduce((sum, it) => sum + it.protein, 0);
      const mealTotalCarbs = items.reduce((sum, it) => sum + it.carbs, 0);
      const mealTotalFat = items.reduce((sum, it) => sum + it.fat, 0);

      grouped[date].mealsList.push({
        id: meal.id,
        mealType: meal.mealType,
        createdAt: meal.createdAt,
        items,
        totals: {
          kcal: Math.round(mealTotalKcal),
          protein: Math.round(mealTotalProtein * 10) / 10,
          carbs: Math.round(mealTotalCarbs * 10) / 10,
          fat: Math.round(mealTotalFat * 10) / 10,
        },
      });

      grouped[date].totalKcal += mealTotalKcal;
      grouped[date].totalP += mealTotalProtein;
      grouped[date].totalC += mealTotalCarbs;
      grouped[date].totalF += mealTotalFat;
    });

    setAllHistoryData(grouped);

    const sortedDates = Object.keys(grouped).sort((a, b) => new Date(b).getTime() - new Date(a).getTime());
    setTotalPages(Math.ceil(sortedDates.length / ITEMS_PER_PAGE) || 1);

    if (isManualFilter) setPage(1);

    setIsLoading(false);
  }

  useEffect(() => {
    const id = window.setTimeout(() => {
      void fetchHistory();
    }, 0);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const displayedDates = useMemo(() => {
    const sortedDates = Object.keys(allHistoryData).sort(
      (a, b) => new Date(b).getTime() - new Date(a).getTime(),
    );
    const startIndex = (page - 1) * ITEMS_PER_PAGE;
    const endIndex = startIndex + ITEMS_PER_PAGE;
    return sortedDates.slice(startIndex, endIndex);
  }, [page, allHistoryData]);

  const formatDate = (dateString: string) => {
    const options: Intl.DateTimeFormatOptions = {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    };
    return new Date(dateString).toLocaleDateString(locale, options);
  };

  // Single day detail view (Section 4.6 item 3: rule sections per meal)
  if (selectedDate && allHistoryData[selectedDate]) {
    const day = allHistoryData[selectedDate];
    return (
      <Screen
        width="wide"
        eyebrow={`${day.mealsList.length} ${t(day.mealsList.length === 1 ? "MASĂ" : "MESE", day.mealsList.length === 1 ? "MEAL" : "MEALS")}`}
        title={<span className="capitalize">{formatDate(selectedDate)}</span>}
        actions={
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => setSelectedDate(null)}>
              <Text ro="Înapoi la istoric" en="Back to history" />
            </Button>
            <Link href="/meals/insert" className={buttonClass({ variant: "primary", size: "sm" })}>
              <Plus className="size-4" strokeWidth={2} />
              <span><Text ro="Adaugă masă" en="Add meal" /></span>
            </Link>
          </div>
        }
      >
        {/* Daily total strip (L2 well divided by hairlines) */}
        <Card variant="well" pad="none">
          <div className="grid grid-cols-2 divide-y divide-line sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            <div className="p-4">
              <Readout
                label={t("TOTAL ZILNIC", "DAILY TOTAL")}
                value={Math.round(day.totalKcal).toLocaleString(locale)}
                unit="KCAL"
                size="m"
              />
            </div>
            <div className="border-l border-line p-4 sm:border-l-0">
              <Readout
                label={t("PROTEINE", "PROTEIN")}
                value={Math.round(day.totalP)}
                unit="G"
                size="m"
                tone="coral"
              />
            </div>
            <div className="p-4">
              <Readout
                label={t("CARBOHIDRAȚI", "CARBS")}
                value={Math.round(day.totalC)}
                unit="G"
                size="m"
                tone="ice"
              />
            </div>
            <div className="border-l border-line p-4 sm:border-l-0">
              <Readout
                label={t("GRĂSIMI", "FAT")}
                value={Math.round(day.totalF)}
                unit="G"
                size="m"
                tone="lilac"
              />
            </div>
          </div>
        </Card>

        {/* Meals as rule sections (Section 4.6 item 3) */}
        <div className="flex flex-col gap-6">
          {day.mealsList.map((meal, index) => {
            const typeLabel = MEAL_LABELS[meal.mealType]
              ? t(MEAL_LABELS[meal.mealType], meal.mealType)
              : meal.mealType;
            return (
              <Card
                key={meal.id}
                variant="rule"
                pad="none"
                header={{
                  title: `${typeLabel} · ${t("Masa", "Meal")} ${index + 1}`,
                  meta: (
                    <span className="type-readout-s text-text">
                      {meal.totals.kcal} <span className="text-text-3">KCAL</span>
                    </span>
                  ),
                  action: (
                    <Link
                      href="/meals/insert"
                      className={buttonClass({ variant: "ghost", size: "sm" })}
                    >
                      <Plus className="size-4" strokeWidth={1.75} />
                      <span><Text ro="Adaugă" en="Add" /></span>
                    </Link>
                  ),
                }}
              >
                <ul className="divide-y divide-line pt-1">
                  {meal.items.map((item) => (
                    <li key={item.id} className="flex items-start justify-between gap-4 py-3">
                      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="type-body line-clamp-2 font-medium text-text">
                          <FoodLabel value={item.name || t("Necunoscut", "Unknown")} />
                        </span>
                        <span className="type-micro text-text-3">
                          {item.weight} G
                          {item.brand && item.brand !== "Fără Brand"
                            ? ` · ${item.brand === "Creat Manual" ? t("CREAT MANUAL", "CUSTOM FOOD") : item.brand}`
                            : ""}
                        </span>
                        <span className="type-micro text-text-3">
                          <span className="text-coral">P {item.protein}G</span>
                          {" · "}
                          <span className="text-ice">C {item.carbs}G</span>
                          {" · "}
                          <span className="text-lilac">{t("G", "F")} {item.fat}G</span>
                          {item.fiber > 0 ? ` · ${t("FIBRE", "FIBRE")} ${item.fiber}G` : ""}
                        </span>
                      </div>
                      <span className="type-readout-s shrink-0 text-right text-text">
                        {Math.round(item.kcal)} <span className="text-text-3">KCAL</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </Card>
            );
          })}
        </div>
      </Screen>
    );
  }

  return (
    <Screen
      width="wide"
      eyebrow={t("JURNAL ALIMENTAR", "FOOD DIARY")}
      title={<Text ro="Istoric mese" en="Meal history" />}
      back="/meals"
      actions={
        <Link href="/meals/insert" className={buttonClass({ variant: "primary", size: "md" })}>
          <Plus className="size-4.5" strokeWidth={2} />
          <span><Text ro="Adaugă masă" en="Add meal" /></span>
        </Link>
      }
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[300px_minmax(0,1fr)] lg:items-start">
        <Card
          variant="plate"
          pad="md"
          header={{ title: t("Interval date", "Date range") }}
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1">
            <Input
              id="meals-from"
              label={t("DE LA", "FROM")}
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
            <Input
              id="meals-to"
              label={t("PÂNĂ LA", "TO")}
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>
          <Button variant="secondary" icon={Search} block onClick={() => void fetchHistory(true)}>
            <Text ro="Aplică filtrele" en="Apply filters" />
          </Button>
        </Card>

        <div className="flex min-w-0 flex-col gap-4">
          {isLoading ? (
            <Card variant="plate" pad="lg">
              <div role="status" className="flex items-center justify-center py-12">
                <span className="type-micro text-text-3">
                  <Text ro="SE ÎNCARCĂ ISTORICUL…" en="LOADING HISTORY…" />
                </span>
              </div>
            </Card>
          ) : displayedDates.length === 0 ? (
            <Empty
              icon={Utensils}
              title={<Text ro="Nicio masă găsită" en="No meals found" />}
              action={
                <Link href="/meals/insert" className={buttonClass({ variant: "secondary", size: "sm" })}>
                  <Plus className="size-4" strokeWidth={1.75} />
                  <span><Text ro="Adaugă masă" en="Add meal" /></span>
                </Link>
              }
            >
              <Text
                ro="Nu am găsit mese înregistrate pentru perioada selectată."
                en="No meals found for the selected period."
              />
            </Empty>
          ) : (
            <Card variant="plate" pad="none">
              <div className="divide-y divide-line">
                {displayedDates.map((date) => {
                  const day = allHistoryData[date];
                  return (
                    <button
                      key={date}
                      type="button"
                      onClick={() => setSelectedDate(date)}
                      className="flex min-h-14 w-full items-center justify-between gap-4 px-4 py-3.5 text-left transition-[background-color] dur-fast hover:bg-control/50 sm:px-5"
                    >
                      <span className="flex min-w-0 flex-1 flex-col gap-1">
                        <span className="type-heading capitalize text-text">{formatDate(date)}</span>
                        <span className="type-readout-s text-text-2">
                          <span className="text-text">{Math.round(day.totalKcal).toLocaleString(locale)}</span>{" "}
                          <span className="text-text-3">KCAL</span>
                          {" · "}
                          {day.mealsList.length} <Text ro="mese" en="meals" />
                        </span>
                        <MacroLine p={day.totalP} c={day.totalC} f={day.totalF} />
                      </span>
                      <ChevronRight className="size-4.5 shrink-0 text-text-3" strokeWidth={1.75} />
                    </button>
                  );
                })}
              </div>
            </Card>
          )}

          {!isLoading && totalPages > 1 && (
            <nav
              aria-label={t("Paginare", "Pagination")}
              className="flex items-center justify-between gap-2 pt-1"
            >
              <IconButton
                icon={ChevronLeft}
                label={t("Înapoi", "Previous")}
                variant="secondary"
                size="md"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
              />
              <span className="type-micro text-text-3">
                <Text ro="PAGINA" en="PAGE" /> {page} / {totalPages}
              </span>
              <IconButton
                icon={ChevronRight}
                label={t("Înainte", "Next")}
                variant="secondary"
                size="md"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
              />
            </nav>
          )}
        </div>
      </div>
    </Screen>
  );
}

// Protein (coral) / carbs (ice) / fat (lilac) inline summary
function MacroLine({ p, c, f }: { p: number; c: number; f: number }) {
  const { t } = useLanguage();
  return (
    <span className="type-micro flex flex-wrap gap-x-3">
      <span className="text-coral">P {Math.round(p)}G</span>
      <span className="text-ice">C {Math.round(c)}G</span>
      <span className="text-lilac">{t("G", "F")} {Math.round(f)}G</span>
    </span>
  );
}

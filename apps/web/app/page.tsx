import Link from "next/link";
import { redirect } from "next/navigation";
import { Award, Building2, ClipboardCheck, QrCode, Shield } from "lucide-react";
import { Text } from "@/app/components/language-provider";
import { getLanguage } from "@/app/language";
import { localDate } from "@/lib/daily-metrics";
import { getCurrentAuthRole } from "@/lib/coach/auth";
import { pickNextProgramWorkout } from "@/lib/coach/programs";
import { mondayOfWeek } from "@/lib/coach/interactions";
import { getSessionUser, serverApi } from "@/lib/api/server";
import type { ApiMyGymsResponse } from "@/lib/api/gym-types";
import { getDailySteps } from "./steps/steps";
import { getDailyGoal } from "./profiles/profile";
import { getUserTargets } from "./meals/action";
import CheckinCard from "./components/checkin-card";
import { LandingPage } from "./components/landing-page";
import {
  DashboardNutritionMini,
  DashboardPrimaryAction,
  DashboardTodayCluster,
  type AssignedProgramDashboardData,
} from "./components/dashboard-instruments";
import { Badge, Card, Eyebrow, Readout, Screen, buttonClass, cx } from "./components/ui";

export const dynamic = "force-dynamic";
export const revalidate = 0;

interface ApiWorkoutItem {
  id: string;
  performedOn: string;
  split: string;
  workoutMode?: string;
  sets?: { id: string; weight?: number | string | null; reps?: number | string | null }[];
  cardio?: { id: string }[];
}

interface ApiWorkoutList {
  items: ApiWorkoutItem[];
  total: number;
}

interface ApiTodayMeal {
  id: string;
  items: {
    totalKcal: number;
    totalProteinG: number;
    totalCarbsG: number;
    totalFatG: number;
  }[];
}

interface ApiActiveProgramRes {
  hasActiveCoach: boolean;
  assignedProgram: {
    enrollmentId: string;
    programId: string;
    programTitle: string;
    coachName: string | null;
    currentWeek: number;
    completedProgramWorkoutIds: string[];
    workouts: {
      id: string;
      weekNumber: number;
      dayNumber: number;
      position: number;
      title: string;
      workoutMode: string;
      itemCount: number;
    }[];
  } | null;
}

interface ApiWeeklyCheckin {
  id: string;
  weekStart: string;
  reviewedAt: string | null;
  coachReply: string | null;
}

interface ApiMealPlanSummary {
  id: string;
  title: string;
}

interface ApiWeightRow {
  date: string;
  weightKg: number;
}

function calculateWeeklyStreak(workouts: { performedOn: string }[]) {
  const monday = (date: Date) => {
    const copy = new Date(date);
    copy.setDate(copy.getDate() - ((copy.getDay() + 6) % 7));
    return copy.setHours(0, 0, 0, 0);
  };
  const activeWeeks = new Set(workouts.map((workout) => monday(new Date(`${workout.performedOn}T00:00:00`))));
  const date = new Date();
  if (!activeWeeks.has(monday(date))) date.setDate(date.getDate() - 7);
  let streak = 0;
  while (activeWeeks.has(monday(date))) {
    streak++;
    date.setDate(date.getDate() - 7);
  }
  return streak;
}

function buildCurrentWeekDays(
  weekStartIso: string,
  todayIso: string,
  workoutDates: Set<string>,
  language: "ro" | "en",
) {
  const labels = language === "ro" ? ["L", "M", "M", "J", "V", "S", "D"] : ["M", "T", "W", "T", "F", "S", "S"];
  const start = new Date(`${weekStartIso}T00:00:00Z`);
  return labels.map((label, idx) => {
    const d = new Date(start);
    d.setUTCDate(start.getUTCDate() + idx);
    const iso = d.toISOString().slice(0, 10);
    return {
      iso,
      label,
      dayNum: d.getUTCDate(),
      done: workoutDates.has(iso),
      isToday: iso === todayIso,
    };
  });
}

export default async function Dashboard({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  if (params.history === "true" || params.page || params.startDate) {
    const query = new URLSearchParams();
    for (const key of ["startDate", "endDate", "page"]) if (params[key]) query.set(key, params[key]!);
    redirect(`/history${query.size ? `?${query}` : ""}`);
  }

  const { t, locale, language } = await getLanguage();
  const user = await getSessionUser();

  if (!user) {
    return <LandingPage />;
  }

  const today = localDate();
  const weekStart = mondayOfWeek(today);

  const [
    workoutsRes,
    authRole,
    todaySteps,
    todayGoal,
    activeProgramRes,
    weeklyCheckins,
    activeMealPlans,
    gymMy,
    todayMeals,
    targetsRes,
    weightRows,
  ] = await Promise.all([
    serverApi<ApiWorkoutList>("/workouts?limit=500").catch(() => ({ items: [], total: 0 })),
    getCurrentAuthRole(),
    getDailySteps(today),
    getDailyGoal(),
    serverApi<ApiActiveProgramRes>("/explore/active-program").catch(() => ({
      hasActiveCoach: false,
      assignedProgram: null,
    })),
    serverApi<ApiWeeklyCheckin[]>("/checkins/weekly").catch(() => []),
    serverApi<ApiMealPlanSummary[]>("/meals/plan").catch(() => []),
    serverApi<ApiMyGymsResponse>("/gym/my").catch(() => ({ memberships: [], staffGyms: [] })),
    serverApi<ApiTodayMeal[]>(`/meals?date=${encodeURIComponent(today)}`).catch(() => []),
    getUserTargets().catch(() => ({ targets: null })),
    serverApi<ApiWeightRow[]>("/metrics/weight").catch(() => []),
  ]);

  const workoutItems = workoutsRes.items ?? [];
  const streak = calculateWeeklyStreak(workoutItems);
  const totalSessions = workoutsRes.total ?? workoutItems.length;
  const workoutDateSet = new Set(workoutItems.map((w) => w.performedOn));
  const weekDays = buildCurrentWeekDays(weekStart, today, workoutDateSet, language);
  const workoutsThisWeek = weekDays.filter((d) => d.done).length;

  // Today's training sets & volume
  let todaySets = 0;
  let todayVolumeKg = 0;
  for (const w of workoutItems) {
    if (w.performedOn !== today) continue;
    for (const s of w.sets ?? []) {
      todaySets += 1;
      const wt = Number(s.weight) || 0;
      const reps = Number(s.reps) || 0;
      if (wt > 0 && reps > 0) todayVolumeKg += wt * reps;
    }
  }

  // Today's nutrition totals
  let todayKcal = 0;
  let todayProtein = 0;
  let todayCarbs = 0;
  let todayFat = 0;
  for (const meal of todayMeals) {
    for (const item of meal.items ?? []) {
      todayKcal += Number(item.totalKcal) || 0;
      todayProtein += Number(item.totalProteinG) || 0;
      todayCarbs += Number(item.totalCarbsG) || 0;
      todayFat += Number(item.totalFatG) || 0;
    }
  }
  todayKcal = Math.round(todayKcal);
  todayProtein = Math.round(todayProtein);
  todayCarbs = Math.round(todayCarbs);
  todayFat = Math.round(todayFat);

  const targetKcal = Number(targetsRes.targets?.kcal) || 0;
  const targetProtein = Number(targetsRes.targets?.protein) || 0;
  const targetCarbs = Number(targetsRes.targets?.carbs) || 0;
  const targetFat = Number(targetsRes.targets?.fat) || 0;

  // Latest body weight + 7-day trend delta
  const sortedWeights = [...weightRows]
    .filter((row) => Number.isFinite(Number(row.weightKg)))
    .sort((a, b) => b.date.localeCompare(a.date));
  const latestWeightKg = sortedWeights[0] ? Number(sortedWeights[0].weightKg) : null;
  let weightDelta7dKg: number | null = null;
  if (latestWeightKg !== null && sortedWeights.length >= 2) {
    const latestTs = Date.parse(`${sortedWeights[0].date}T00:00:00Z`);
    const baseline =
      sortedWeights.find((row) => {
        const ts = Date.parse(`${row.date}T00:00:00Z`);
        return Number.isFinite(ts) && (latestTs - ts) / 86_400_000 >= 5;
      }) ?? sortedWeights[sortedWeights.length - 1];
    if (baseline && baseline.date !== sortedWeights[0].date) {
      weightDelta7dKg = Number((latestWeightKg - Number(baseline.weightKg)).toFixed(2));
    }
  }

  const firstName = authRole?.displayName?.trim().split(/\s+/)[0] || null;
  const isCoach = authRole?.role === "coach";
  const hasGymStaff = gymMy.staffGyms.length > 0;
  const primaryGymMembership = gymMy.memberships[0] ?? null;
  const hasActiveCoach = activeProgramRes.hasActiveCoach;
  const weeklyCheckinRow = weeklyCheckins.find((c) => c.weekStart === weekStart) ?? null;
  const activeMealPlanRow = activeMealPlans[0] ?? null;

  let assignedProgram: AssignedProgramDashboardData | null = null;
  if (activeProgramRes.assignedProgram) {
    const ap = activeProgramRes.assignedProgram;
    const typedWorkouts = ap.workouts.map((w) => ({
      id: w.id,
      week_number: w.weekNumber,
      day_number: w.dayNumber,
      position: w.position,
      title: w.title,
      workout_mode: w.workoutMode,
      itemCount: w.itemCount,
    }));
    const completedSet = new Set(ap.completedProgramWorkoutIds);
    const picked = pickNextProgramWorkout(typedWorkouts, completedSet, ap.currentWeek);

    assignedProgram = {
      enrollmentId: ap.enrollmentId,
      programTitle: ap.programTitle,
      coachName: ap.coachName ?? t("Antrenor", "Coach"),
      currentWeek: ap.currentWeek,
      nextWorkout: picked
        ? {
            id: picked.id,
            title: picked.title,
            week_number: picked.week_number,
            day_number: picked.day_number,
            workout_mode: picked.workout_mode,
            itemCount: picked.itemCount,
          }
        : null,
      otherWorkouts: typedWorkouts
        .filter((w) => w.id !== picked?.id)
        .slice(0, 6)
        .map((w) => ({
          id: w.id,
          title: w.title,
          week_number: w.week_number,
          day_number: w.day_number,
        })),
    };
  }

  const dateEyebrow = new Date().toLocaleDateString(locale, {
    weekday: "long",
    day: "numeric",
    month: "short",
  });

  const hasRoleShortcuts = Boolean(user.isSuperAdmin || hasGymStaff || isCoach);

  return (
    <Screen
      width="wide"
      back={false}
      eyebrow={dateEyebrow}
      title={firstName ? `${t("Salut", "Welcome back")}, ${firstName}` : t("Gata de antrenament", "Ready to train")}
      actions={
        hasRoleShortcuts ? (
          <div className="flex flex-wrap items-center gap-2">
            {user.isSuperAdmin && (
              <Link href="/admin" className={buttonClass({ variant: "secondary", size: "sm" })}>
                <Shield className="size-4" strokeWidth={1.75} />
                <span>Admin</span>
              </Link>
            )}
            {hasGymStaff && (
              <Link href="/gym/manage" className={buttonClass({ variant: "secondary", size: "sm" })}>
                <Building2 className="size-4" strokeWidth={1.75} />
                <Text ro="Recepție" en="Gym desk" />
              </Link>
            )}
            {isCoach && (
              <Link href="/coach" className={buttonClass({ variant: "secondary", size: "sm" })}>
                <Award className="size-4" strokeWidth={1.75} />
                <Text ro="Studio Antrenor" en="Coach Studio" />
              </Link>
            )}
          </div>
        ) : undefined
      }
    >
      {/* Desktop 8/4 grid (Section 4.2) */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-8">
        {/* Left 8 cols: Primary action row, Today cluster, Readiness check-in */}
        <div className="flex min-w-0 flex-col gap-8 lg:col-span-8">
          <DashboardPrimaryAction assignedProgram={assignedProgram} />

          <DashboardTodayCluster
            date={today}
            todaySets={todaySets}
            todayVolumeKg={todayVolumeKg}
            todayKcal={todayKcal}
            targetKcal={targetKcal}
            initialSteps={todaySteps}
            initialStepsGoal={todayGoal}
            latestWeightKg={latestWeightKg}
            weightDelta7dKg={weightDelta7dKg}
          />

          <CheckinCard />
        </div>

        {/* Right 4 cols: Nutrition mini, Week LED strip, Coach / Gym status */}
        <div className="flex min-w-0 flex-col gap-8 lg:col-span-4">
          <DashboardNutritionMini
            todayKcal={todayKcal}
            targetKcal={targetKcal}
            proteinG={todayProtein}
            targetProteinG={targetProtein}
            carbsG={todayCarbs}
            targetCarbsG={targetCarbs}
            fatG={todayFat}
            targetFatG={targetFat}
            mealsCount={todayMeals.length}
            hasActiveMealPlan={Boolean(activeMealPlanRow)}
          />

          {/* Week rule section: 7 day LED columns + streak Readout m */}
          <Card
            variant="rule"
            header={{
              title: t("Săptămâna", "Week"),
              meta: `${workoutsThisWeek} / 7`,
              action: (
                <Readout
                  value={streak}
                  unit={t("SĂPT", "WK")}
                  size="m"
                />
              ),
            }}
          >
            <div className="flex flex-col gap-4 pt-4">
              <div className="grid grid-cols-7 gap-2">
                {weekDays.map((day) => (
                  <div key={day.iso} className="flex flex-col items-center gap-2">
                    <span className="type-micro-s text-text-3">{day.label}</span>
                    <span
                      title={day.iso}
                      className={cx(
                        "flex h-9 w-full items-center justify-center rounded-xs border type-micro",
                        day.done
                          ? "border-accent-text bg-accent-text text-canvas"
                          : day.isToday
                            ? "border-accent-text bg-well text-accent-text"
                            : "border-transparent bg-control text-text-3",
                      )}
                    >
                      {day.dayNum}
                    </span>
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-between border-t border-line pt-3">
                <Eyebrow>{t("TOTAL SESIUNI", "TOTAL SESSIONS")}</Eyebrow>
                <span className="type-readout-s text-text">{totalSessions}</span>
              </div>
            </div>
          </Card>

          {/* Weekly Coach Check-in (when client has an active coach) */}
          {hasActiveCoach && (
            <Card
              variant="plate"
              pad="md"
              header={{
                title: t("Check-in săptămânal", "Weekly check-in"),
                action: (
                  <Badge tone={weeklyCheckinRow?.reviewedAt ? "accent" : weeklyCheckinRow ? "neutral" : "gold"}>
                    {weeklyCheckinRow?.reviewedAt
                      ? t("RĂSPUNS", "REVIEWED")
                      : weeklyCheckinRow
                        ? t("TRIMIS", "SENT")
                        : t("DE COMPLETAT", "DUE")}
                  </Badge>
                ),
              }}
            >
              <p className="type-body-s text-text-2">
                {weeklyCheckinRow?.reviewedAt
                  ? t("Antrenorul a lăsat feedback pe raportul săptămânii.", "Your coach replied to this week's check-in.")
                  : weeklyCheckinRow
                    ? t("Raportul tău pentru săptămâna aceasta a fost trimis.", "Submitted for this week.")
                    : t("Trimite raportul săptămânal către antrenor.", "Submit this week's check-in to your coach.")}
              </p>
              {weeklyCheckinRow?.coachReply && (
                <p className="type-body-s border-l-2 border-l-accent-text pl-3 text-text line-clamp-2">
                  {weeklyCheckinRow.coachReply}
                </p>
              )}
              <div>
                <Link
                  href="/checkin/weekly"
                  className={buttonClass({ variant: "secondary", size: "sm" })}
                >
                  <ClipboardCheck className="size-4" strokeWidth={1.75} />
                  <span>
                    {weeklyCheckinRow?.reviewedAt
                      ? t("Vezi răspunsul", "View reply")
                      : weeklyCheckinRow
                        ? t("Editează", "Edit check-in")
                        : t("Completează", "Submit check-in")}
                  </span>
                </Link>
              </div>
            </Card>
          )}

          {/* Active Gym Membership Pass */}
          {primaryGymMembership && (
            <Card
              variant="plate"
              pad="md"
              header={{
                title: primaryGymMembership.gymName,
                action: (
                  <Badge tone={primaryGymMembership.subscription?.status === "active" ? "accent" : "gold"}>
                    {primaryGymMembership.subscription?.status === "active"
                      ? t("ACTIV", "ACTIVE")
                      : t("INACTIV", "INACTIVE")}
                  </Badge>
                ),
              }}
            >
              <p className="type-body-s text-text-2">
                {primaryGymMembership.subscription
                  ? primaryGymMembership.subscription.planType === "session_pack"
                    ? `${primaryGymMembership.subscription.planName} · ${primaryGymMembership.subscription.sessionsRemaining ?? 0} ${t("ședințe", "sessions")}`
                    : `${primaryGymMembership.subscription.planName} · ${primaryGymMembership.subscription.daysLeft ?? 0} ${t("zile rămase", "days left")}`
                  : t("Fără abonament activ", "No active subscription")}
              </p>
              <div className="flex flex-wrap gap-2">
                <Link href="/gym/scan" className={buttonClass({ variant: "secondary", size: "sm" })}>
                  <QrCode className="size-4" strokeWidth={1.75} />
                  <Text ro="Check-in QR" en="QR Check-in" />
                </Link>
                <Link href="/gym" className={buttonClass({ variant: "ghost", size: "sm" })}>
                  <Text ro="Detalii" en="Details" />
                </Link>
              </div>
            </Card>
          )}
        </div>
      </div>
    </Screen>
  );
}

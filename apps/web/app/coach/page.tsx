import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Dumbbell,
  Plus,
  Settings,
  UserPlus,
  Users,
  Utensils,
} from "lucide-react";
import { Text } from "@/app/components/language-provider";
import { getLanguage } from "@/app/language";
import { getWeightFormatter } from "@/app/units";
import { getOwnCoachProfile, requireCoach } from "@/lib/coach/auth";
import { DEFAULT_ADHERENCE_DAYS, averageRir } from "@/lib/coach/analytics";
import { serverApi } from "@/lib/api/server";
import { exerciseName } from "@/lib/exercise-catalog";
import { WorkoutLabel } from "@/app/components/workout-label";
import { CoachCheckinReviewList, type CoachCheckinItem } from "@/app/components/coach-checkin-review";
import { WorkoutFeedbackThread } from "@/app/components/workout-feedback";
import type { FeedbackThreadItem } from "@/app/feedback/actions";
import type { CheckinPhotoUrls, FeedbackReaction } from "@/lib/coach/types";
import {
  Badge,
  Card,
  Empty,
  Readout,
  Screen,
  TextLink,
  buttonClass,
} from "@/app/components/ui";
import { PendingRequestsCard, type PendingRequestItem } from "./pending-requests-card";

export const dynamic = "force-dynamic";

interface ApiCoachDashboard {
  activeClientsCount: number;
  pendingRequestsCount: number;
  unreviewedCheckinsCount: number;
  programsCount: number;
  publishedProgramsCount: number;
  mealPlansCount: number;
  pendingRequests: {
    id: string;
    clientId: string;
    clientName: string | null;
    programTitle: string | null;
    createdAt: string;
  }[];
  unreviewedCheckins: {
    id: string;
    clientId: string;
    coachId: string;
    enrollmentId: string | null;
    weekStart: string;
    weightKg: number | null;
    energy: number;
    sleep: number;
    stress: number;
    clientNotes: string | null;
    coachReply: string | null;
    reviewedAt: string | null;
    photoFrontPath: string | null;
    photoBackPath: string | null;
    photoSidePath: string | null;
    photoUrls?: CheckinPhotoUrls;
    clientName: string | null;
    createdAt?: string;
    updatedAt?: string;
  }[];
  pausedAlerts: { clientId: string; name: string | null; days: number; lastDate: string }[];
  newNoWorkouts: { clientId: string; name: string | null; daysSinceStart: number; overdue: boolean }[];
  recentWorkouts: {
    id: string;
    userId: string;
    clientName: string | null;
    performedOn: string;
    split: string;
    workoutMode: string;
    createdAt: string;
    sets: {
      exercise: string;
      weight: number;
      reps: number;
      rir: number | null;
      setType: string;
      isPr: boolean;
    }[];
    cardio: { activity: string; durationMin: number }[];
    feedback: {
      id: string;
      workoutId: string;
      authorId: string;
      authorName: string;
      isCoachAuthor: boolean;
      body: string;
      reaction: FeedbackReaction | null;
      createdAt: string;
    }[];
  }[];
}

export default async function CoachHomePage() {
  const { t, locale, language } = await getLanguage();
  const { format } = await getWeightFormatter(locale);
  const coach = await requireCoach();

  const [coachProfile, dash] = await Promise.all([
    getOwnCoachProfile(coach.userId),
    serverApi<ApiCoachDashboard>("/coach/dashboard"),
  ]);

  const labelClient = (id: string, name: string | null) =>
    name?.trim() || `${t("Client", "Client")} #${id.slice(0, 6)}`;
  const coachName = coachProfile?.display_name ?? coach.displayName ?? t("Antrenor", "Coach");

  const pendingItems: PendingRequestItem[] = dash.pendingRequests.map((e) => ({
    id: e.id,
    clientId: e.clientId,
    clientName: labelClient(e.clientId, e.clientName),
    programTitle: e.programTitle || t("Program", "Program"),
    createdAt: e.createdAt,
  }));

  const unreviewedCheckins: CoachCheckinItem[] = dash.unreviewedCheckins.map((item) => ({
    id: item.id,
    client_id: item.clientId,
    coach_id: item.coachId,
    enrollment_id: item.enrollmentId,
    week_start: item.weekStart,
    weight_kg: item.weightKg,
    energy: item.energy,
    sleep: item.sleep,
    stress: item.stress,
    client_notes: item.clientNotes,
    coach_reply: item.coachReply,
    reviewed_at: item.reviewedAt,
    photo_front_path: item.photoFrontPath,
    photo_back_path: item.photoBackPath,
    photo_side_path: item.photoSidePath,
    created_at: item.createdAt ?? item.weekStart,
    updated_at: item.updatedAt ?? item.weekStart,
    photoUrls: item.photoUrls ?? {},
    clientName: labelClient(item.clientId, item.clientName),
  }));

  const pausedAlerts = dash.pausedAlerts.map((a) => ({
    ...a,
    name: labelClient(a.clientId, a.name),
  }));
  const newNoWorkouts = dash.newNoWorkouts.map((a) => ({
    ...a,
    name: labelClient(a.clientId, a.name),
  }));

  return (
    <Screen
      width="wide"
      eyebrow={`${coachName.toUpperCase()} · ${dash.activeClientsCount} ${t("CLIENȚI ACTIVI", "ACTIVE CLIENTS")}`}
      title={<Text ro="Zona Antrenor" en="Coach Studio" />}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/coach/clients" className={buttonClass({ variant: "secondary", size: "sm" })}>
            <Users className="size-4" strokeWidth={1.75} />
            <span><Text ro="Clienți" en="Clients" /></span>
          </Link>
          <Link href="/coach/programs" className={buttonClass({ variant: "secondary", size: "sm" })}>
            <ClipboardList className="size-4" strokeWidth={1.75} />
            <span><Text ro="Programe" en="Programs" /> ({dash.programsCount})</span>
          </Link>
          <Link href="/coach/meal-plans" className={buttonClass({ variant: "secondary", size: "sm" })}>
            <Utensils className="size-4" strokeWidth={1.75} />
            <span><Text ro="Planuri" en="Meal plans" /> ({dash.mealPlansCount})</span>
          </Link>
          <Link href="/coach/programs/new" className={buttonClass({ variant: "primary", size: "sm" })}>
            <Plus className="size-4" strokeWidth={2} />
            <span><Text ro="Program nou" en="New program" /></span>
          </Link>
          <Link
            href="/settings"
            aria-label={t("Setări", "Settings")}
            className={buttonClass({ variant: "ghost", size: "sm" })}
          >
            <Settings className="size-4" strokeWidth={1.75} />
          </Link>
        </div>
      }
    >
      {/* Telemetry cluster: single L2 well divided by 1px hairlines (Law 4) */}
      <Card variant="well" pad="none">
        <div className="grid grid-cols-2 divide-y divide-line lg:grid-cols-4 lg:divide-x lg:divide-y-0">
          <div className="flex flex-col justify-between gap-2 p-4 sm:p-5">
            <Readout
              label={t("CLIENȚI ACTIVI", "ACTIVE CLIENTS")}
              value={dash.activeClientsCount}
              size="l"
            />
            <TextLink href="/coach/clients?status=active">
              <Text ro="Vezi clienții" en="View clients" />
            </TextLink>
          </div>
          <div className="flex flex-col justify-between gap-2 border-l border-line p-4 sm:p-5 lg:border-l-0">
            <Readout
              label={t("CERERI ÎN AȘTEPTARE", "PENDING REQUESTS")}
              value={pendingItems.length}
              size="l"
              tone={pendingItems.length > 0 ? "gold" : undefined}
            />
            <TextLink href="/coach/clients?status=pending">
              <Text ro="Gestionează cereri" en="Manage requests" />
            </TextLink>
          </div>
          <div className="flex flex-col justify-between gap-2 p-4 sm:p-5">
            <Readout
              label={t("CHECK-IN-URI NOI", "UNREVIEWED CHECK-INS")}
              value={unreviewedCheckins.length}
              size="l"
              tone={unreviewedCheckins.length > 0 ? "lilac" : undefined}
            />
            <span className="type-micro text-text-3">
              <Text ro="REVIZUIRE MAI JOS" en="REVIEW BELOW" />
            </span>
          </div>
          <div className="flex flex-col justify-between gap-2 border-l border-line p-4 sm:p-5 lg:border-l-0">
            <Readout
              label={t("PROGRAME PUBLICATE", "PUBLISHED PROGRAMS")}
              value={dash.publishedProgramsCount}
              unit={`/ ${dash.programsCount}`}
              size="l"
            />
            <TextLink href="/coach/programs">
              <Text ro="Deschide programele" en="Open programs" />
            </TextLink>
          </div>
        </div>
      </Card>

      <PendingRequestsCard requests={pendingItems} />

      {unreviewedCheckins.length > 0 && (
        <Card
          variant="rule"
          pad="none"
          header={{
            title: (
              <span className="flex items-center gap-2">
                <ClipboardCheck className="size-4.5 text-lilac" strokeWidth={1.75} />
                <Text ro="Check-in-uri săptămânale nerevizuite" en="Unreviewed weekly check-ins" />
              </span>
            ),
            meta: <Badge tone="lilac">{unreviewedCheckins.length}</Badge>,
          }}
        >
          <div className="pt-3">
            <CoachCheckinReviewList items={unreviewedCheckins} showClientLink />
          </div>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Adherence alerts (5 cols) */}
        <div className="flex min-w-0 flex-col gap-6 lg:col-span-5">
          <Card
            variant="rule"
            pad="none"
            header={{
              title: (
                <span className="flex items-center gap-2">
                  <AlertTriangle className="size-4.5 text-gold" strokeWidth={1.75} />
                  <Text ro="Alerte aderență" en="Adherence alerts" />
                </span>
              ),
              meta: (
                <span className="type-micro text-text-3">
                  {DEFAULT_ADHERENCE_DAYS}+ {t("ZILE", "DAYS")}
                </span>
              ),
            }}
          >
            <div className="flex flex-col gap-3 pt-3">
              {pausedAlerts.length === 0 && newNoWorkouts.length === 0 ? (
                <Card variant="well" pad="md">
                  <p className="type-body-s text-text-2">
                    {dash.activeClientsCount === 0 ? (
                      <Text ro="Nu ai încă clienți activi." en="You have no active clients yet." />
                    ) : (
                      <Text
                        ro="Toți clienții activi sunt la zi cu antrenamentele."
                        en="All active clients are on track with their workouts."
                      />
                    )}
                  </p>
                </Card>
              ) : (
                <>
                  {pausedAlerts.length > 0 && (
                    <Card variant="plate" pad="none">
                      <div className="border-b border-line px-4 py-2.5">
                        <span className="type-micro text-red">
                          <Text ro="ÎN PAUZĂ · FĂRĂ ANTRENAMENT RECENT" en="PAUSED · NO RECENT WORKOUT" />
                        </span>
                      </div>
                      <div className="divide-y divide-line">
                        {pausedAlerts.map((item) => (
                          <Link
                            key={item.clientId}
                            href={`/coach/clients/${item.clientId}`}
                            className="flex min-h-12 items-center justify-between gap-3 border-l-2 border-l-red px-4 py-3 transition-[background-color] dur-fast hover:bg-control/50"
                          >
                            <div className="min-w-0">
                              <p className="type-body truncate font-medium text-text">{item.name}</p>
                              <p className="type-micro text-text-3">
                                {item.days} {t("ZILE", "DAYS")} · {t("ULTIMUL", "LAST")}{" "}
                                {new Date(`${item.lastDate}T00:00:00`).toLocaleDateString(locale, {
                                  day: "numeric",
                                  month: "short",
                                })}
                              </p>
                            </div>
                            <ChevronRight className="size-4 shrink-0 text-text-3" strokeWidth={1.75} />
                          </Link>
                        ))}
                      </div>
                    </Card>
                  )}

                  {newNoWorkouts.length > 0 && (
                    <Card variant="plate" pad="none">
                      <div className="flex items-center gap-1.5 border-b border-line px-4 py-2.5">
                        <UserPlus className="size-3.5 text-ice" strokeWidth={1.75} />
                        <span className="type-micro text-ice">
                          <Text ro="CLIENȚI NOI · 0 ANTRENAMENTE" en="NEW CLIENTS · 0 WORKOUTS" />
                        </span>
                      </div>
                      <div className="divide-y divide-line">
                        {newNoWorkouts.map((item) => (
                          <Link
                            key={item.clientId}
                            href={`/coach/clients/${item.clientId}`}
                            className={`flex min-h-12 items-center justify-between gap-3 border-l-2 px-4 py-3 transition-[background-color] dur-fast hover:bg-control/50 ${
                              item.overdue ? "border-l-gold" : "border-l-ice"
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="type-body truncate font-medium text-text">{item.name}</p>
                              <p className="type-micro text-text-3">
                                {item.overdue
                                  ? t(
                                      `ÎNSCRIS DE ${item.daysSinceStart}Z · FĂRĂ PRIMUL ANTRENAMENT`,
                                      `ENROLLED ${item.daysSinceStart}D · NO FIRST WORKOUT`,
                                    )
                                  : t(
                                      `NOU (${item.daysSinceStart === 0 ? "AZI" : `${item.daysSinceStart}Z`})`,
                                      `NEW (${item.daysSinceStart === 0 ? "TODAY" : `${item.daysSinceStart}D`})`,
                                    )}
                              </p>
                            </div>
                            <ChevronRight className="size-4 shrink-0 text-text-3" strokeWidth={1.75} />
                          </Link>
                        ))}
                      </div>
                    </Card>
                  )}
                </>
              )}
            </div>
          </Card>

          <Card
            variant="plate"
            pad="md"
            header={{
              title: t("Creare rapidă", "Quick create"),
            }}
          >
            <div className="flex flex-wrap gap-2">
              <Link href="/coach/programs/new" className={buttonClass({ variant: "secondary", size: "md" })}>
                <ClipboardList className="size-4" strokeWidth={1.75} />
                <span><Text ro="Program nou" en="New program" /></span>
              </Link>
              <Link href="/coach/meal-plans/new" className={buttonClass({ variant: "secondary", size: "md" })}>
                <Utensils className="size-4" strokeWidth={1.75} />
                <span><Text ro="Plan alimentar" en="New meal plan" /></span>
              </Link>
            </div>
          </Card>
        </div>

        {/* Recent client activity & PRs (7 cols) */}
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-7">
          <Card
            variant="rule"
            pad="none"
            header={{
              title: (
                <span className="flex items-center gap-2">
                  <Activity className="size-4.5 text-accent-text" strokeWidth={1.75} />
                  <Text ro="Activitate recentă & PR-uri" en="Recent activity & PRs" />
                </span>
              ),
              meta: (
                <span className="type-micro flex items-center gap-1 text-text-3">
                  <Clock className="size-3.5" strokeWidth={1.75} />
                  <Text ro="14 ZILE" en="14 DAYS" />
                </span>
              ),
              action: <TextLink href="/coach/clients">{t("Toți clienții", "All clients")}</TextLink>,
            }}
          >
            <div className="flex flex-col gap-3 pt-3">
              {dash.recentWorkouts.length === 0 ? (
                <Empty icon={Dumbbell} title={<Text ro="Fără activitate recentă" en="No recent activity" />}>
                  <Text
                    ro="Niciun antrenament recent în ultimele 14 zile."
                    en="No recent workouts in the last 14 days."
                  />
                </Empty>
              ) : (
                dash.recentWorkouts.map((w) => {
                  const sets = w.sets ?? [];
                  const cardio = w.cardio ?? [];
                  const prSets = sets.filter((s) => s.isPr);
                  const avgRir = averageRir(sets.map((s) => ({ rir: s.rir, set_type: s.setType })));
                  const dateText = new Date(`${w.performedOn}T00:00:00`).toLocaleDateString(locale, {
                    weekday: "short",
                    day: "numeric",
                    month: "short",
                  });
                  const feedbackItems: FeedbackThreadItem[] = w.feedback ?? [];

                  return (
                    <Card key={w.id} variant="plate" pad="md">
                      <Link
                        href={`/coach/clients/${w.userId}?tab=workouts`}
                        className="flex flex-wrap items-start justify-between gap-2 transition-opacity dur-fast hover:opacity-80"
                      >
                        <div className="min-w-0">
                          <p className="type-heading truncate text-text">
                            {labelClient(w.userId, w.clientName)}
                          </p>
                          <p className="type-micro text-text-3">
                            {w.workoutMode === "cardio" ? "CARDIO" : <WorkoutLabel value={w.split} />} ·{" "}
                            {dateText}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {w.workoutMode === "strength" ? (
                            <Badge tone="neutral">
                              {sets.length} {t("SERII", "SETS")}
                            </Badge>
                          ) : (
                            <Badge tone="ice">
                              {cardio.reduce((sum, c) => sum + c.durationMin, 0)} MIN
                            </Badge>
                          )}
                          {avgRir !== null && <Badge tone="outline">RIR {avgRir}</Badge>}
                          {prSets.length > 0 && <Badge tone="pr">{prSets.length} PR</Badge>}
                        </div>
                      </Link>

                      {prSets.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {prSets.slice(0, 3).map((pr, idx) => (
                            <Badge key={`${w.id}-pr-${idx}`} tone="accent">
                              {exerciseName(pr.exercise, language)} ·{" "}
                              {Number(pr.weight) > 0 ? `${format(Number(pr.weight))} × ` : ""}
                              {pr.reps}
                            </Badge>
                          ))}
                        </div>
                      )}

                      <div className="border-t border-line pt-2.5">
                        <WorkoutFeedbackThread
                          workoutId={w.id}
                          currentUserId={coach.userId}
                          initialItems={feedbackItems}
                          showReactions
                          collapsible
                          clientIdForRevalidate={w.userId}
                          placeholderRo="Lasă feedback rapid pe sesiune..."
                          placeholderEn="Leave quick feedback on this session..."
                        />
                      </div>
                    </Card>
                  );
                })
              )}
            </div>
          </Card>
        </div>
      </div>
    </Screen>
  );
}

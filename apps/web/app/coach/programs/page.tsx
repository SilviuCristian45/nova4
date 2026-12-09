import Link from "next/link";
import { ClipboardList, Plus, Users } from "lucide-react";
import { Text } from "@/app/components/language-provider";
import { getLanguage } from "@/app/language";
import { requireCoach } from "@/lib/coach/auth";
import { serverApi } from "@/lib/api/server";
import {
  accessTypeLabel,
  difficultyLabel,
  goalLabel,
  programStatusLabel,
} from "@/lib/coach/programs";
import type { ProgramAccessType, ProgramDifficulty, ProgramGoal, ProgramStatus } from "@/lib/coach/types";
import { Badge, Card, Empty, Message, Screen, buttonClass } from "@/app/components/ui";
import { CopyInviteButton } from "./copy-invite-button";

export const dynamic = "force-dynamic";

interface ApiCoachProgram {
  id: string;
  assignedClientId: string | null;
  title: string;
  description: string | null;
  difficulty: ProgramDifficulty;
  durationWeeks: number;
  goal: ProgramGoal;
  status: ProgramStatus;
  accessType: ProgramAccessType;
  inviteCode: string | null;
  workoutCount?: number;
  activeEnrollmentsCount?: number;
  pendingEnrollmentsCount?: number;
}

const statusTone: Record<ProgramStatus, "accent" | "gold" | "neutral"> = {
  published: "accent",
  draft: "gold",
  archived: "neutral",
};

export default async function CoachProgramsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { t } = await getLanguage();
  await requireCoach();
  const { status: rawFilter } = await searchParams;
  const filter =
    rawFilter === "draft" || rawFilter === "published" || rawFilter === "archived"
      ? rawFilter
      : "all";

  let allPrograms: ApiCoachProgram[] = [];
  let loadError: string | null = null;
  try {
    allPrograms = await serverApi<ApiCoachProgram[]>("/coach/programs");
  } catch (err) {
    loadError = err instanceof Error ? err.message : t("Eroare la încărcare.", "Failed to load.");
  }

  const programs = filter === "all" ? allPrograms : allPrograms.filter((p) => p.status === filter);
  const filterHref = (next: string) =>
    next === "all" ? "/coach/programs" : `/coach/programs?status=${next}`;

  return (
    <Screen
      width="wide"
      back="/coach"
      eyebrow={`${programs.length} ${t("PROGRAME", "PROGRAMS")}`}
      title={<Text ro="Programe & Cursuri" en="Programs & Courses" />}
      actions={
        <Link href="/coach/programs/new" className={buttonClass({ variant: "primary", size: "md" })}>
          <Plus className="size-4.5" strokeWidth={2} />
          <span><Text ro="Program nou" en="New program" /></span>
        </Link>
      }
    >
      {/* Segmented-style filter bar (zero lime pills) */}
      <nav
        aria-label={t("Filtrează programe", "Filter programs")}
        className="inline-flex w-fit max-w-full flex-wrap gap-1 rounded-md border border-line bg-well p-1"
      >
        {(["all", "published", "draft", "archived"] as const).map((item) => {
          const active = filter === item;
          return (
            <Link
              key={item}
              href={filterHref(item)}
              aria-current={active ? "page" : undefined}
              className={`type-body-s inline-flex min-h-8 items-center rounded-seg px-3 font-medium transition-[background-color,color] dur-fast ${
                active
                  ? "border border-line-strong bg-segment-indicator text-text shadow-plate"
                  : "text-text-2 hover:text-text"
              }`}
            >
              {item === "all" ? t("Toate", "All") : programStatusLabel(item, t)}
            </Link>
          );
        })}
      </nav>

      {loadError ? (
        <Message tone="red">{loadError}</Message>
      ) : programs.length === 0 ? (
        <Empty icon={ClipboardList} title={<Text ro="Niciun program" en="No programs" />}>
          <Text
            ro="Nu ai încă programe în această categorie."
            en="You have no programs in this category yet."
          />
        </Empty>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {programs.map((program) => {
            const workoutCount = program.workoutCount ?? 0;
            const activeCount = program.activeEnrollmentsCount ?? 0;
            const pendingCount = program.pendingEnrollmentsCount ?? 0;

            return (
              <Card
                key={program.id}
                variant="plate"
                pad="md"
                header={{
                  title: program.title,
                  action: (
                    <Badge tone={statusTone[program.status]}>
                      {programStatusLabel(program.status, t)}
                    </Badge>
                  ),
                }}
                footer={
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/coach/programs/${program.id}`}
                        className={buttonClass({ variant: "secondary", size: "sm" })}
                      >
                        <Text ro="Editează program" en="Edit program" />
                      </Link>
                      {program.inviteCode && <CopyInviteButton code={program.inviteCode} />}
                    </div>
                    {program.inviteCode && (
                      <span className="type-readout-s text-text-2">{program.inviteCode}</span>
                    )}
                  </>
                }
              >
                {program.description && (
                  <p className="type-body-s line-clamp-2 text-text-2">{program.description}</p>
                )}

                <div className="flex flex-wrap gap-1.5">
                  <Badge tone="ice">{goalLabel(program.goal, t)}</Badge>
                  <Badge tone="neutral">{difficultyLabel(program.difficulty, t)}</Badge>
                  <Badge tone="outline">
                    {program.durationWeeks} {t("SĂPT.", "WK")}
                  </Badge>
                  <Badge tone="outline">
                    {workoutCount} {t("ZILE", "DAYS")}
                  </Badge>
                  <Badge tone={program.accessType === "invite_only" ? "lilac" : "neutral"}>
                    {accessTypeLabel(program.accessType, t)}
                  </Badge>
                  {program.assignedClientId && (
                    <Badge tone="gold">
                      <Text ro="CLIENT CUSTOM" en="CLIENT CUSTOM" />
                    </Badge>
                  )}
                </div>

                <div className="type-micro flex items-center gap-2 text-text-3">
                  <Users className="size-3.5" strokeWidth={1.75} />
                  <span>
                    {activeCount} {t("ACTIVI", "ACTIVE")}
                    {pendingCount > 0 ? ` · ${pendingCount} ${t("ÎN AȘTEPTARE", "PENDING")}` : ""}
                  </span>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </Screen>
  );
}

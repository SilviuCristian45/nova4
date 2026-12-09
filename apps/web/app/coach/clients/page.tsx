import { Text } from "@/app/components/language-provider";
import { getLanguage } from "@/app/language";
import { requireCoach } from "@/lib/coach/auth";
import { serverApi } from "@/lib/api/server";
import type { ClientAdherence } from "@/lib/coach/analytics";
import type { EnrollmentStatus } from "@/lib/coach/types";
import { Screen } from "@/app/components/ui";
import { PendingRequestsCard, type PendingRequestItem } from "../pending-requests-card";
import { CoachClientsList, type CoachClientRow } from "./clients-table";

export const dynamic = "force-dynamic";

interface ApiCoachClient {
  enrollmentId: string;
  clientId: string;
  clientName: string | null;
  programId: string | null;
  programTitle: string | null;
  status: EnrollmentStatus;
  shareNutrition: boolean;
  currentWeek: number;
  startedAt: string | null;
  createdAt: string;
  adherence: ClientAdherence;
}

interface ApiCoachProgram {
  id: string;
  title: string;
}

export default async function CoachClientsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; program?: string }>;
}) {
  const { t } = await getLanguage();
  await requireCoach();
  const { status: rawStatus, program: programFilter } = await searchParams;

  const statusFilter =
    rawStatus === "active" || rawStatus === "pending" || rawStatus === "paused" || rawStatus === "completed"
      ? rawStatus
      : "all";

  const [allClients, allPrograms] = await Promise.all([
    serverApi<ApiCoachClient[]>("/coach/clients").catch(() => []),
    serverApi<ApiCoachProgram[]>("/coach/programs").catch(() => []),
  ]);

  const programs = [...allPrograms].sort((a, b) => a.title.localeCompare(b.title));
  const enrollments = allClients.filter((e) => {
    if (e.status === "rejected") return false;
    if (statusFilter !== "all" && e.status !== statusFilter) return false;
    if (programFilter && e.programId !== programFilter) return false;
    return true;
  });

  const labelClient = (id: string, name: string | null) =>
    name?.trim() || `${t("Client", "Client")} #${id.slice(0, 6)}`;

  const pendingItems: PendingRequestItem[] = enrollments
    .filter((e) => e.status === "pending")
    .map((e) => ({
      id: e.enrollmentId,
      clientId: e.clientId,
      clientName: labelClient(e.clientId, e.clientName),
      programTitle: e.programTitle || t("Program", "Program"),
      createdAt: e.createdAt,
    }));

  const rows: CoachClientRow[] = enrollments.map((e) => ({
    enrollmentId: e.enrollmentId,
    clientId: e.clientId,
    clientName: labelClient(e.clientId, e.clientName),
    programId: e.programId,
    programTitle: e.programTitle || t("Fără program", "No program"),
    status: e.status,
    shareNutrition: e.shareNutrition,
    currentWeek: e.currentWeek,
    adherence: e.adherence,
  }));

  return (
    <Screen
      width="wide"
      back="/coach"
      eyebrow={`${rows.length} ${t("CLIENȚI", "CLIENTS")}`}
      title={<Text ro="Clienți" en="Clients" />}
    >
      {pendingItems.length > 0 && <PendingRequestsCard requests={pendingItems} />}

      <CoachClientsList
        clients={rows}
        programs={programs}
        statusFilter={statusFilter}
        programFilter={programFilter}
      />
    </Screen>
  );
}

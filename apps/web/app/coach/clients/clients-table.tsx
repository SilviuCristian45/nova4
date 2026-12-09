"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, Users, Utensils } from "lucide-react";
import { Text, useLanguage } from "@/app/components/language-provider";
import type { ClientAdherence } from "@/lib/coach/analytics";
import { enrollmentStatusLabel } from "@/lib/coach/programs";
import type { EnrollmentStatus } from "@/lib/coach/types";
import {
  Badge,
  Empty,
  Input,
  Segmented,
  Table,
  buttonClass,
  type TableColumn,
} from "@/app/components/ui";

export interface CoachClientRow {
  enrollmentId: string;
  clientId: string;
  clientName: string;
  programId: string | null;
  programTitle: string;
  status: EnrollmentStatus;
  shareNutrition: boolean;
  currentWeek: number;
  adherence: ClientAdherence;
}

const statusTone: Record<EnrollmentStatus, "accent" | "gold" | "neutral" | "red"> = {
  active: "accent",
  pending: "gold",
  paused: "neutral",
  completed: "neutral",
  rejected: "red",
};

export function CoachClientsList({
  clients,
  programs,
  statusFilter,
  programFilter,
}: {
  clients: CoachClientRow[];
  programs: { id: string; title: string }[];
  statusFilter: "all" | "active" | "pending" | "paused" | "completed";
  programFilter?: string;
}) {
  const router = useRouter();
  const { t } = useLanguage();
  const [search, setSearch] = useState("");

  function navigateFilters(nextStatus: string, nextProgram?: string) {
    const sp = new URLSearchParams();
    if (nextStatus !== "all") sp.set("status", nextStatus);
    if (nextProgram) sp.set("program", nextProgram);
    const qs = sp.toString();
    router.push(qs ? `/coach/clients?${qs}` : "/coach/clients");
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter(
      (c) =>
        c.clientName.toLowerCase().includes(q) ||
        c.programTitle.toLowerCase().includes(q),
    );
  }, [clients, search]);

  const columns: TableColumn<CoachClientRow>[] = [
    {
      key: "client",
      header: t("CLIENT", "CLIENT"),
      primary: true,
      cell: (row) => (
        <div className="flex min-w-0 flex-col gap-0.5">
          <Link
            href={`/coach/clients/${row.clientId}`}
            className="type-heading truncate text-text hover:text-accent-text"
          >
            {row.clientName}
          </Link>
          <span className="type-micro truncate text-text-3">
            {row.programTitle} · {t("SĂPT.", "WK")} {row.currentWeek}
          </span>
        </div>
      ),
    },
    {
      key: "status",
      header: t("STATUS", "STATUS"),
      cell: (row) => (
        <Badge tone={statusTone[row.status]}>
          {enrollmentStatusLabel(row.status, t)}
        </Badge>
      ),
    },
    {
      key: "adherence",
      header: t("ADERENȚĂ", "ADHERENCE"),
      cell: (row) => {
        if (row.status !== "active") {
          return <span className="type-micro text-text-3">—</span>;
        }
        const a = row.adherence;
        if (a.kind === "on_track") {
          return (
            <Badge tone="accent">
              {a.daysSinceWorkout === 0
                ? t("ANTRENAT AZI", "TRAINED TODAY")
                : t(`ACUM ${a.daysSinceWorkout}Z`, `${a.daysSinceWorkout}D AGO`)}
            </Badge>
          );
        }
        if (a.kind === "inactive") {
          return (
            <Badge tone="red">
              {t(`PAUZĂ ${a.daysSinceWorkout}Z`, `PAUSED ${a.daysSinceWorkout}D`)}
            </Badge>
          );
        }
        if (a.kind === "new_overdue") {
          return (
            <Badge tone="gold">
              {t(`DUE · ${a.daysSinceStart}Z`, `DUE · ${a.daysSinceStart}D`)}
            </Badge>
          );
        }
        return <Badge tone="ice">{t("NOU · 0 SESIUNI", "NEW · 0 SESSIONS")}</Badge>;
      },
    },
    {
      key: "nutrition",
      header: t("NUTRIȚIE", "NUTRITION"),
      cell: (row) =>
        row.status === "active" ? (
          <Badge tone={row.shareNutrition ? "ice" : "neutral"}>
            <Utensils className="size-3" strokeWidth={1.75} />
            {row.shareNutrition ? t("PARTAJAT", "SHARED") : t("PRIVAT", "PRIVATE")}
          </Badge>
        ) : (
          <span className="type-micro text-text-3">—</span>
        ),
    },
    {
      key: "action",
      header: "",
      align: "right",
      cell: (row) => (
        <Link
          href={`/coach/clients/${row.clientId}`}
          className={buttonClass({ variant: "secondary", size: "sm" })}
        >
          <span><Text ro="Profil" en="Profile" /></span>
          <ChevronRight className="size-4 text-text-3" strokeWidth={1.75} />
        </Link>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      {/* Filter row: Search Input + Status Segmented sm scroll (Section 4.7) */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="w-full lg:max-w-xs">
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("Caută client sau program…", "Search client or program…")}
            aria-label={t("Caută client", "Search client")}
          />
        </div>
        <Segmented
          label={t("Filtrează după status", "Filter by status")}
          size="sm"
          scroll
          value={statusFilter}
          onChange={(next) => navigateFilters(next, programFilter)}
          options={[
            { value: "all", label: t("Toți", "All") },
            { value: "active", label: enrollmentStatusLabel("active", t) },
            { value: "pending", label: enrollmentStatusLabel("pending", t) },
            { value: "paused", label: enrollmentStatusLabel("paused", t) },
            { value: "completed", label: enrollmentStatusLabel("completed", t) },
          ]}
        />
      </div>

      {programs.length > 0 && (
        <Segmented
          label={t("Filtrează după program", "Filter by program")}
          size="sm"
          scroll
          value={programFilter ?? "__all__"}
          onChange={(next) =>
            navigateFilters(statusFilter, next === "__all__" ? undefined : next)
          }
          options={[
            { value: "__all__", label: t("Toate programele", "All programs") },
            ...programs.map((p) => ({ value: p.id, label: p.title })),
          ]}
        />
      )}

      {filtered.length === 0 ? (
        <Empty icon={Users} title={<Text ro="Niciun client găsit" en="No clients found" />}>
          <Text
            ro="Nu ai clienți care să corespundă filtrelor selectate."
            en="No clients match the selected filters."
          />
        </Empty>
      ) : (
        <Table
          columns={columns}
          rows={filtered}
          rowKey={(row) => row.enrollmentId}
          caption={t("Lista clienților", "Clients list")}
        />
      )}
    </div>
  );
}

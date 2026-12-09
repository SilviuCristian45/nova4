import { redirect } from "next/navigation";
import { Trophy } from "lucide-react";
import { Text } from "@/app/components/language-provider";
import { getLanguage } from "@/app/language";
import { ExerciseName } from "@/app/components/exercise-name";
import { ExerciseGifButton } from "@/app/components/exercise-gif";
import { RecordShareButton } from "./record-share-button";
import { getWeightUnit } from "@/app/units";
import { kgToUnit } from "@/lib/units";
import type { recordsByExercise } from "@/lib/personal-record";
import { getSessionUser, serverApi } from "@/lib/api/server";
import { Empty, Message, Screen, Table, type TableColumn } from "@/app/components/ui";
import { localDate } from "@/lib/daily-metrics";

type ExerciseRecord = ReturnType<typeof recordsByExercise>[number];

export const dynamic = "force-dynamic";
export const revalidate = 0;

interface RecordTableRow extends ExerciseRecord {
  rank: string;
  dateLabel: string;
  isRecent: boolean;
}

function daysSincePerformed(performedOn: string, todayIso: string): number {
  const a = Date.parse(`${performedOn}T00:00:00Z`);
  const b = Date.parse(`${todayIso}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return Infinity;
  return Math.round((b - a) / 86_400_000);
}

export default async function RecordsPage() {
  const { locale, t } = await getLanguage();
  const unit = await getWeightUnit();

  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }

  let records: ExerciseRecord[];
  try {
    records = await serverApi<ExerciseRecord[]>("/workouts/records");
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return (
      <Screen width="wide" back={false} title={<Text ro="Recorduri personale" en="Personal records" />}>
        <Message tone="red">
          <Text ro="Eroare la încărcarea recordurilor:" en="Could not load records:" /> {message}
        </Message>
      </Screen>
    );
  }

  const todayIso = localDate();

  const rows: RecordTableRow[] = records
    .filter((record) => Number(record.weight) > 0)
    .map((record, index) => {
      const [y, m, d] = record.performedOn.split("-").map(Number);
      const dateObj = new Date(y, (m || 1) - 1, d || 1);
      const isRecent = daysSincePerformed(record.performedOn, todayIso) <= 14;
      return {
        ...record,
        rank: String(index + 1).padStart(2, "0"),
        dateLabel: dateObj.toLocaleDateString(locale, {
          day: "2-digit",
          month: "short",
          year: "numeric",
        }),
        isRecent,
      };
    });

  const columns: TableColumn<RecordTableRow>[] = [
    {
      key: "rank",
      header: "#",
      numeric: true,
      align: "left",
      cell: (row) => <span className="text-text-3">{row.rank}</span>,
    },
    {
      key: "exercise",
      header: t("EXERCIȚIU", "EXERCISE"),
      primary: true,
      cell: (row) => (
        <span className="inline-flex items-center gap-2">
          {row.isRecent && (
            <span
              aria-label={t("PR recent (ultimele 14 zile)", "Recent PR (last 14 days)")}
              className="size-1.5 shrink-0 rounded-full bg-accent"
            />
          )}
          <span className="font-medium text-text">
            <ExerciseName id={row.exercise} />
          </span>
        </span>
      ),
    },
    {
      key: "bestSet",
      header: t("CEL MAI BUN SET", "BEST SET"),
      numeric: true,
      cell: (row) => (
        <span>
          {kgToUnit(Number(row.weight), unit).toLocaleString(locale)} {unit} × {row.reps}
        </span>
      ),
    },
    {
      key: "e1rm",
      header: "E1RM",
      numeric: true,
      cell: (row) => (
        <span className="type-readout font-semibold text-text">
          {kgToUnit(row.oneRM, unit).toLocaleString(locale)}{" "}
          <span className="type-micro-s text-text-3">{unit.toUpperCase()}</span>
        </span>
      ),
    },
    {
      key: "date",
      header: t("DATĂ", "DATE"),
      align: "right",
      cell: (row) => <span className="type-micro text-text-3">{row.dateLabel}</span>,
    },
    {
      key: "actions",
      header: "",
      align: "right",
      cell: (row) => (
        <div className="inline-flex items-center justify-end gap-1">
          <ExerciseGifButton exercise={row.exercise} compact />
          <RecordShareButton
            record={{
              exercise: row.exercise,
              weightKg: Number(row.weight),
              reps: row.reps,
              oneRmKg: row.oneRM,
              rir: row.rir,
              performedOn: row.performedOn,
            }}
          />
        </div>
      ),
    },
  ];

  return (
    <Screen
      width="wide"
      back={false}
      eyebrow={`${rows.length} ${t("EXERCIȚII CU PR", "RECORDED LIFTS")}`}
      title={<Text ro="Recorduri personale" en="Personal records" />}
    >
      {rows.length === 0 ? (
        <Empty icon={Trophy}>
          <Text
            ro="Nu ai setat încă niciun record. Înregistrează primul tău antrenament!"
            en="You have no records yet. Log your first workout!"
          />
        </Empty>
      ) : (
        <>
          <Table
            caption={t("Tabel recorduri personale", "Personal records table")}
            columns={columns}
            rows={rows}
            rowKey={(row) => row.exercise}
          />
          <p className="type-body-s border-t border-line pt-4 text-text-3">
            <Text
              ro="1RM (o repetare maximă) este o estimare matematică bazată pe cel mai bun set al tău. Nu încerca niciodată greutatea maximă estimată fără o încălzire completă și progresivă."
              en="1RM (one rep max) is a mathematical estimate based on your best set. Never attempt the estimated maximum weight without a full, progressive warmup."
            />
          </p>
        </>
      )}
    </Screen>
  );
}

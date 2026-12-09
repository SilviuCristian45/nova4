"use client";

// Instrument Workout Session Rows shared by /insert, /offline and /edit/[id] (Section 4.3).
// Rule-separated set rows with mono tabular readouts, 3px group-colour left bars (coral -> ice -> lilac -> gold),
// PR badges, and >=44px/48px edit/remove targets.

import type { ReactNode } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { useLanguage } from "./language-provider";
import { useUnits } from "./units-provider";
import { CardioName, ExerciseName } from "./exercise-name";
import { ExerciseGifButton } from "./exercise-gif";
import { SupersetBadge } from "./superset-bar";
import { WorkoutLabel } from "./workout-label";
import {
  Badge,
  Card,
  Eyebrow,
  IconButton,
  cx,
  supersetGroupTone,
  toneBar,
  type BadgeTone,
} from "./ui";

export function setTypeTone(type: string): BadgeTone {
  const value = type?.toLowerCase() ?? "";
  if (value.includes("warm") || value.includes("încălzire")) return "ice";
  if (value.includes("feeder")) return "gold";
  if (value.includes("work")) return "neutral";
  if (value.includes("top") || value.includes("back")) return "lilac";
  if (value.includes("drop") || value.includes("fail")) return "red";
  return "neutral";
}

export function SetTypeBadge({ type }: { type: string }) {
  return (
    <Badge tone={setTypeTone(type)}>
      <WorkoutLabel value={type} />
    </Badge>
  );
}

export function RecordBadge() {
  return <Badge tone="pr">PR</Badge>;
}

export type SetRowData = {
  key: string;
  ordinal: number;
  exercise: string;
  weightKg: number;
  reps: number;
  rir: number | null;
  setType: string;
  notes?: string | null;
  record?: boolean;
  supersetGroup?: string | null;
  supersetOrder?: number | null;
  extra?: ReactNode;
};

export function SetRows({
  rows,
  onEdit,
  onRemove,
  editingKey,
  empty,
}: {
  rows: SetRowData[];
  onEdit?: (key: string) => void;
  onRemove?: (key: string) => void;
  editingKey?: string | null;
  empty?: ReactNode;
}) {
  const { t } = useLanguage();
  const { format } = useUnits();

  if (rows.length === 0) {
    return empty ? (
      <div className="rounded-lg border border-dashed border-line-strong px-5 py-8 text-center type-body-s text-text-3">
        {empty}
      </div>
    ) : null;
  }

  return (
    <Card variant="plate" pad="none">
      <ul className="flex flex-col">
        {rows.map((row, index) => {
          const prev = index > 0 ? rows[index - 1] : null;
          const groupTone = row.supersetGroup ? supersetGroupTone(row.supersetGroup) : null;
          const startsGroup =
            Boolean(row.supersetGroup) && row.supersetGroup !== prev?.supersetGroup;

          return (
            <li
              key={row.key}
              className={cx(
                "relative flex flex-col transition-colors dur-fast hover:bg-control/40",
                index > 0 && "border-t border-line",
                editingKey === row.key && "bg-accent-dim",
              )}
            >
              {/* 3px group-colour left bar down the full height of the grouped rows */}
              {groupTone && row.supersetOrder ? (
                <span
                  aria-hidden="true"
                  className={cx("absolute inset-y-0 left-0 w-0.75", toneBar[groupTone])}
                />
              ) : null}

              {startsGroup && row.supersetGroup && (
                <div className="flex items-center justify-between border-b border-line bg-well px-4 py-1.5 pl-5">
                  <Eyebrow>SUPERSET {row.supersetGroup}</Eyebrow>
                </div>
              )}

              <div className="flex items-start gap-3 px-4 py-3 pl-5">
                <span className="type-readout-s mt-0.5 w-6 shrink-0 text-text-3">
                  {String(row.ordinal).padStart(2, "0")}
                </span>

                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="type-body min-w-0 flex-1 break-words font-medium text-text">
                      <ExerciseName id={row.exercise} />
                    </p>
                    <ExerciseGifButton exercise={row.exercise} compact />
                  </div>

                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    <span className="type-readout-s font-semibold text-text">
                      {row.weightKg > 0 ? `${format(row.weightKg)} × ` : ""}
                      {row.reps}
                      {row.weightKg > 0 ? (
                        ""
                      ) : (
                        <span className="type-body-s ml-1 font-normal text-text-3">
                          {t("repetări", "reps")}
                        </span>
                      )}
                    </span>
                    {row.rir !== null && (
                      <Badge tone="outline">RIR {row.rir}</Badge>
                    )}
                    <SupersetBadge group={row.supersetGroup} order={row.supersetOrder} />
                    <SetTypeBadge type={row.setType} />
                    {row.record && <RecordBadge />}
                    {row.extra}
                  </div>

                  {row.notes && (
                    <p className="type-body-s whitespace-pre-wrap break-words text-text-2">
                      {row.notes}
                    </p>
                  )}
                </div>

                {(onEdit || onRemove) && (
                  <div className="-mr-1 flex shrink-0 items-center gap-0.5">
                    {onEdit && (
                      <IconButton
                        size="md"
                        variant="ghost"
                        icon={Pencil}
                        label={`${t("Editează setul", "Edit set")} ${row.ordinal}`}
                        onClick={() => onEdit(row.key)}
                      />
                    )}
                    {onRemove && (
                      <IconButton
                        size="md"
                        variant="ghost"
                        icon={Trash2}
                        label={`${t("Elimină setul", "Remove set")} ${row.ordinal}`}
                        onClick={() => onRemove(row.key)}
                      />
                    )}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

export function CardioRows({
  rows,
  onRemove,
  empty,
}: {
  rows: { key: string; activity: string; durationMin: number }[];
  onRemove?: (key: string) => void;
  empty?: ReactNode;
}) {
  const { t, locale } = useLanguage();
  if (rows.length === 0) {
    return empty ? (
      <div className="rounded-lg border border-dashed border-line-strong px-5 py-8 text-center type-body-s text-text-3">
        {empty}
      </div>
    ) : null;
  }

  return (
    <Card variant="plate" pad="none">
      <ul className="flex flex-col">
        {rows.map((row, index) => (
          <li
            key={row.key}
            className={cx(
              "relative flex items-center gap-3 px-4 py-3 pl-5 transition-colors dur-fast hover:bg-control/40",
              index > 0 && "border-t border-line",
            )}
          >
            <span aria-hidden="true" className="absolute inset-y-0 left-0 w-0.75 bg-ice" />
            <span className="type-readout-s w-6 shrink-0 text-text-3">
              {String(index + 1).padStart(2, "0")}
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <div className="flex items-start justify-between gap-2">
                <p className="type-body min-w-0 flex-1 break-words font-medium text-text">
                  <CardioName id={row.activity} />
                </p>
                <ExerciseGifButton exercise={row.activity} compact />
              </div>
              <p className="type-readout-s font-semibold text-ice">
                {row.durationMin.toLocaleString(locale)}{" "}
                <span className="type-micro-s text-text-3">MIN</span>
              </p>
            </div>
            {onRemove && (
              <IconButton
                size="md"
                variant="ghost"
                icon={Trash2}
                className="-mr-1"
                label={`${t("Elimină activitatea", "Remove activity")} ${index + 1}`}
                onClick={() => onRemove(row.key)}
              />
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}

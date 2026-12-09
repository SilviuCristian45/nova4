"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, ClipboardCheck, Columns2, Send } from "lucide-react";
import { Text, useLanguage } from "@/app/components/language-provider";
import { useUnits } from "@/app/components/units-provider";
import { Badge, Button, Card, Message, Textarea } from "@/app/components/ui";
import { CheckinPhotoStrip } from "@/app/components/checkin-photos";
import { BeforeAfterSlider } from "@/app/photos/photo-gallery";
import type { WeeklyCheckinWithPhotos } from "@/lib/coach/types";
import { reviewWeeklyCheckinAction } from "@/app/checkin/weekly/actions";

export type CoachCheckinItem = WeeklyCheckinWithPhotos & {
  clientName?: string;
};

type ComparePose = "front" | "back" | "side";

export function CoachCheckinReviewList({
  items,
  showClientLink = false,
}: {
  items: CoachCheckinItem[];
  showClientLink?: boolean;
}) {
  const router = useRouter();
  const { t, locale } = useLanguage();
  const { format } = useUnits();
  const [replies, setReplies] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [compareIds, setCompareIds] = useState<Record<string, boolean>>({});

  async function handleReview(item: CoachCheckinItem) {
    const text = (replies[item.id] ?? "").trim();
    if (!text) return;
    setBusyId(item.id);
    setError(null);
    try {
      const res = await reviewWeeklyCheckinAction(item.id, text, item.client_id);
      if (res.error) {
        setError(res.error);
        return;
      }
      setReplies((prev) => ({ ...prev, [item.id]: "" }));
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  if (items.length === 0) {
    return (
      <Card variant="well" pad="md">
        <p className="type-body-s text-text-3">
          <Text ro="Niciun check-in săptămânal." en="No weekly check-ins yet." />
        </p>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {error && <Message tone="red">{error}</Message>}
      {items.map((item, idx) => {
        const weekLabel = new Date(`${item.week_start}T00:00:00`).toLocaleDateString(locale, {
          day: "numeric",
          month: "short",
        });
        const reviewed = Boolean(item.reviewed_at);

        // Find previous week check-in for the same client that shares a photo pose (for Before/After slider)
        const prevItem = items
          .slice(idx + 1)
          .find((other) => other.client_id === item.client_id);
        let sharedPose: ComparePose | null = null;
        if (prevItem) {
          for (const pose of ["front", "side", "back"] as const) {
            if (item.photoUrls?.[pose] && prevItem.photoUrls?.[pose]) {
              sharedPose = pose;
              break;
            }
          }
        }
        const isComparing = Boolean(compareIds[item.id]) && sharedPose !== null && prevItem !== undefined;

        return (
          <Card
            key={item.id}
            variant="plate"
            pad="md"
            className={reviewed ? undefined : "border-l-2 border-l-lilac"}
          >
            {/* Header row */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {showClientLink && item.clientName ? (
                  <Link
                    href={`/coach/clients/${item.client_id}`}
                    className="type-heading text-text hover:text-accent-text"
                  >
                    {item.clientName}
                  </Link>
                ) : null}
                <span className="type-micro flex items-center gap-1 text-text-3">
                  <ClipboardCheck className="size-3.5" strokeWidth={1.75} />
                  {t("SĂPT.", "WK")} {weekLabel}
                </span>
                {!reviewed && <Badge tone="lilac">{t("NOI", "NEW")}</Badge>}
              </div>

              {sharedPose && prevItem && (
                <Button
                  variant="ghost"
                  size="sm"
                  icon={Columns2}
                  onClick={() =>
                    setCompareIds((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                  }
                >
                  {isComparing
                    ? t("Ascunde comparația", "Hide compare")
                    : t("Compară cu săpt. trecută", "Compare vs last week")}
                </Button>
              )}
            </div>

            {/* Check-in answers as label/value mono strip (Section 4.7) */}
            <Card variant="well" pad="none">
              <dl className="grid grid-cols-2 divide-y divide-line sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                <div className="flex flex-col gap-0.5 px-3 py-2.5">
                  <dt className="type-micro-s text-text-3">{t("GREUTATE", "WEIGHT")}</dt>
                  <dd className="type-readout-s text-text">
                    {item.weight_kg !== null ? format(Number(item.weight_kg)) : "—"}
                  </dd>
                </div>
                <div className="flex flex-col gap-0.5 border-l border-line px-3 py-2.5 sm:border-l-0">
                  <dt className="type-micro-s text-text-3">{t("ENERGIE", "ENERGY")}</dt>
                  <dd className="type-readout-s text-accent-text">{item.energy} / 5</dd>
                </div>
                <div className="flex flex-col gap-0.5 px-3 py-2.5">
                  <dt className="type-micro-s text-text-3">{t("SOMN", "SLEEP")}</dt>
                  <dd className="type-readout-s text-ice">{item.sleep} / 5</dd>
                </div>
                <div className="flex flex-col gap-0.5 border-l border-line px-3 py-2.5 sm:border-l-0">
                  <dt className="type-micro-s text-text-3">{t("STRES", "STRESS")}</dt>
                  <dd className="type-readout-s text-coral">{item.stress} / 5</dd>
                </div>
              </dl>
            </Card>

            {item.client_notes && (
              <p className="type-body-s whitespace-pre-wrap text-text">{item.client_notes}</p>
            )}

            {/* Reused Before/After slider when comparing vs previous week */}
            {isComparing && sharedPose && prevItem ? (
              <BeforeAfterSlider
                beforeUrl={prevItem.photoUrls![sharedPose]!}
                afterUrl={item.photoUrls![sharedPose]!}
                beforeLabel={prevItem.week_start}
                afterLabel={item.week_start}
                beforeWeight={prevItem.weight_kg !== null ? format(Number(prevItem.weight_kg)) : null}
                afterWeight={item.weight_kg !== null ? format(Number(item.weight_kg)) : null}
                daysDelta={Math.max(
                  0,
                  Math.round(
                    (new Date(`${item.week_start}T00:00:00`).getTime() -
                      new Date(`${prevItem.week_start}T00:00:00`).getTime()) /
                      86_400_000,
                  ),
                )}
                weightDelta={
                  prevItem.weight_kg !== null && item.weight_kg !== null
                    ? `${Number(item.weight_kg) - Number(prevItem.weight_kg) >= 0 ? "+" : "−"}${format(
                        Math.abs(Number(item.weight_kg) - Number(prevItem.weight_kg)),
                      )}`
                    : null
                }
                poseText={sharedPose.toUpperCase()}
              />
            ) : (
              <CheckinPhotoStrip photoUrls={item.photoUrls} />
            )}

            {reviewed && item.coach_reply ? (
              <div className="flex flex-col gap-1 border-t border-line pt-2.5">
                <span className="type-micro flex items-center gap-1 text-accent-text">
                  <CheckCircle2 className="size-3.5" strokeWidth={1.75} />
                  <Text ro="RĂSPUNSUL TĂU" en="YOUR REPLY" />
                </span>
                <p className="type-body-s whitespace-pre-wrap text-text-2">{item.coach_reply}</p>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleReview(item);
                }}
                className="flex flex-col gap-2 border-t border-line pt-3"
              >
                <Textarea
                  value={replies[item.id] ?? ""}
                  onChange={(e) => setReplies((prev) => ({ ...prev, [item.id]: e.target.value }))}
                  maxLength={1500}
                  rows={2}
                  placeholder={t(
                    "Scrie feedback-ul pentru această săptămână…",
                    "Write your feedback for this week…",
                  )}
                />
                <div className="flex justify-end">
                  <Button
                    type="submit"
                    variant="secondary"
                    size="sm"
                    icon={Send}
                    loading={busyId === item.id}
                    disabled={!(replies[item.id] ?? "").trim()}
                  >
                    <Text ro="Trimite feedback" en="Send feedback" />
                  </Button>
                </div>
              </form>
            )}
          </Card>
        );
      })}
    </div>
  );
}

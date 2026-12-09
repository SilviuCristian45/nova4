"use client";

// Instrument Share Card Sheet (Section 4.4):
// Format Segmented (Story 9:16 / Post 4:5), Theme Segmented (Obsidian / Paper), live preview,
// privacy toggle, and sticky Save/Share footer inside our Instrument Sheet primitive.

import { useEffect, useMemo, useState } from "react";
import { Download, Share2 } from "lucide-react";
import { exerciseName, type PrShareCardInput, type ShareAspect, type WrappedSummary } from "@replog/shared";
import { renderPrCardCanvas, renderWrappedCardCanvas } from "@/lib/share-cards-canvas";
import type { ShareCardTheme } from "@/lib/share-card-tokens";
import { canShareFile, isIOSLike, shareImageFile } from "@/lib/share-image";
import { useLanguage } from "./language-provider";
import { useUnits } from "./units-provider";
import { Button, Card, Message, Segmented, Sheet, buttonClass } from "./ui";

type ShareCardPayload =
  | { kind: "pr"; data: PrShareCardInput }
  | { kind: "wrapped"; data: WrappedSummary };

export function ShareCardDialog({
  payload,
  onClose,
}: {
  payload: ShareCardPayload;
  onClose: () => void;
}) {
  const { t, language, locale } = useLanguage();
  const { format, toUnit, unit } = useUnits();
  const [aspect, setAspect] = useState<ShareAspect>("story");
  const [theme, setTheme] = useState<ShareCardTheme>("obsidian");
  const [hideDate, setHideDate] = useState(false);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function render() {
      setFailed(false);
      try {
        let image: Blob;
        if (payload.kind === "pr") {
          const [y, m, d] = payload.data.performedOn.split("-").map(Number);
          const dateLabel = new Date(y, (m || 1) - 1, d || 1).toLocaleDateString(locale, {
            day: "numeric",
            month: "short",
            year: "numeric",
          });
          image = await renderPrCardCanvas(payload.data, {
            aspect,
            theme,
            exerciseLabel: exerciseName(payload.data.exercise, language),
            dateLabel,
            weightFormatted: format(payload.data.weightKg),
            oneRmFormatted: format(payload.data.oneRmKg),
            hideDate,
            labels: {
              badge: t("Record Personal", "Personal Record"),
              bestSet: t("Cel mai bun set", "Best set"),
              est1rm: "E1RM",
              reps: t("repetări", "reps"),
              footer: t("Generat local · privat", "Generated locally · private"),
            },
          });
        } else {
          image = await renderWrappedCardCanvas(payload.data, {
            aspect,
            theme,
            language,
            volumeFormatted: `${Math.round(toUnit(payload.data.totalVolumeKg))
              .toString()
              .replace(/\B(?=(\d{3})+(?!\d))/g, "\u202F")} ${unit.toUpperCase()}`,
            formatExercise: (id) => exerciseName(id, language),
            formatLift: (wKg, reps) => `${format(wKg)} × ${reps}`,
            labels: {
              eyebrow: "REPLOG WRAPPED",
              workouts: t("Sesiuni", "Sessions"),
              sets: t("Serii", "Sets"),
              volume: t("Volum total", "Total volume"),
              streak: t("Serie maximă", "Best streak"),
              weeks: t("săpt", "wk"),
              topExercises: t("Top exerciții", "Top exercises"),
              topMuscles: t("Grupe principale", "Top muscles"),
              bestLift: t("Top set", "Best set"),
            },
          });
        }
        if (cancelled) return;
        setBlob(image);
        setUrl(URL.createObjectURL(image));
      } catch (err) {
        console.error("Share card PNG failed:", err);
        if (!cancelled) setFailed(true);
      }
    }
    void render();
    return () => {
      cancelled = true;
    };
  }, [payload, aspect, theme, hideDate, language, locale, format, toUnit, unit, t]);

  useEffect(() => {
    if (!url) return;
    return () => URL.revokeObjectURL(url);
  }, [url]);

  const filename =
    payload.kind === "pr"
      ? `replog-pr-${payload.data.performedOn}-${theme}.png`
      : `replog-wrapped-${aspect}-${theme}.png`;

  const shareFile = useMemo(
    () => (blob ? new File([blob], filename, { type: "image/png" }) : null),
    [blob, filename],
  );
  const canShare = useMemo(
    () => (typeof navigator !== "undefined" ? canShareFile(navigator, shareFile) : false),
    [shareFile],
  );

  async function handleShare() {
    if (!shareFile || typeof navigator === "undefined") return;
    setNotice(null);
    const title = payload.kind === "pr" ? "RepLog Personal Record" : "RepLog Wrapped";
    const status = await shareImageFile(navigator, shareFile, title);
    if (status === "unsupported") {
      setNotice(
        isIOSLike(navigator.userAgent, navigator.maxTouchPoints ?? 0)
          ? t(
              "Ține apăsat pe imagine sau apasă Descarcă PNG.",
              "Long-press the image or tap Download PNG.",
            )
          : t(
              "Partajarea directă nu este suportată aici — folosește Descarcă PNG.",
              "Direct share is unsupported here — use Download PNG.",
            ),
      );
    } else if (status === "failed") {
      setNotice(t("Partajarea a eșuat. Poți descărca PNG-ul.", "Share failed. You can download the PNG instead."));
    }
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={payload.kind === "pr" ? t("Card Record Personal", "Personal Record Card") : "RepLog Wrapped"}
      size="full"
      footer={
        <>
          {url && (
            <a
              href={url}
              download={filename}
              className={buttonClass({
                variant: canShare ? "secondary" : "primary",
                size: "md",
              })}
            >
              <Download className="size-4" strokeWidth={1.75} />
              <span>{t("Descarcă PNG", "Download PNG")}</span>
            </a>
          )}
          {canShare && shareFile && (
            <Button variant="primary" size="md" icon={Share2} onClick={() => void handleShare()}>
              {t("Distribuie", "Share")}
            </Button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Segmented
            size="sm"
            label={t("Format imagine", "Format")}
            value={aspect}
            onChange={(v) => setAspect(v as ShareAspect)}
            options={[
              { value: "story", label: "Story 9:16" },
              { value: "post", label: "Post 4:5" },
            ]}
          />
          <Segmented
            size="sm"
            label={t("Temă card", "Card theme")}
            value={theme}
            onChange={(v) => setTheme(v as ShareCardTheme)}
            options={[
              { value: "obsidian", label: "Obsidian" },
              { value: "paper", label: "Paper" },
            ]}
          />
        </div>

        {payload.kind === "pr" && (
          <label className="flex min-h-11 cursor-pointer items-center justify-between rounded-md border border-line bg-well px-3.5 py-2 type-body-s text-text-2">
            <span>{t("Ascunde data de pe card (privacy)", "Hide date on card (privacy)")}</span>
            <input
              type="checkbox"
              checked={hideDate}
              onChange={(e) => setHideDate(e.target.checked)}
              className="size-4 accent-accent"
            />
          </label>
        )}

        <Card variant="well" pad="md" className="min-h-64 items-center justify-center">
          {failed ? (
            <Message tone="red">{t("Nu am putut genera imaginea.", "Could not generate image.")}</Message>
          ) : !url ? (
            <span className="type-micro text-text-3">{t("SE GENEREAZĂ PNG...", "RENDERING PNG...")}</span>
          ) : (
            /* eslint-disable-next-line @next/next/no-img-element -- local canvas PNG object URL */
            <img
              src={url}
              alt="RepLog share card preview"
              className="max-h-[48dvh] w-auto rounded-sm border border-line object-contain"
            />
          )}
        </Card>

        {notice && <Message tone="gold">{notice}</Message>}
      </div>
    </Sheet>
  );
}

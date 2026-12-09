"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, Loader2, Share2, X } from "lucide-react";
import { exerciseName, type PrShareCardInput, type ShareAspect, type WrappedSummary } from "@replog/shared";
import { renderPrCardCanvas, renderWrappedCardCanvas } from "@/lib/share-cards-canvas";
import { canShareFile, isIOSLike, shareImageFile } from "@/lib/share-image";
import { useLanguage } from "./language-provider";
import { useUnits } from "./units-provider";
import { Button, Eyebrow, IconButton, Segmented } from "./ui";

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
  const [hideDate, setHideDate] = useState(false);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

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
            exerciseLabel: exerciseName(payload.data.exercise, language),
            dateLabel,
            weightFormatted: format(payload.data.weightKg),
            oneRmFormatted: format(payload.data.oneRmKg),
            hideDate,
            labels: {
              badge: t("Record Personal", "Personal Record"),
              bestSet: t("Cel mai bun set", "Best set"),
              est1rm: t("1RM estimat", "Estimated 1RM"),
              reps: t("repetări", "reps"),
              footer: t("Generat local · privat", "Generated locally · private"),
            },
          });
        } else {
          image = await renderWrappedCardCanvas(payload.data, {
            aspect,
            language,
            volumeFormatted: `${Math.round(toUnit(payload.data.totalVolumeKg)).toLocaleString(locale)} ${unit}`,
            formatExercise: (id) => exerciseName(id, language),
            formatLift: (wKg, reps) => `${format(wKg)} × ${reps}`,
            labels: {
              eyebrow: t("RepLog Wrapped", "RepLog Wrapped"),
              workouts: t("Antrenamente", "Workouts"),
              sets: t("Seturi de lucru", "Working sets"),
              volume: t("Volum total", "Total volume"),
              streak: t("Cel mai bun streak", "Best streak"),
              weeks: t("săpt", "wks"),
              topExercises: t("Top exerciții", "Top exercises"),
              topMuscles: t("Grupe principale", "Top muscles"),
              bestLift: t("Cel mai tare set", "Top lift"),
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
  }, [payload, aspect, hideDate, language, locale, format, toUnit, unit, t]);

  useEffect(() => {
    if (!url) return;
    return () => URL.revokeObjectURL(url);
  }, [url]);

  const filename = payload.kind === "pr"
    ? `replog-pr-${payload.data.performedOn}.png`
    : `replog-wrapped-${aspect}.png`;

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
          ? t("Ține apăsat pe imagine sau apasă Descarcă pentru a salva PNG-ul.", "Long-press the image or tap Download to save the PNG.")
          : t("Partajarea directă nu este suportată aici — folosește Descarcă PNG.", "Direct share is unsupported here — use Download PNG."),
      );
    } else if (status === "failed") {
      setNotice(t("Partajarea a eșuat. Poți descărca PNG-ul.", "Share failed. You can download the PNG instead."));
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={payload.kind === "pr" ? t("Card PR", "PR Card") : t("Card Wrapped", "Wrapped Card")}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92dvh] w-full max-w-md flex-col gap-3.5 overflow-y-auto rounded-lg border border-card-border bg-card p-5 shadow-2xl">
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-col gap-0.5">
            <Eyebrow>{payload.kind === "pr" ? t("PR Card · PNG", "PR Card · PNG") : t("Wrapped · PNG", "Wrapped · PNG")}</Eyebrow>
            <h2 className="text-[17px] font-bold text-foreground">
              {t("Gata de Instagram Story / WhatsApp", "Ready for Instagram Story / WhatsApp")}
            </h2>
          </div>
          <IconButton plain icon={X} label={t("Închide", "Close")} onClick={onClose} />
        </div>

        <Segmented
          inCard
          label={t("Format imagine", "Image format")}
          value={aspect}
          onChange={(v) => setAspect(v as ShareAspect)}
          options={[
            { value: "story", label: "Story (9:16)" },
            { value: "post", label: "Post (4:5)" },
          ]}
        />

        {payload.kind === "pr" && (
          <label className="flex cursor-pointer items-center justify-between rounded-md border border-card-border bg-inner px-3 py-2 text-xs font-medium text-soft">
            <span>{t("Ascunde data de pe card (privacy)", "Hide date on card (privacy)")}</span>
            <input
              type="checkbox"
              checked={hideDate}
              onChange={(e) => setHideDate(e.target.checked)}
              className="size-4 accent-lime"
            />
          </label>
        )}

        <div className="flex min-h-[260px] items-center justify-center rounded-md bg-background/80 p-2">
          {failed ? (
            <p className="text-sm text-red-text">{t("Nu am putut genera imaginea.", "Could not generate image.")}</p>
          ) : !url ? (
            <Loader2 className="size-6 animate-spin text-lime-text" />
          ) : (
            /* eslint-disable-next-line @next/next/no-img-element -- local canvas object URL */
            <img
              src={url}
              alt="RepLog share card preview"
              className="max-h-[48dvh] w-auto rounded-md border border-card-border object-contain"
            />
          )}
        </div>

        {notice && <p className="text-xs font-medium text-gold-text">{notice}</p>}

        <div className="flex flex-wrap gap-2">
          {canShare && shareFile && (
            <Button icon={Share2} onClick={() => void handleShare()} className="flex-1">
              {t("Distribuie", "Share")}
            </Button>
          )}
          {url && (
            <a
              href={url}
              download={filename}
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full bg-control px-4 text-sm font-semibold text-foreground transition-colors hover:bg-control-hover"
            >
              <Download className="size-4" aria-hidden="true" />
              {t("Descarcă PNG", "Download PNG")}
            </a>
          )}
        </div>
      </div>
    </div>
  );
}

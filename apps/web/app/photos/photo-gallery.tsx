"use client";

// Instrument Progress Photos Gallery & Before/After Slider (Section 4.5):
// Month-grouped 3-col mobile / 5-col desktop 3:4 grid (6px radius, 4px gaps), flat bottom bar (no blur),
// compare mode with numbered 1/2 accent markers, and calibrated Before/After slider with 2px white line,
// 28x56 light grip, 50% detent, and full keyboard a11y (1%, Shift 10%, Home/End).

import {
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { useRouter } from "next/navigation";
import { Camera, ChevronLeft, ChevronRight, ExternalLink, GitCompare, Trash2 } from "lucide-react";
import { clientApi } from "@/lib/api/client";
import { localDate } from "@/lib/daily-metrics";
import {
  PHOTO_MAX_BYTES,
  PHOTO_MAX_PER_USER,
  PHOTO_NOTE_MAX,
  fitWithin,
  type PhotoPose,
  type PhotoRow,
} from "@/lib/photos";
import { useLanguage } from "@/app/components/language-provider";
import { useUnits } from "@/app/components/units-provider";
import {
  Badge,
  Button,
  Card,
  Empty,
  Eyebrow,
  Field,
  Input,
  Message,
  Readout,
  Segmented,
  Sheet,
  buttonClass,
  cx,
} from "@/app/components/ui";

export type GalleryPhoto = PhotoRow & { url: string; weight_kg?: number | null };

export function BeforeAfterSlider({
  beforeUrl,
  afterUrl,
  beforeLabel,
  afterLabel,
  beforeWeight,
  afterWeight,
  daysDelta,
  weightDelta,
  poseText,
}: {
  beforeUrl: string;
  afterUrl: string;
  beforeLabel: string;
  afterLabel: string;
  beforeWeight?: string | null;
  afterWeight?: string | null;
  daysDelta?: number | null;
  weightDelta?: string | null;
  poseText?: string | null;
}) {
  const { t } = useLanguage();
  const containerRef = useRef<HTMLDivElement>(null);
  const lastSideRef = useRef<"left" | "right" | "center">("center");
  const [split, setSplit] = useState(50);

  function updateSplit(next: number) {
    const clamped = Math.min(100, Math.max(0, next));
    // Tactile detent when crossing 50%
    const side = clamped < 49 ? "left" : clamped > 51 ? "right" : "center";
    if (side === "center" && lastSideRef.current !== "center") {
      if (typeof navigator !== "undefined") navigator.vibrate?.(8);
    }
    lastSideRef.current = side;
    setSplit(clamped);
  }

  function updateFromClientX(clientX: number) {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    updateSplit(pct);
  }

  function onPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    updateFromClientX(e.clientX);
  }

  function onPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    updateFromClientX(e.clientX);
  }

  function onKeyDown(e: ReactKeyboardEvent<HTMLDivElement>) {
    const step = e.shiftKey ? 10 : 1;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      updateSplit(split - step);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      updateSplit(split + step);
    } else if (e.key === "Home") {
      e.preventDefault();
      updateSplit(0);
    } else if (e.key === "End") {
      e.preventDefault();
      updateSplit(100);
    }
  }

  const beforeChip = [t("ÎNAINTE", "BEFORE"), beforeLabel, beforeWeight].filter(Boolean).join(" · ");
  const afterChip = [t("DUPĂ", "AFTER"), afterLabel, afterWeight].filter(Boolean).join(" · ");

  return (
    <div className="flex flex-col gap-4">
      <div
        ref={containerRef}
        role="slider"
        tabIndex={0}
        aria-label={t("Glisor comparare înainte și după", "Before and after comparison slider")}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(split)}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onKeyDown={onKeyDown}
        className="relative mx-auto aspect-3/4 max-h-[76dvh] w-full max-w-lg cursor-ew-resize select-none overflow-hidden rounded-lg border border-line bg-well shadow-well touch-none"
      >
        {/* After image (full background) */}
        {/* eslint-disable-next-line @next/next/no-img-element -- authenticated private Storage URL */}
        <img
          src={afterUrl}
          alt={afterLabel}
          draggable={false}
          className="pointer-events-none absolute inset-0 size-full object-cover"
        />

        {/* Before image (clipped left side) */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- authenticated private Storage URL */}
          <img
            src={beforeUrl}
            alt={beforeLabel}
            draggable={false}
            className="size-full object-cover"
          />
        </div>

        {/* Flat corner overlays (zero blur) */}
        <span className="pointer-events-none absolute top-3 left-3 max-w-[46%] truncate rounded-xs bg-scrim px-2 py-1 type-micro-s text-white">
          {beforeChip}
        </span>
        <span className="pointer-events-none absolute top-3 right-3 max-w-[46%] truncate rounded-xs bg-scrim px-2 py-1 type-micro-s text-white">
          {afterChip}
        </span>

        {/* 2px white vertical divider line */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 w-0.5 bg-white"
          style={{ left: `${split}%`, transform: "translateX(-50%)" }}
        />

        {/* 28x56 light grip (stays light in both themes because it sits on photos) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 flex h-14 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-ctrl-sm bg-white text-black shadow-float"
          style={{ left: `${split}%` }}
        >
          <ChevronLeft className="size-3 -mr-0.5" strokeWidth={2.25} />
          <ChevronRight className="size-3 -ml-0.5" strokeWidth={2.25} />
        </div>
      </div>

      {/* Summary strip beneath the well (L2 well divided by rules) */}
      {(daysDelta != null || weightDelta || poseText) && (
        <Card variant="well" pad="none" className="mx-auto w-full max-w-lg">
          <div className="grid grid-cols-3 divide-x divide-line">
            <div className="p-3">
              <Readout
                label={t("Δ ZILE", "Δ DAYS")}
                value={daysDelta ?? "—"}
                size="m"
              />
            </div>
            <div className="p-3">
              <Readout
                label={t("Δ GREUTATE", "Δ WEIGHT")}
                value={weightDelta ?? "—"}
                size="m"
              />
            </div>
            <div className="p-3">
              <Readout
                label={t("POZIȚIE", "POSE")}
                value={(poseText ?? "—").toUpperCase()}
                size="s"
              />
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}

async function toJpeg(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const { width, height } = fitWithin(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  for (const quality of [0.85, 0.7, 0.55]) {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (blob && blob.size <= PHOTO_MAX_BYTES) return blob;
  }
  throw new Error("too-large");
}

const daysBetween = (a: string, b: string) =>
  Math.round(Math.abs(Date.parse(b) - Date.parse(a)) / 86_400_000);

export default function PhotoGallery({ photos }: { photos: GalleryPhoto[] }) {
  const { t, locale } = useLanguage();
  const { format, toUnit, unit } = useUnits();
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);

  const [adding, setAdding] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [date, setDate] = useState("");
  const [pose, setPose] = useState<PhotoPose>("front");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<PhotoPose | "all">("all");
  const [viewing, setViewing] = useState<GalleryPhoto | null>(null);
  const [comparing, setComparing] = useState(false);
  const [compareSheetOpen, setCompareSheetOpen] = useState(false);
  const [compareMode, setCompareMode] = useState<"slider" | "side">("slider");
  const [picked, setPicked] = useState<string[]>([]);

  const poseLabel: Record<PhotoPose, string> = {
    front: t("Față", "Front"),
    side: t("Profil", "Side"),
    back: t("Spate", "Back"),
    other: t("Altele", "Other"),
  };

  const formatShortDate = (iso: string) =>
    new Date(`${iso}T00:00:00`).toLocaleDateString(locale, { day: "2-digit", month: "short" });
  const formatFullDate = (iso: string) =>
    new Date(`${iso}T00:00:00`).toLocaleDateString(locale, {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  const formatMonthKey = (iso: string) => iso.slice(0, 7);
  const formatMonthHeader = (monthKey: string) =>
    new Date(`${monthKey}-01T00:00:00`).toLocaleDateString(locale, { month: "long", year: "numeric" });

  const shown = photos.filter((photo) => filter === "all" || photo.pose === filter);
  const months = [...new Set(shown.map((photo) => formatMonthKey(photo.taken_on)))];

  const chosen = picked
    .map((id) => photos.find((photo) => photo.id === id))
    .filter((photo): photo is GalleryPhoto => Boolean(photo))
    .sort((a, b) => a.taken_on.localeCompare(b.taken_on));

  function openForm() {
    setDate(localDate());
    setError(null);
    setAdding(true);
  }

  async function save() {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const blob = await toJpeg(file);
      const { id, uploadUrl } = await clientApi<{ id: string; path: string; uploadUrl: string }>(
        "/photos/upload-url",
        {
          method: "POST",
          body: { sizeBytes: blob.size },
        },
      );

      const putRes = await fetch(uploadUrl, {
        method: "PUT",
        credentials: "same-origin",
        headers: { "Content-Type": "image/jpeg" },
        body: blob,
      });
      if (!putRes.ok) {
        throw new Error(t("Încărcarea imaginii a eșuat.", "Image upload failed."));
      }

      await clientApi("/photos", {
        method: "POST",
        body: {
          id,
          takenOn: date,
          pose,
          note: note.trim() || null,
          sizeBytes: blob.size,
        },
      });

      setFile(null);
      setNote("");
      setAdding(false);
      router.refresh();
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : String(caught);
      setError(
        message === "too-large"
          ? t("Poza este prea mare.", "The photo is too large.")
          : /Photo limit|200/i.test(message)
            ? t(`Limita este de ${PHOTO_MAX_PER_USER} de poze.`, `The limit is ${PHOTO_MAX_PER_USER} photos.`)
            : message,
      );
    } finally {
      setBusy(false);
    }
  }

  async function remove(photo: GalleryPhoto) {
    setBusy(true);
    try {
      await clientApi(`/photos/${encodeURIComponent(photo.id)}`, { method: "DELETE" });
      setViewing(null);
      setPicked((current) => current.filter((id) => id !== photo.id));
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Ștergerea a eșuat.", "Delete failed."));
    } finally {
      setBusy(false);
    }
  }

  function handleThumbClick(photo: GalleryPhoto) {
    if (!comparing) {
      setViewing(photo);
      return;
    }
    setPicked((current) =>
      current.includes(photo.id)
        ? current.filter((id) => id !== photo.id)
        : [...current.slice(-1), photo.id],
    );
  }

  const compareWeightDelta =
    chosen.length === 2 && chosen[0].weight_kg != null && chosen[1].weight_kg != null
      ? (() => {
          const d = toUnit(chosen[1].weight_kg - chosen[0].weight_kg);
          return `${d > 0 ? "+" : ""}${d.toFixed(1)} ${unit.toUpperCase()}`;
        })()
      : null;

  return (
    <div className="flex flex-col gap-6">
      {/* Controls bar: Pose filter Segmented sm + Compare + Add photo */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {photos.length > 0 ? (
          <Segmented
            size="sm"
            scroll
            label={t("Filtru poziție", "Pose filter")}
            value={filter}
            onChange={(val) => setFilter(val as PhotoPose | "all")}
            options={[
              { value: "all", label: t("Toate", "All") },
              ...(["front", "side", "back"] as const).map((value) => ({ value, label: poseLabel[value] })),
            ]}
          />
        ) : (
          <div />
        )}

        <div className="flex flex-wrap items-center gap-2">
          {photos.length >= 2 && (
            <Button
              variant="secondary"
              size="sm"
              icon={GitCompare}
              onClick={() => {
                setComparing((v) => !v);
                setPicked([]);
                setCompareSheetOpen(false);
              }}
            >
              {comparing ? t("Anulează", "Cancel") : t("Compară", "Compare")}
            </Button>
          )}
          <Button variant={comparing ? "secondary" : "primary"} size="sm" icon={Camera} onClick={openForm}>
            {t("Adaugă poză", "Add photo")}
          </Button>
        </div>
      </div>

      {error && <Message tone="red">{error}</Message>}

      {comparing && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-y border-line py-3">
          <Message tone="ice">
            {picked.length < 2
              ? t("Selectează 2 poze din galerie pentru comparare Before / After.", "Select 2 photos from the gallery to compare Before / After.")
              : t("2 poze selectate — gata de comparare.", "2 photos selected — ready to compare.")}
          </Message>
          {chosen.length === 2 && (
            <Button variant="primary" size="md" onClick={() => setCompareSheetOpen(true)}>
              {t("Compară", "Compare")}
            </Button>
          )}
        </div>
      )}

      {/* Gallery grouped by month (3 cols mobile, 5 cols desktop, 6px radius, 4px gaps) */}
      {photos.length === 0 ? (
        <Empty
          icon={Camera}
          title={t("Nicio poză de progres", "No progress photos")}
          action={
            <Button variant="secondary" size="sm" icon={Camera} onClick={openForm}>
              {t("Adaugă prima poză", "Add first photo")}
            </Button>
          }
        >
          {t("Pozele tale rămân criptate și private pe contul tău.", "Your photos stay encrypted and private to your account.")}
        </Empty>
      ) : (
        months.map((monthKey) => {
          const monthPhotos = shown.filter((photo) => formatMonthKey(photo.taken_on) === monthKey);
          return (
            <section key={monthKey} className="flex flex-col gap-3">
              <Eyebrow>{formatMonthHeader(monthKey)}</Eyebrow>
              <div className="grid grid-cols-3 gap-1 lg:grid-cols-5">
                {monthPhotos.map((photo) => {
                  const pickIdx = picked.indexOf(photo.id);
                  const isPicked = pickIdx >= 0;
                  return (
                    <button
                      key={photo.id}
                      type="button"
                      onClick={() => handleThumbClick(photo)}
                      aria-pressed={comparing ? isPicked : undefined}
                      className={cx(
                        "group relative aspect-3/4 overflow-hidden rounded-sm bg-well text-left transition-[outline-color] dur-fast",
                        isPicked && "ring-2 ring-accent",
                      )}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element -- signed Storage URL */}
                      <img
                        src={photo.url}
                        alt={`${poseLabel[photo.pose]} · ${formatFullDate(photo.taken_on)}`}
                        loading="lazy"
                        className="size-full object-cover"
                      />

                      {/* Compare mode numbered 1/2 accent corner marker */}
                      {comparing && isPicked && (
                        <span className="type-micro absolute top-2 right-2 flex size-6 items-center justify-center rounded-xs bg-accent font-semibold text-accent-ink">
                          {pickIdx + 1}
                        </span>
                      )}

                      {/* Flat bottom bar (no blur): date left, weight badge right */}
                      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-1 bg-scrim px-2 py-1.5">
                        <span className="type-micro-s truncate text-white">{formatShortDate(photo.taken_on)}</span>
                        {photo.weight_kg != null && (
                          <Badge tone="neutral">{format(photo.weight_kg)}</Badge>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })
      )}

      {/* Add Photo Sheet */}
      <Sheet
        open={adding}
        onClose={() => {
          setAdding(false);
          setFile(null);
        }}
        title={t("Adaugă poză de progres", "Add progress photo")}
        size="auto"
        footer={
          <>
            <Button
              variant="ghost"
              size="md"
              disabled={busy}
              onClick={() => {
                setAdding(false);
                setFile(null);
              }}
            >
              {t("Anulează", "Cancel")}
            </Button>
            <Button
              variant="primary"
              size="md"
              loading={busy}
              disabled={!file || !date}
              onClick={() => void save()}
            >
              {t("Salvează", "Save")}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            hidden
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          />
          <Button variant="secondary" size="lg" block icon={Camera} onClick={() => fileInput.current?.click()}>
            {file ? file.name : t("Alege o poză", "Choose a photo")}
          </Button>
          <div className="flex flex-col gap-1.5">
            <Eyebrow>{t("POZIȚIE", "POSE")}</Eyebrow>
            <Segmented
              size="sm"
              fit="equal"
              label={t("Poziție", "Pose")}
              value={pose}
              onChange={(val) => setPose(val as PhotoPose)}
              options={(Object.keys(poseLabel) as PhotoPose[]).map((value) => ({
                value,
                label: poseLabel[value],
              }))}
            />
          </div>
          <Field label={t("DATA", "DATE")} htmlFor="photo-date">
            <Input
              id="photo-date"
              type="date"
              value={date}
              max={localDate()}
              onChange={(event) => setDate(event.target.value)}
            />
          </Field>
          <Field label={t("NOTIȚĂ (OPȚIONAL)", "NOTE (OPTIONAL)")} htmlFor="photo-note">
            <Input
              id="photo-note"
              value={note}
              maxLength={PHOTO_NOTE_MAX}
              onChange={(event) => setNote(event.target.value)}
            />
          </Field>
        </div>
      </Sheet>

      {/* Single Photo Viewer Sheet */}
      <Sheet
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={viewing ? `${poseLabel[viewing.pose]} · ${formatFullDate(viewing.taken_on)}` : ""}
        size="full"
        desktopSize="lg"
        footer={
          viewing ? (
            <>
              <a
                href={viewing.url}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonClass({ variant: "secondary", size: "sm" })}
              >
                <ExternalLink className="size-4" strokeWidth={1.75} />
                <span>{t("Deschide original", "Open full")}</span>
              </a>
              <Button
                variant="danger"
                size="sm"
                icon={Trash2}
                twoStepConfirm
                loading={busy}
                onClick={() => void remove(viewing)}
              >
                {t("Șterge", "Delete")}
              </Button>
            </>
          ) : undefined
        }
      >
        {viewing && (
          <div className="flex flex-col items-center gap-4">
            <div className="overflow-hidden rounded-lg border border-line bg-well">
              {/* eslint-disable-next-line @next/next/no-img-element -- authenticated private Storage URL */}
              <img
                src={viewing.url}
                alt={`${poseLabel[viewing.pose]} · ${formatFullDate(viewing.taken_on)}`}
                className="max-h-[68dvh] w-auto object-contain"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="outline">{poseLabel[viewing.pose]}</Badge>
              {viewing.weight_kg != null && <Badge tone="neutral">{format(viewing.weight_kg)}</Badge>}
            </div>
            {viewing.note && <p className="type-body-s text-text-2">{viewing.note}</p>}
          </div>
        )}
      </Sheet>

      {/* Before / After Comparison Sheet */}
      <Sheet
        open={compareSheetOpen && chosen.length === 2}
        onClose={() => setCompareSheetOpen(false)}
        title={t("Comparare progres", "Progress comparison")}
        size="full"
        desktopSize="lg"
      >
        {chosen.length === 2 && (
          <div className="flex flex-col gap-4">
            <div className="flex justify-center">
              <Segmented
                size="sm"
                label={t("Mod comparare", "Compare mode")}
                value={compareMode}
                onChange={(val) => setCompareMode(val as "slider" | "side")}
                options={[
                  { value: "slider", label: t("Slider", "Slider") },
                  { value: "side", label: t("Alăturat", "Side by side") },
                ]}
              />
            </div>

            {compareMode === "slider" ? (
              <BeforeAfterSlider
                beforeUrl={chosen[0].url}
                afterUrl={chosen[1].url}
                beforeLabel={formatFullDate(chosen[0].taken_on)}
                afterLabel={formatFullDate(chosen[1].taken_on)}
                beforeWeight={chosen[0].weight_kg != null ? format(chosen[0].weight_kg) : null}
                afterWeight={chosen[1].weight_kg != null ? format(chosen[1].weight_kg) : null}
                daysDelta={daysBetween(chosen[0].taken_on, chosen[1].taken_on)}
                weightDelta={compareWeightDelta}
                poseText={poseLabel[chosen[0].pose]}
              />
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {chosen.map((item, idx) => (
                  <div key={item.id} className="flex flex-col gap-2">
                    <div className="relative aspect-3/4 overflow-hidden rounded-lg border border-line bg-well">
                      {/* eslint-disable-next-line @next/next/no-img-element -- authenticated private Storage URL */}
                      <img
                        src={item.url}
                        alt={formatFullDate(item.taken_on)}
                        className="size-full object-cover"
                      />
                      <span className="type-micro-s absolute top-2 left-2 rounded-xs bg-scrim px-2 py-1 text-white">
                        {idx === 0 ? t("ÎNAINTE", "BEFORE") : t("DUPĂ", "AFTER")}
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="type-micro text-text-3">{formatFullDate(item.taken_on)}</span>
                      {item.weight_kg != null && (
                        <span className="type-readout-s text-text">{format(item.weight_kg)}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Sheet>
    </div>
  );
}

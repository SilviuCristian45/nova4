"use client";

import { useRef, useState, type PointerEvent as ReactPointerEvent, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { Camera, ExternalLink, GitCompare, Trash2, X } from "lucide-react";
import { clientApi } from "@/lib/api/client";
import { localDate } from "@/lib/daily-metrics";
import {
  PHOTO_MAX_BYTES, PHOTO_MAX_PER_USER, PHOTO_NOTE_MAX, fitWithin, type PhotoPose, type PhotoRow,
} from "@/lib/photos";
import { useLanguage } from "@/app/components/language-provider";
import { useUnits } from "@/app/components/units-provider";
import { Button, Card, Empty, Field, IconButton, Input, Message, Segmented } from "@/app/components/ui";

export type GalleryPhoto = PhotoRow & { url: string; weight_kg?: number | null };

function BeforeAfterSlider({
  before,
  after,
  beforeLabel,
  afterLabel,
  beforeWeight,
  afterWeight,
}: {
  before: GalleryPhoto;
  after: GalleryPhoto;
  beforeLabel: string;
  afterLabel: string;
  beforeWeight: string | null;
  afterWeight: string | null;
}) {
  const { t } = useLanguage();
  const containerRef = useRef<HTMLDivElement>(null);
  const [split, setSplit] = useState(50);

  function updateFromClientX(clientX: number) {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setSplit(Math.min(100, Math.max(0, pct)));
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
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      setSplit((s) => Math.max(0, s - 2));
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      setSplit((s) => Math.min(100, s + 2));
    }
  }

  return (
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
      className="relative mx-auto aspect-[3/4] max-h-[72dvh] w-full max-w-lg cursor-ew-resize select-none overflow-hidden rounded-lg bg-inner touch-none focus-visible:outline-2 focus-visible:outline-lime"
    >
      {/* After image (full background) */}
      {/* eslint-disable-next-line @next/next/no-img-element -- authenticated private Storage URL */}
      <img
        src={after.url}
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
          src={before.url}
          alt={beforeLabel}
          draggable={false}
          className="size-full object-cover"
        />
      </div>

      {/* Overlay date + weight badges */}
      <div className="pointer-events-none absolute top-3 left-3 flex flex-col gap-0.5 rounded-md bg-black/70 px-2.5 py-1.5 text-left backdrop-blur-xs">
        <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-white/70">
          {t("Înainte", "Before")}
        </span>
        <span className="text-xs font-semibold text-white">{beforeLabel}</span>
        {beforeWeight && <span className="font-mono text-xs font-bold text-lime tabular-nums">{beforeWeight}</span>}
      </div>

      <div className="pointer-events-none absolute top-3 right-3 flex flex-col items-end gap-0.5 rounded-md bg-black/70 px-2.5 py-1.5 text-right backdrop-blur-xs">
        <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-white/70">
          {t("După", "After")}
        </span>
        <span className="text-xs font-semibold text-white">{afterLabel}</span>
        {afterWeight && <span className="font-mono text-xs font-bold text-lime tabular-nums">{afterWeight}</span>}
      </div>

      {/* Acid-lime divider line & handle */}
      <div
        className="pointer-events-none absolute inset-y-0 w-0.5 bg-lime shadow-[0_0_12px_rgba(200,240,49,0.75)]"
        style={{ left: `${split}%`, transform: "translateX(-50%)" }}
      />
      <div
        className="pointer-events-none absolute top-1/2 flex size-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-lime font-mono text-sm font-bold text-on-solid shadow-lg"
        style={{ left: `${split}%` }}
      >
        ‹ ›
      </div>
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

const daysBetween = (a: string, b: string) => Math.round(Math.abs(Date.parse(b) - Date.parse(a)) / 86_400_000);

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
  const [compareMode, setCompareMode] = useState<"slider" | "side">("slider");
  const [picked, setPicked] = useState<string[]>([]);

  const poseLabel: Record<PhotoPose, string> = {
    front: t("Față", "Front"), side: t("Profil", "Side"), back: t("Spate", "Back"), other: t("Altele", "Other"),
  };
  const formatDate = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });
  const shown = photos.filter((photo) => filter === "all" || photo.pose === filter);
  const groups = [...new Set(shown.map((photo) => photo.taken_on))];
  const chosen = picked.map((id) => photos.find((photo) => photo.id === id)).filter((photo): photo is GalleryPhoto => !!photo)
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
      const { id, uploadUrl } = await clientApi<{ id: string; path: string; uploadUrl: string }>("/photos/upload-url", {
        method: "POST",
        body: { sizeBytes: blob.size },
      });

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
    if (!window.confirm(t("Ștergi poza? Nu se poate anula (o copie din backup-ul Drive rămâne până ștergi contul sau datele).", "Delete this photo? This cannot be undone (a copy in the Drive backup stays until you delete your account or data)."))) return;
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

  function select(photo: GalleryPhoto) {
    if (!comparing) return setViewing(photo);
    setPicked((current) => current.includes(photo.id) ? current.filter((id) => id !== photo.id) : [...current.slice(-1), photo.id]);
  }

  return (
    <>
      <Card>
        {!adding ? (
          <div className="flex flex-wrap gap-2">
            <Button icon={Camera} onClick={openForm} className="grow">{t("Adaugă poză", "Add photo")}</Button>
            {photos.length >= 2 && (
              <Button variant="secondary" icon={GitCompare} className="grow"
                onClick={() => { setComparing((value) => !value); setPicked([]); }}>
                {comparing ? t("Gata", "Done") : t("Compară", "Compare")}
              </Button>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-3.5">
            <input ref={fileInput} type="file" accept="image/*" hidden onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
            <Button variant="secondary" icon={Camera} onClick={() => fileInput.current?.click()}>
              {file ? file.name : t("Alege o poză", "Choose a photo")}
            </Button>
            <Segmented inCard label={t("Poziție", "Pose")} value={pose} onChange={setPose}
              options={(Object.keys(poseLabel) as PhotoPose[]).map((value) => ({ value, label: poseLabel[value] }))} />
            <Field label={t("Data", "Date")} htmlFor="photo-date">
              <Input id="photo-date" type="date" value={date} max={localDate()} onChange={(event) => setDate(event.target.value)} />
            </Field>
            <Field label={t("Notiță (opțional)", "Note (optional)")} htmlFor="photo-note">
              <Input id="photo-note" value={note} maxLength={PHOTO_NOTE_MAX} onChange={(event) => setNote(event.target.value)} />
            </Field>
            <div className="flex gap-2">
              <Button variant="secondary" disabled={busy} onClick={() => { setAdding(false); setFile(null); }}>{t("Anulează", "Cancel")}</Button>
              <Button className="grow" busy={busy} disabled={!file || !date} onClick={save}>{t("Salvează", "Save")}</Button>
            </div>
          </div>
        )}
        {error && <Message>{error}</Message>}
        {comparing && <Message tone="ice">{t("Alege două poze de comparat.", "Pick two photos to compare.")}</Message>}
      </Card>

      {photos.length > 0 && (
        <Segmented label={t("Filtru poziție", "Pose filter")} value={filter} onChange={setFilter}
          options={[{ value: "all" as const, label: t("Toate", "All") }, ...(["front", "side", "back"] as const).map((value) => ({ value, label: poseLabel[value] }))]} />
      )}

      {photos.length === 0 ? (
        <Empty icon={Camera}>{t("Nu ai nicio poză de progres încă.", "You have no progress photos yet.")}</Empty>
      ) : groups.map((day) => (
        <section key={day} className="flex flex-col gap-2">
          <h2 className="px-1 text-[15px] font-semibold">{formatDate(day)}</h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {shown.filter((photo) => photo.taken_on === day).map((photo) => (
              <button key={photo.id} type="button" onClick={() => select(photo)} aria-pressed={comparing ? picked.includes(photo.id) : undefined}
                className={`relative aspect-[3/4] overflow-hidden rounded-md bg-inner ${picked.includes(photo.id) ? "ring-2 ring-lime" : ""}`}>
                {/* eslint-disable-next-line @next/next/no-img-element -- signed Storage URL, already resized on upload */}
                <img src={photo.url} alt={`${poseLabel[photo.pose]} · ${formatDate(photo.taken_on)}`} loading="lazy" className="size-full object-cover" />
                <span className="absolute bottom-1.5 left-1.5 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-semibold text-white">{poseLabel[photo.pose]}</span>
                {photo.weight_kg != null && (
                  <span className="absolute bottom-1.5 right-1.5 rounded-full bg-black/60 px-2 py-0.5 font-mono text-[10.5px] font-semibold text-lime tabular-nums">
                    {format(photo.weight_kg)}
                  </span>
                )}
              </button>
            ))}
          </div>
        </section>
      ))}

      {(viewing || (comparing && chosen.length === 2)) && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex flex-col gap-3 overflow-y-auto bg-black/90 p-4">
          <div className="flex justify-end">
            <IconButton icon={X} label={t("Închide", "Close")} onClick={() => { setViewing(null); setPicked([]); }} />
          </div>
          {viewing ? (
            <div className="mx-auto flex w-full max-w-xl flex-col gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element -- signed Storage URL */}
              <img src={viewing.url} alt={poseLabel[viewing.pose]} className="max-h-[75dvh] w-full rounded-md object-contain" />
              <p className="text-sm text-white">
                {formatDate(viewing.taken_on)} · {poseLabel[viewing.pose]}
                {viewing.weight_kg != null ? ` · ${format(viewing.weight_kg)}` : ""}
                {viewing.note ? ` · ${viewing.note}` : ""}
              </p>
              <div className="flex gap-2">
                <a href={viewing.url} target="_blank" rel="noreferrer" className="inline-flex min-h-10 grow items-center justify-center gap-2 rounded-full bg-control px-4 text-sm font-semibold">
                  <ExternalLink className="size-[18px]" />{t("Deschide", "Open")}
                </a>
                <Button small variant="danger" icon={Trash2} busy={busy} onClick={() => remove(viewing)}>{t("Șterge", "Delete")}</Button>
              </div>
            </div>
          ) : (() => {
            const before = chosen[0];
            const after = chosen[1];
            const days = daysBetween(before.taken_on, after.taken_on);
            const delta =
              before.weight_kg != null && after.weight_kg != null
                ? Math.round((toUnit(after.weight_kg) - toUnit(before.weight_kg)) * 10) / 10
                : null;
            return (
              <div className="mx-auto flex w-full max-w-4xl flex-col gap-3.5">
                <div className="mx-auto w-full max-w-xs">
                  <Segmented
                    label={t("Mod comparare", "Comparison mode")}
                    value={compareMode}
                    onChange={setCompareMode}
                    options={[
                      { value: "slider" as const, label: t("Glisor", "Slider") },
                      { value: "side" as const, label: t("Alăturat", "Side by side") },
                    ]}
                  />
                </div>

                {compareMode === "slider" ? (
                  <BeforeAfterSlider
                    before={before}
                    after={after}
                    beforeLabel={formatDate(before.taken_on)}
                    afterLabel={formatDate(after.taken_on)}
                    beforeWeight={before.weight_kg != null ? format(before.weight_kg) : null}
                    afterWeight={after.weight_kg != null ? format(after.weight_kg) : null}
                  />
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    {chosen.map((photo, idx) => (
                      <figure key={photo.id} className="relative flex flex-col gap-1.5">
                        {/* eslint-disable-next-line @next/next/no-img-element -- signed Storage URL */}
                        <img src={photo.url} alt={poseLabel[photo.pose]} className="aspect-[3/4] w-full rounded-md object-cover" />
                        <span className="absolute top-2 left-2 rounded-sm bg-black/70 px-2 py-0.5 font-mono text-[10.5px] font-semibold text-white">
                          {idx === 0 ? t("Înainte", "Before") : t("După", "After")}
                        </span>
                        <figcaption className="text-center text-xs text-white">
                          {formatDate(photo.taken_on)} · {poseLabel[photo.pose]}
                          {photo.weight_kg != null ? ` · ${format(photo.weight_kg)}` : ""}
                        </figcaption>
                      </figure>
                    ))}
                  </div>
                )}

                <div className="mx-auto grid w-full max-w-lg grid-cols-2 gap-3 rounded-lg border border-card-border bg-card p-3.5 text-center">
                  <div className="flex flex-col gap-0.5">
                    <span className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-muted">
                      {t("Între poze", "Between photos")}
                    </span>
                    <span className="font-mono text-lg font-bold text-foreground tabular-nums">
                      {days} {t(days === 1 ? "zi" : "zile", days === 1 ? "day" : "days")}
                    </span>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <span className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-muted">
                      {t("Diferență greutate", "Weight change")}
                    </span>
                    <span className="font-mono text-lg font-bold text-lime-text tabular-nums">
                      {delta === null
                        ? "—"
                        : `${delta > 0 ? "+" : delta < 0 ? "−" : ""}${Math.abs(delta).toLocaleString(locale)} ${unit}`}
                    </span>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      )}
    </>
  );
}

"use client";

// Instrument Rest Timer Bar & Settings (Section 4.3):
// L3 float, 64px high, radius 20, occupies the mobile dock's exact position (hides mobile dock via data-rest-bar-active).
// 2px top progress line depletes full -> empty in accent-text. Tapping digits expands a half Sheet with hero countdown + presets.
// Last 3 seconds: 1 light haptic per second. At 0: warning haptic + audio + 600ms accent background flip (skipped on reduced motion), then dismiss.

import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, BellOff, Minus, Plus, SkipForward, Timer } from "lucide-react";
import { clampRest, DEFAULT_REST_SECONDS, formatClock, remainingSeconds, REST_PRESETS } from "@/lib/rest-timer";
import { useLanguage } from "./language-provider";
import { Button, Eyebrow, Segmented, Sheet, cx } from "./ui";

const STORAGE_KEY = "replog-rest-timer";
type Stored = { duration: number; notify: boolean; endAt: number | null };

function readStored(): Stored {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    return {
      duration: clampRest(Number(parsed.duration ?? DEFAULT_REST_SECONDS)),
      notify: parsed.notify === true,
      endAt: typeof parsed.endAt === "number" && parsed.endAt > Date.now() ? parsed.endAt : null,
    };
  } catch {
    return { duration: DEFAULT_REST_SECONDS, notify: false, endAt: null };
  }
}

function writeStored(value: Stored) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  } catch (error) {
    console.warn("Rest timer preferences could not be saved:", error);
  }
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

async function showNotification(title: string, body: string) {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  const options = {
    body,
    tag: "rest-timer",
    icon: "/icons/icon-192.png",
    vibrate: [200, 100, 200],
    renotify: true,
  } as NotificationOptions;
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    if (registration) await registration.showNotification(title, options);
    else new Notification(title, options);
  } catch (error) {
    console.warn("Rest timer notification failed:", error);
  }
}

export type RestTimer = ReturnType<typeof useRestTimer>;

export function useRestTimer() {
  const { t } = useLanguage();
  const [duration, setDuration] = useState(DEFAULT_REST_SECONDS);
  const [notify, setNotify] = useState(false);
  const [endAt, setEndAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [finished, setFinished] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">("default");
  const audio = useRef<AudioContext | null>(null);
  const lastCueSecondRef = useRef<number | null>(null);

  useEffect(() => {
    async function restore() {
      const stored = readStored();
      setDuration(stored.duration);
      setNotify(stored.notify);
      setEndAt(stored.endAt);
      setPermission(typeof Notification === "undefined" ? "unsupported" : Notification.permission);
    }
    void restore();
  }, []);

  const persist = useCallback((next: Partial<Stored>) => {
    writeStored({ ...readStored(), ...next });
  }, []);

  const beep = useCallback(() => {
    const ctx = audio.current;
    if (!ctx) return;
    for (const offset of [0, 0.25, 0.5]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.2, ctx.currentTime + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + offset + 0.2);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + offset);
      osc.stop(ctx.currentTime + offset + 0.2);
    }
  }, []);

  useEffect(() => {
    if (endAt === null) {
      lastCueSecondRef.current = null;
      return;
    }
    const ticker = window.setInterval(() => {
      const currentNow = Date.now();
      setNow(currentNow);
      const rem = remainingSeconds(endAt, currentNow);
      // Last 3 seconds: one light haptic per second, zero visual pulsing.
      if (rem >= 1 && rem <= 3 && lastCueSecondRef.current !== rem) {
        lastCueSecondRef.current = rem;
        if (typeof navigator !== "undefined") navigator.vibrate?.(12);
      }
    }, 250);

    const done = window.setTimeout(() => {
      setEndAt(null);
      persist({ endAt: null });
      beep();
      if (typeof navigator !== "undefined") navigator.vibrate?.([180, 90, 180]);
      if (notify) {
        void showNotification(
          t("Pauza s-a terminat", "Rest is over"),
          t("Timpul pentru următorul set!", "Time for your next set!"),
        );
      }
      // Reduced motion: skip the 600ms accent flip and dismiss immediately.
      if (!prefersReducedMotion()) {
        setFinished(true);
      }
    }, Math.max(0, endAt - Date.now()));

    return () => {
      clearInterval(ticker);
      clearTimeout(done);
    };
  }, [endAt, notify, persist, beep, t]);

  // 600ms end flip, then dismiss cleanly returning the mobile dock (Section 4.3).
  useEffect(() => {
    if (!finished) return;
    const hide = window.setTimeout(() => setFinished(false), 600);
    return () => clearTimeout(hide);
  }, [finished]);

  const start = useCallback(() => {
    try {
      audio.current ??= new AudioContext();
      void audio.current.resume();
    } catch {
      // No audio; vibration and notification still work.
    }
    const next = Date.now() + duration * 1000;
    lastCueSecondRef.current = null;
    setNow(Date.now());
    setFinished(false);
    setEndAt(next);
    persist({ endAt: next });
  }, [duration, persist]);

  const adjust = useCallback(
    (seconds: number) => {
      setEndAt((current) => {
        if (current === null) return current;
        const next = Math.max(Date.now() + 1000, current + seconds * 1000);
        persist({ endAt: next });
        return next;
      });
    },
    [persist],
  );

  const skip = useCallback(() => {
    setEndAt(null);
    setFinished(false);
    persist({ endAt: null });
  }, [persist]);

  const chooseDuration = useCallback(
    (seconds: number) => {
      const value = clampRest(seconds);
      setDuration(value);
      persist({ duration: value });
    },
    [persist],
  );

  const toggleNotify = useCallback(async () => {
    if (notify) {
      setNotify(false);
      persist({ notify: false });
      return;
    }
    if (typeof Notification === "undefined") {
      setPermission("unsupported");
      return;
    }
    const result =
      Notification.permission === "default" ? await Notification.requestPermission() : Notification.permission;
    setPermission(result);
    if (result === "granted") {
      setNotify(true);
      persist({ notify: true });
    }
  }, [notify, persist]);

  return {
    duration,
    notify,
    permission,
    finished,
    running: endAt !== null,
    remaining: endAt === null ? 0 : remainingSeconds(endAt, now),
    start,
    adjust,
    skip,
    chooseDuration,
    toggleNotify,
  };
}

export function RestTimerSettings({ timer }: { timer: RestTimer }) {
  const { t } = useLanguage();
  return (
    <div className="flex flex-col gap-2.5 border-t border-line pt-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="type-micro inline-flex items-center gap-1.5 text-text-3">
          <Timer className="size-3.5" strokeWidth={1.75} />
          {t("PAUZĂ AUTOMATĂ", "AUTO REST")}
        </span>
        <Button
          variant="ghost"
          size="sm"
          icon={timer.notify ? Bell : BellOff}
          aria-pressed={timer.notify}
          onClick={() => void timer.toggleNotify()}
        >
          {timer.notify ? t("Notificări ON", "Notify ON") : t("Notificări", "Notify")}
        </Button>
      </div>
      <Segmented
        size="sm"
        scroll
        label={t("Durată pauză", "Rest duration")}
        value={String(timer.duration)}
        onChange={(val) => timer.chooseDuration(Number(val))}
        options={REST_PRESETS.map((sec) => ({ value: String(sec), label: formatClock(sec) }))}
      />
      {timer.permission === "denied" && (
        <p className="type-body-s text-red">
          {t("Notificările sunt blocate din setările browserului.", "Notifications are blocked in your browser settings.")}
        </p>
      )}
      {timer.permission === "unsupported" && (
        <p className="type-body-s text-text-3">
          {t(
            "Browserul nu suportă notificări. Pe iPhone, adaugă aplicația pe ecranul principal.",
            "This browser does not support notifications. On iPhone, add the app to your home screen.",
          )}
        </p>
      )}
    </div>
  );
}

// Section 4.3: L3 float, 64px, radius 20, replaces mobile dock in exact position.
export function RestTimerBar({
  timer,
  nextLabel,
}: {
  timer: RestTimer;
  nextLabel?: string | null;
}) {
  const { t } = useLanguage();
  const [expanded, setExpanded] = useState(false);
  const visible = timer.running || timer.finished;

  // Hide mobile dock while the Rest Timer Bar occupies the dock slot.
  useEffect(() => {
    if (!visible) return;
    document.documentElement.dataset.restBarActive = "true";
    return () => {
      delete document.documentElement.dataset.restBarActive;
    };
  }, [visible]);

  if (!visible) return null;

  // 2px top progress line depletes from full (100%) to empty (0%).
  const remainingFraction = timer.running
    ? Math.max(0, Math.min(1, timer.remaining / Math.max(1, Math.max(timer.duration, timer.remaining))))
    : 0;

  return (
    <>
      <div
        role="timer"
        aria-live="polite"
        className="no-print dock-offset fixed inset-x-3 z-50 mx-auto max-w-xl lg:bottom-5 lg:left-64 lg:right-6"
      >
        <div
          className={cx(
            "relative flex h-16 items-center justify-between gap-2 overflow-hidden rounded-xl border px-3 shadow-float transition-colors dur-base",
            timer.finished
              ? "border-accent bg-accent text-accent-ink"
              : "border-line-strong bg-float text-text",
          )}
        >
          {/* 2px depleting top progress line */}
          {timer.running && (
            <div aria-hidden="true" className="absolute inset-x-0 top-0 h-0.5 bg-well">
              <div
                className="h-full bg-accent-text transition-[width] dur-base"
                style={{ width: `${remainingFraction * 100}%` }}
              />
            </div>
          )}

          {timer.running ? (
            <>
              {/* Left: tappable MM:SS countdown in accent-text */}
              <button
                type="button"
                onClick={() => setExpanded(true)}
                aria-label={t("Deschide cronometrul de pauză", "Expand rest timer")}
                className="flex min-h-12 shrink-0 items-center px-1.5 text-left"
              >
                <span className="rest-digits text-accent-text">{formatClock(timer.remaining)}</span>
              </button>

              {/* Centre: micro next exercise */}
              <div className="hidden min-w-0 flex-1 flex-col sm:flex">
                <span className="type-micro truncate text-text-3">
                  {nextLabel ? `${t("URMEAZĂ", "NEXT")} · ${nextLabel}` : t("PAUZĂ", "REST")}
                </span>
              </div>

              {/* Right: -15, +15, Skip (>= 48px targets) */}
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => timer.adjust(-15)}
                  aria-label={t("Scade 15 secunde", "Subtract 15 seconds")}
                  className="type-readout-s inline-flex min-h-12 min-w-12 items-center justify-center gap-0.5 rounded-md px-2 text-text-2 transition-colors dur-fast hover:bg-control hover:text-text active:bg-control-hi"
                >
                  <Minus className="size-3.5" strokeWidth={1.75} />
                  <span>15</span>
                </button>
                <button
                  type="button"
                  onClick={() => timer.adjust(15)}
                  aria-label={t("Adaugă 15 secunde", "Add 15 seconds")}
                  className="type-readout-s inline-flex min-h-12 min-w-12 items-center justify-center gap-0.5 rounded-md px-2 text-text-2 transition-colors dur-fast hover:bg-control hover:text-text active:bg-control-hi"
                >
                  <Plus className="size-3.5" strokeWidth={1.75} />
                  <span>15</span>
                </button>
                <button
                  type="button"
                  onClick={timer.skip}
                  aria-label={t("Sari peste pauză", "Skip rest")}
                  className="btn-text-md inline-flex min-h-12 items-center justify-center gap-1.5 rounded-md border border-line-strong bg-control px-3 text-text transition-colors dur-fast hover:bg-control-hi active:translate-y-px"
                >
                  <SkipForward className="size-4" strokeWidth={1.75} />
                  <span>{t("Gata", "Skip")}</span>
                </button>
              </div>
            </>
          ) : (
            <div className="flex w-full items-center justify-between px-2">
              <span className="type-heading text-accent-ink">
                {t("PAUZA S-A TERMINAT", "REST COMPLETE")}
              </span>
              <span className="type-micro text-accent-ink">00:00</span>
            </div>
          )}
        </div>
      </div>

      {/* Expandable half Sheet with hero countdown + presets */}
      <Sheet
        open={expanded && timer.running}
        onClose={() => setExpanded(false)}
        title={t("Cronometru pauză", "Rest timer")}
        size="half"
        footer={
          <Button
            variant="secondary"
            size="lg"
            block
            icon={SkipForward}
            onClick={() => {
              setExpanded(false);
              timer.skip();
            }}
          >
            {t("Sari peste pauză", "Skip rest")}
          </Button>
        }
      >
        <div className="flex flex-col items-center gap-6">
          <span className="type-hero text-accent-text">{formatClock(timer.remaining)}</span>
          {nextLabel && (
            <Eyebrow>
              {t("URMEAZĂ", "NEXT")} · {nextLabel}
            </Eyebrow>
          )}
          <div className="flex items-center gap-3">
            <Button variant="secondary" size="lg" onClick={() => timer.adjust(-15)}>
              −15s
            </Button>
            <Button variant="secondary" size="lg" onClick={() => timer.adjust(15)}>
              +15s
            </Button>
          </div>
          <div className="w-full">
            <RestTimerSettings timer={timer} />
          </div>
        </div>
      </Sheet>
    </>
  );
}

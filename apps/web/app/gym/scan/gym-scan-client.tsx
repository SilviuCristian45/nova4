"use client";

// Instrument QR Check-in Scanner (Section 4.7):
// - Full-screen camera with static 1.5px media-ink reticle (zero animated scan line) + torch toggle
// - Result panel slides up (160ms) as an L3 float readable from 1.5m:
//   * Success: accent fill + accent-ink text, 32px name, CHECKED IN · HH:MM mono 600 20px, membership line
//   * Expiring / Warning: float fill + 8px gold top band
//   * Error / Denied: float fill + 8px red top band

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Html5Qrcode } from "html5-qrcode";
import {
  Camera,
  Dumbbell,
  Flashlight,
  FlashlightOff,
  MapPin,
  QrCode,
  RefreshCw,
  X,
} from "lucide-react";
import { extractQrToken, formatGymOutcomeMessage } from "@replog/shared";
import { Text, useLanguage } from "@/app/components/language-provider";
import {
  Button,
  Card,
  IconButton,
  Input,
  Message,
  Screen,
  buttonClass,
} from "@/app/components/ui";
import { clientApi } from "@/lib/api/client";
import type { ApiScanCheckinResponse } from "@/lib/api/gym-types";
import { ApiError } from "@/lib/api/types";

function getOptionalBrowserCoords(): Promise<{ latitude: number; longitude: number } | null> {
  if (typeof navigator === "undefined" || !navigator.geolocation) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 4000, maximumAge: 30_000 },
    );
  });
}

function vibratePattern(pattern: number | number[]) {
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore unsupported vibrate
    }
  }
}

export type GymOutcomeVariant = "success" | "warning" | "error";

export function GymScanOutcomePanel({
  variant,
  headline,
  timestampLabel,
  statusLine,
  membershipLine,
  detailLine,
  actions,
}: {
  variant: GymOutcomeVariant;
  headline: string;
  timestampLabel: string;
  statusLine: string;
  membershipLine?: string | null;
  detailLine?: string | null;
  actions?: React.ReactNode;
}) {
  if (variant === "success") {
    return (
      <div
        role="status"
        className="animate-sheet-in overflow-hidden rounded-xl bg-accent p-6 text-accent-ink shadow-float sm:p-8"
      >
        <div className="flex flex-col gap-3">
          <p className="num text-[20px] font-semibold leading-tight tracking-[-0.02em] text-accent-ink">
            {timestampLabel}
          </p>
          <h2 className="text-[32px] font-semibold leading-[1.1] tracking-[-0.025em] text-accent-ink">
            {headline}
          </h2>
          <p className="type-body font-medium text-accent-ink/85">{statusLine}</p>
          {membershipLine && (
            <p className="type-micro border-t border-accent-ink/20 pt-3 text-accent-ink">
              {membershipLine}
            </p>
          )}
          {detailLine && (
            <p className="type-readout-s text-accent-ink/85">{detailLine}</p>
          )}
          {actions && <div className="flex flex-wrap gap-2 pt-2">{actions}</div>}
        </div>
      </div>
    );
  }

  const bandClass = variant === "warning" ? "bg-gold" : "bg-red";
  const statusColorClass = variant === "warning" ? "text-gold" : "text-red";

  return (
    <div
      role="status"
      className="animate-sheet-in overflow-hidden rounded-xl border border-line-strong bg-float text-text shadow-float"
    >
      {/* 8px top band (Section 4.7) */}
      <div aria-hidden="true" className={`h-2 w-full ${bandClass}`} />
      <div className="flex flex-col gap-3 p-6 sm:p-8">
        <p className={`num text-[20px] font-semibold leading-tight tracking-[-0.02em] ${statusColorClass}`}>
          {timestampLabel}
        </p>
        <h2 className="text-[32px] font-semibold leading-[1.1] tracking-[-0.025em] text-text">
          {headline}
        </h2>
        <p className="type-body text-text-2">{statusLine}</p>
        {membershipLine && (
          <p className="type-micro border-t border-line pt-3 text-text-3">
            {membershipLine}
          </p>
        )}
        {detailLine && (
          <p className="type-readout-s text-text-2">{detailLine}</p>
        )}
        {actions && <div className="flex flex-wrap gap-2 pt-2">{actions}</div>}
      </div>
    </div>
  );
}

export function GymScanClient({ initialCode }: { initialCode: string }) {
  const { t, locale } = useLanguage();
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [manualCode, setManualCode] = useState("");
  const [result, setResult] = useState<ApiScanCheckinResponse | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const cameraContainerRef = useRef<HTMLDivElement | null>(null);
  const autoTriggeredRef = useRef(false);

  const stopCamera = useCallback(async () => {
    const scanner = scannerRef.current;
    scannerRef.current = null;
    if (scanner && scanner.isScanning) {
      await scanner.stop().catch(() => {});
    }
    setTorchOn(false);
    setTorchSupported(false);
    setCameraActive(false);
  }, []);

  const submitQr = useCallback(
    async (rawInput: string, requestGps = false) => {
      const token = extractQrToken(rawInput);
      if (!token) {
        setApiError(t("Cod QR invalid.", "Invalid QR code."));
        vibratePattern([60, 60, 60]);
        return;
      }
      setSubmitting(true);
      setApiError(null);
      try {
        const coords = requestGps ? await getOptionalBrowserCoords() : null;
        let res = await clientApi<ApiScanCheckinResponse>("/gym/checkins/scan", {
          method: "POST",
          body: {
            qrToken: token,
            ...(coords ? { latitude: coords.latitude, longitude: coords.longitude } : {}),
          },
        });

        if (res.gpsRejected && !coords) {
          const retryCoords = await getOptionalBrowserCoords();
          if (retryCoords) {
            res = await clientApi<ApiScanCheckinResponse>("/gym/checkins/scan", {
              method: "POST",
              body: {
                qrToken: token,
                latitude: retryCoords.latitude,
                longitude: retryCoords.longitude,
              },
            });
          }
        }

        setResult(res);
        if (res.outcome === "allowed") {
          vibratePattern(res.expiringSoon ? [30, 60, 30] : 25);
        } else {
          vibratePattern([60, 60, 60]);
        }
      } catch (err) {
        setApiError(
          err instanceof ApiError
            ? err.message
            : t("Verificarea codului QR a eșuat.", "Failed to verify QR code."),
        );
        vibratePattern([60, 60, 60]);
      } finally {
        setSubmitting(false);
      }
    },
    [t],
  );

  // Auto-submit when opened directly via native phone camera (?code=...)
  useEffect(() => {
    if (initialCode && !autoTriggeredRef.current) {
      autoTriggeredRef.current = true;
      void submitQr(initialCode);
    }
  }, [initialCode, submitQr]);

  // Camera lifecycle
  useEffect(() => {
    if (!cameraActive) return;

    let cancelled = false;
    const scanner = new Html5Qrcode("gym-qr-reader");
    scannerRef.current = scanner;

    scanner
      .start(
        { facingMode: "environment" },
        {
          fps: 10,
          qrbox: { width: 250, height: 250 },
          aspectRatio: 1.0,
        },
        (decodedText) => {
          if (cancelled) return;
          cancelled = true;
          void stopCamera().then(() => submitQr(decodedText));
        },
        () => {
          // Ignore per-frame decode misses
        },
      )
      .then(() => {
        if (cancelled) return;
        try {
          const video = cameraContainerRef.current?.querySelector("video") as HTMLVideoElement | null;
          const track = (video?.srcObject as MediaStream | null)?.getVideoTracks?.()[0];
          const caps = track?.getCapabilities?.() as { torch?: boolean } | undefined;
          if (caps?.torch) setTorchSupported(true);
        } catch {
          // Torch optional
        }
      })
      .catch(() => {
        if (!cancelled) {
          setCameraError(
            t(
              "Nu am putut accesa camera. Permite accesul din browser sau introdu codul manual.",
              "Could not access the camera. Allow browser camera permission or enter the code manually.",
            ),
          );
          setCameraActive(false);
        }
      });

    return () => {
      cancelled = true;
      if (scanner.isScanning) {
        scanner.stop().catch(() => {});
      }
    };
  }, [cameraActive, stopCamera, submitQr, t]);

  async function handleToggleTorch() {
    try {
      const video = cameraContainerRef.current?.querySelector("video") as HTMLVideoElement | null;
      const track = (video?.srcObject as MediaStream | null)?.getVideoTracks?.()[0];
      if (!track) return;
      const next = !torchOn;
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  }

  const outcomeVariant: GymOutcomeVariant | null = result
    ? result.outcome === "allowed"
      ? result.expiringSoon
        ? "warning"
        : "success"
      : "error"
    : null;

  const outcomeText = result
    ? formatGymOutcomeMessage(
        result.outcome,
        {
          endsAt: result.endsAt,
          frozenUntil: result.frozenUntil,
          allowedFromTime: result.allowedFromTime,
          allowedToTime: result.allowedToTime,
          recentCheckinTime: result.recentCheckinTime,
          gpsRejected: result.gpsRejected,
        },
        t,
        locale,
      )
    : null;

  const checkedTimeShort = result
    ? new Date(result.checkedInAt).toLocaleTimeString(locale, {
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";

  const membershipParts: string[] = [];
  if (result?.planName) membershipParts.push(result.planName.toUpperCase());
  if (result?.planType === "session_pack" && result.sessionsAfter !== null) {
    membershipParts.push(
      `${result.sessionsAfter}${result.sessionsTotal ? `/${result.sessionsTotal}` : ""} ${t("ȘEDINȚE", "SESSIONS")}`,
    );
  } else if (result?.daysLeft !== null && result?.daysLeft !== undefined) {
    membershipParts.push(`${result.daysLeft} ${t("ZILE RĂMASE", "DAYS LEFT")}`);
  }

  return (
    <Screen
      width="read"
      eyebrow={t("CHECK-IN QR", "QR CHECK-IN")}
      title={<Text ro="Check-in Sală QR" en="Gym QR Check-in" />}
      back="/gym"
    >
      {apiError && <Message tone="red">{apiError}</Message>}
      {cameraError && <Message tone="red">{cameraError}</Message>}

      {/* Full-screen camera overlay with static reticle (Section 4.7) */}
      {cameraActive && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t("Scanner QR Sală", "Gym QR Scanner")}
          className="fixed inset-0 z-50 flex flex-col bg-black text-media-ink"
        >
          <div className="flex h-14 shrink-0 items-center justify-between border-b border-line bg-float px-4 text-text">
            <div className="flex items-center gap-2">
              <QrCode className="size-4.5 text-accent-text" strokeWidth={1.75} />
              <span className="type-heading text-text">
                <Text ro="Scanează posterul QR" en="Scan QR poster" />
              </span>
            </div>
            <IconButton
              icon={X}
              label={t("Închide camera", "Close camera")}
              variant="ghost"
              size="md"
              onClick={() => void stopCamera()}
            />
          </div>

          <div
            ref={cameraContainerRef}
            className="relative flex flex-1 items-center justify-center overflow-hidden bg-black"
          >
            <div
              id="gym-qr-reader"
              className="h-full w-full [&_video]:h-full [&_video]:w-full [&_video]:object-cover"
            />
            {/* Single static 1.5px media-ink reticle (radius 14px, ZERO animated scan line) */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex items-center justify-center p-6"
            >
              <div className="size-64 max-w-full rounded-lg border-[1.5px] border-media-ink" />
            </div>
          </div>

          <div className="border-t border-line-strong bg-float px-4 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))] text-text shadow-float">
            <div className="mx-auto flex max-w-xl items-center justify-between gap-4">
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="type-micro text-text-3">
                  <Text ro="RECEPȚIE QR" en="QR RECEPTION" />
                </span>
                <p className="type-body-s text-text-2">
                  <Text
                    ro="Încadrează codul QR de la recepție în pătrat."
                    en="Align the reception QR code inside the frame."
                  />
                </p>
              </div>
              {torchSupported && (
                <IconButton
                  icon={torchOn ? Flashlight : FlashlightOff}
                  label={torchOn ? t("Oprește lanterna", "Turn off torch") : t("Pornește lanterna", "Turn on torch")}
                  variant="secondary"
                  size="lg"
                  pressed={torchOn}
                  onClick={() => void handleToggleTorch()}
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* High-legibility 1.5m outcome panel (Section 4.7) */}
      {result && outcomeVariant && (
        <GymScanOutcomePanel
          variant={outcomeVariant}
          headline={
            result.gymName ||
            (result.outcome === "allowed"
              ? t("Check-in confirmat", "Check-in confirmed")
              : t("Acces respins", "Access denied"))
          }
          timestampLabel={
            result.outcome === "allowed"
              ? `${t("VALIDAT", "CHECKED IN")} · ${checkedTimeShort}`
              : `${t("ACCES RESPINS", "ACCESS DENIED")} · ${checkedTimeShort}`
          }
          statusLine={outcomeText ?? ""}
          membershipLine={membershipParts.length > 0 ? membershipParts.join(" · ") : null}
          detailLine={
            result.gpsRejected && result.distanceMeters !== null
              ? `${t("Distanță detectată", "Detected distance")}: ${result.distanceMeters} m`
              : null
          }
          actions={
            <>
              {result.outcome === "allowed" && (
                <Link
                  href="/insert"
                  className={buttonClass({
                    variant: outcomeVariant === "success" ? "secondary" : "primary",
                    size: "md",
                  })}
                >
                  <Dumbbell className="size-4.5" strokeWidth={1.75} />
                  <span><Text ro="Începe antrenamentul" en="Start workout" /></span>
                </Link>
              )}
              <Button
                variant="secondary"
                size="md"
                icon={RefreshCw}
                onClick={() => {
                  setResult(null);
                  setApiError(null);
                  setCameraError(null);
                  setCameraActive(true);
                }}
              >
                <Text ro="Scanează din nou" en="Scan again" />
              </Button>
            </>
          }
        />
      )}

      {!result && (
        <Card
          variant="plate"
          pad="lg"
          header={{ title: t("Scanează posterul QR", "Scan QR poster") }}
        >
          <p className="type-body-s text-text-2">
            <Text
              ro="Îndreaptă camera spre posterul QR de la recepție pentru validare instant."
              en="Point your camera at the reception QR poster for instant validation."
            />
          </p>
          <Button
            variant="primary"
            size="xl"
            block
            icon={Camera}
            loading={submitting}
            onClick={() => {
              setCameraError(null);
              setCameraActive(true);
            }}
          >
            <Text ro="Pornește camera QR" en="Open QR camera" />
          </Button>
        </Card>
      )}

      <Card
        variant="rule"
        pad="none"
        header={{
          title: t("Introducere manuală cod", "Manual code entry"),
          meta: (
            <span className="type-micro flex items-center gap-1 text-text-3">
              <MapPin className="size-3.5" strokeWidth={1.75} />
              GPS
            </span>
          ),
        }}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitQr(manualCode);
          }}
          className="flex flex-col gap-3 pt-3 sm:flex-row sm:items-end"
        >
          <div className="min-w-0 flex-1">
            <Input
              id="manual-qr"
              label={t("COD SAU URL QR", "QR CODE OR URL")}
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="https://…/gym/scan?code=…"
            />
          </div>
          <Button type="submit" variant="secondary" size="md" icon={QrCode} loading={submitting}>
            <Text ro="Validează" en="Validate" />
          </Button>
        </form>
      </Card>
    </Screen>
  );
}

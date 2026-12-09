"use client";

// Instrument Barcode Scanner (Section 4.6):
// Full-screen camera, single rectangular reticle (1.5px media-ink, radius 14),
// bottom L3 float panel with instructions and torch toggle. Zero animated scan line, zero gradient.

import { useEffect, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";
import { Flashlight, FlashlightOff, ScanBarcode, X } from "lucide-react";
import { Text, useLanguage } from "@/app/components/language-provider";
import { IconButton, Message } from "@/app/components/ui";

interface BarcodeScannerProps {
  onResult: (code: string) => void;
  onClose: () => void;
}

export default function BarcodeScanner({
  onResult,
  onClose,
}: BarcodeScannerProps) {
  const { t } = useLanguage();

  const [hasError, setHasError] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    const scanner = new Html5Qrcode("barcode-reader");
    scannerRef.current = scanner;

    scanner
      .start(
        { facingMode: "environment" },
        {
          fps: 10,
          qrbox: { width: 280, height: 150 },
          aspectRatio: 1.0,
        },
        (decodedText) => {
          if (scannerRef.current) {
            scannerRef.current
              .stop()
              .then(() => {
                onResult(decodedText);
              })
              .catch(console.error);
          }
        },
        () => {
          // Ignore per-frame decode misses
        },
      )
      .then(() => {
        if (!active) return;
        try {
          const video = containerRef.current?.querySelector("video") as HTMLVideoElement | null;
          const track = (video?.srcObject as MediaStream | null)?.getVideoTracks?.()[0];
          const caps = track?.getCapabilities?.() as { torch?: boolean } | undefined;
          if (caps?.torch) setTorchSupported(true);
        } catch {
          // Torch capability probe is optional
        }
      })
      .catch((err) => {
        if (!active) return;
        setHasError(true);
        console.error(err);
      });

    return () => {
      active = false;
      if (scannerRef.current && scannerRef.current.isScanning) {
        scannerRef.current.stop().catch(console.error);
      }
      scannerRef.current = null;
    };
  }, [onResult]);

  async function handleToggleTorch() {
    try {
      const video = containerRef.current?.querySelector("video") as HTMLVideoElement | null;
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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("Scanează codul de bare", "Scan barcode")}
      className="fixed inset-0 z-50 flex flex-col bg-black text-media-ink"
    >
      {/* Top solid bar (zero gradient, zero blur) */}
      <div className="relative z-20 flex h-14 shrink-0 items-center justify-between border-b border-line bg-float px-4 text-text">
        <div className="flex items-center gap-2">
          <ScanBarcode className="size-4.5 text-accent-text" strokeWidth={1.75} />
          <h2 className="type-heading text-text">
            <Text ro="Scanează produsul" en="Scan product" />
          </h2>
        </div>
        <IconButton
          icon={X}
          label={t("Închide scannerul", "Close scanner")}
          variant="ghost"
          size="md"
          onClick={onClose}
        />
      </div>

      {/* Camera viewport with single static rectangular reticle */}
      <div
        ref={containerRef}
        className="relative flex flex-1 items-center justify-center overflow-hidden bg-black"
      >
        <div
          id="barcode-reader"
          className="h-full w-full [&_video]:h-full [&_video]:w-full [&_video]:object-cover"
        />

        {/* Static 1.5px media-ink rectangular reticle (radius 14px, no animated scan line) */}
        {!hasError && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex items-center justify-center p-6"
          >
            <div className="h-40 w-full max-w-72 rounded-lg border-[1.5px] border-media-ink" />
          </div>
        )}

        {hasError && (
          <div className="absolute inset-x-4 z-10 mx-auto max-w-md rounded-lg border border-line-strong bg-float p-4 text-text shadow-float">
            <Message tone="red">
              {t(
                "Nu am putut accesa camera. Te rugăm să permiți accesul din browser.",
                "Could not access the camera. Please allow camera access in your browser.",
              )}
            </Message>
          </div>
        )}
      </div>

      {/* Bottom L3 float panel with instructions + torch toggle */}
      <div className="relative z-20 border-t border-line-strong bg-float px-4 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))] text-text shadow-float">
        <div className="mx-auto flex max-w-xl items-center justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="type-micro text-text-3">
              <Text ro="SCANNER COD DE BARE" en="BARCODE SCANNER" />
            </span>
            <p className="type-body-s text-text-2">
              <Text
                ro="Încadrează codul de bare în chenar pentru citire automată."
                en="Align the barcode inside the frame for automatic capture."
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
  );
}

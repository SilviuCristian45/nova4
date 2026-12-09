"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { RefreshCw, WifiOff } from "lucide-react";
import { useOffline } from "@/lib/offline/client";
import { useLanguage } from "./language-provider";
import { Badge, Button, Message } from "./ui";

const HIDDEN_PATHS = new Set(["/", "/login", "/register", "/dev/instrument"]);

// Quiet by default when online & synced; surfaces an Instrument inline status row only when
// offline, syncing, carrying queued mutations, or encountering a sync error.
export function OfflineStatus() {
  const pathname = usePathname();
  const { t } = useLanguage();
  const { ready, online, syncing, pending, error, sync } = useOffline();
  if (!ready || HIDDEN_PATHS.has(pathname)) return null;

  const needsAttention = !online || syncing || pending > 0 || Boolean(error);
  if (!needsAttention) return null;

  const tone = error ? "red" : !online || pending > 0 ? "gold" : "accent";

  return (
    <aside
      aria-label={t("Stare offline", "Offline status")}
      className="no-print mx-auto w-full screen-wide px-4 pt-3 lg:px-8"
    >
      <Message
        tone={tone}
        action={
          <div className="flex items-center gap-2">
            {!online && (
              <Link
                href="/offline"
                className="type-micro text-accent-text transition-opacity dur-fast hover:opacity-80"
              >
                {t("Jurnal offline", "Offline log")}
              </Link>
            )}
            {online && (
              <Button
                variant="ghost"
                size="sm"
                icon={RefreshCw}
                loading={syncing}
                onClick={() => void sync()}
              >
                {t("Sincronizează", "Sync now")}
              </Button>
            )}
          </div>
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          {!online && <WifiOff className="size-3.5 shrink-0 text-gold" strokeWidth={1.75} />}
          <span className="font-medium text-text">
            {!online
              ? t("Mod offline activ", "Offline mode active")
              : syncing
                ? t("Se sincronizează...", "Syncing...")
                : t("Modificări locale în așteptare", "Local changes queued")}
          </span>
          {pending > 0 && (
            <Badge tone="gold">
              {pending} {t("ÎN AȘTEPTARE", "QUEUED")}
            </Badge>
          )}
          {error && <span className="text-red">{error}</span>}
        </div>
      </Message>
    </aside>
  );
}

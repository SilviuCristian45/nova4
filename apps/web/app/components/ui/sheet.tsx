"use client";

// Instrument Sheet & Modal primitive (Section 3.11).
// Centred L3 modal at >= 768px; draggable bottom sheet with grabber below 768px.
// Flat scrim (zero backdrop-blur), focus trap, Esc closes, restores focus to trigger.

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useLanguage } from "@/app/components/language-provider";
import { iconButtonClass } from "./styles";
import { cx } from "./tone";

export type SheetSize = "auto" | "half" | "full";
export type SheetDesktopSize = "md" | "lg";

const subscribeNoop = () => () => {};
function useIsClient() {
  return useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false,
  );
}

function getFocusableElements(root: HTMLElement): HTMLElement[] {
  const selector = [
    "a[href]",
    "button:not([disabled])",
    "input:not([disabled]):not([type='hidden'])",
    "select:not([disabled])",
    "textarea:not([disabled])",
    "[tabindex]:not([tabindex='-1'])",
  ].join(",");
  return Array.from(root.querySelectorAll<HTMLElement>(selector)).filter(
    (el) => el.offsetParent !== null || el === document.activeElement,
  );
}

const mobileHeightClass: Record<SheetSize, string> = {
  auto: "max-h-[88dvh]",
  half: "h-[55dvh] max-h-[88dvh]",
  full: "h-[calc(100dvh-12px)]",
};

const desktopWidthClass: Record<SheetDesktopSize, string> = {
  md: "md:sheet-md",
  lg: "md:sheet-lg",
};

export function Sheet({
  open,
  onClose,
  title,
  size = "auto",
  desktopSize = "md",
  footer,
  children,
  className,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  size?: SheetSize;
  desktopSize?: SheetDesktopSize;
  footer?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const isClient = useIsClient();
  const { t } = useLanguage();
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const dragStateRef = useRef<{ startY: number; startTime: number; active: boolean }>({
    startY: 0,
    startTime: 0,
    active: false,
  });
  const [dragOffset, setDragOffset] = useState(0);

  const handleClose = useCallback(() => {
    setDragOffset(0);
    onClose();
  }, [onClose]);

  // Body scroll lock, focus save/restore, Esc, and Tab focus trap.
  useEffect(() => {
    if (!open) return;

    triggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusTimer = window.requestAnimationFrame(() => {
      const panel = panelRef.current;
      if (!panel) return;
      const focusables = getFocusableElements(panel);
      (focusables[0] ?? panel).focus();
    });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        handleClose();
        return;
      }
      if (event.key !== "Tab") return;
      const panel = panelRef.current;
      if (!panel) return;
      const focusables = getFocusableElements(panel);
      if (focusables.length === 0) {
        event.preventDefault();
        panel.focus();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey) {
        if (document.activeElement === first || !panel.contains(document.activeElement)) {
          event.preventDefault();
          last?.focus();
        }
      } else if (document.activeElement === last || !panel.contains(document.activeElement)) {
        event.preventDefault();
        first?.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.cancelAnimationFrame(focusTimer);
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      const trigger = triggerRef.current;
      if (trigger && trigger.isConnected) {
        trigger.focus();
      }
    };
  }, [open, handleClose]);

  function onDragStart(event: ReactPointerEvent<HTMLDivElement>) {
    if (window.innerWidth >= 768) return;
    if ((event.target as HTMLElement).closest("button")) return;
    dragStateRef.current = { startY: event.clientY, startTime: performance.now(), active: true };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onDragMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (!dragStateRef.current.active) return;
    const delta = Math.max(0, event.clientY - dragStateRef.current.startY);
    setDragOffset(delta);
  }

  function onDragEnd(event: ReactPointerEvent<HTMLDivElement>) {
    if (!dragStateRef.current.active) return;
    const delta = Math.max(0, event.clientY - dragStateRef.current.startY);
    const elapsedSec = Math.max(0.01, (performance.now() - dragStateRef.current.startTime) / 1000);
    const velocityPxPerSec = delta / elapsedSec;
    dragStateRef.current.active = false;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    const panelHeight = panelRef.current?.offsetHeight ?? 400;
    if (delta > panelHeight * 0.25 || velocityPxPerSec > 800) {
      handleClose();
    } else {
      setDragOffset(0);
    }
  }

  if (!isClient || !open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-scrim md:items-center md:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) handleClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        style={dragOffset > 0 ? { transform: `translateY(${dragOffset}px)` } : undefined}
        className={cx(
          "flex w-full flex-col overflow-hidden border border-line-strong bg-float text-text shadow-float outline-none",
          "rounded-t-xl rounded-b-none md:h-auto md:max-h-[85dvh] md:rounded-xl",
          "animate-bottom-sheet-in md:animate-sheet-in",
          mobileHeightClass[size],
          desktopWidthClass[desktopSize],
          className,
        )}
      >
        {/* Mobile grabber + header (drag-to-dismiss zone on < 768px) */}
        <div
          onPointerDown={onDragStart}
          onPointerMove={onDragMove}
          onPointerUp={onDragEnd}
          onPointerCancel={onDragEnd}
          className="shrink-0 touch-none border-b border-line"
        >
          <div className="flex justify-center pt-2 md:hidden" aria-hidden="true">
            <span className="h-1 w-9 rounded-full bg-line-strong" />
          </div>
          <div className="flex h-14 items-center justify-between gap-3 px-5">
            <h2 id={titleId} className="type-heading min-w-0 flex-1 truncate text-text">
              {title}
            </h2>
            <button
              type="button"
              onClick={handleClose}
              aria-label={t("Închide", "Close")}
              title={t("Închide", "Close")}
              className={iconButtonClass({ size: "sm", variant: "ghost" })}
            >
              <X className="size-4.5" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="min-h-0 flex-1 overflow-y-auto p-5">{children}</div>

        {/* Sticky footer */}
        {footer && (
          <div className="flex shrink-0 items-center justify-end gap-2 border-t border-line bg-float px-5 py-3.5">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

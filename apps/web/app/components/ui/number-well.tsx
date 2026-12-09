"use client";

// Instrument NumberWell primitive (Section 3.6).
// L2 recessed well with -/+ steppers (long-press repeat after 400ms at 80ms), locale-aware decimal input
// accepting both "." and ",", keyboard arrows (Shift = 4x), and Enter form submit.

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import { Minus, Plus } from "lucide-react";
import { useLanguage } from "@/app/components/language-provider";
import { cx } from "./tone";

export type NumberWellSize = "md" | "lg";

function roundPrecision(value: number, precision: number): number {
  const factor = Math.pow(10, precision);
  return Math.round(value * factor) / factor;
}

function clampValue(value: number, min?: number, max?: number): number {
  let next = value;
  if (min !== undefined && Number.isFinite(min)) next = Math.max(min, next);
  if (max !== undefined && Number.isFinite(max)) next = Math.min(max, next);
  return next;
}

export function formatWellNumber(
  value: number,
  precision: number,
  locale: "ro" | "en",
): string {
  if (!Number.isFinite(value)) return "";
  const rounded = roundPrecision(value, precision);
  const raw = precision > 0 ? String(rounded) : String(Math.round(rounded));
  return locale === "ro" ? raw.replace(".", ",") : raw;
}

export function parseWellNumber(raw: string): number | null {
  const cleaned = raw.trim().replace(/\s+/g, "").replace(",", ".");
  if (!cleaned || cleaned === "-" || cleaned === ".") return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

export function NumberWell({
  label,
  unit,
  value,
  onChange,
  step = 1,
  min = 0,
  max,
  precision = 2,
  decimalLocale,
  size = "lg",
  headerAction,
  onSubmit,
  name,
  id,
  disabled,
  className,
}: {
  label: ReactNode;
  unit?: ReactNode;
  value: number;
  onChange: (next: number) => void;
  step?: number;
  min?: number;
  max?: number;
  precision?: number;
  decimalLocale?: "ro" | "en";
  size?: NumberWellSize;
  headerAction?: ReactNode;
  onSubmit?: () => void;
  name?: string;
  id?: string;
  disabled?: boolean;
  className?: string;
}) {
  const { language, t } = useLanguage();
  const locale = decimalLocale ?? language;
  const generatedId = useId();
  const inputId = id ?? generatedId;

  const inputRef = useRef<HTMLInputElement>(null);
  const valueRef = useRef(value);
  const holdDelayRef = useRef<number | null>(null);
  const holdIntervalRef = useRef<number | null>(null);

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");

  useEffect(() => {
    valueRef.current = value;
  }, [value]);

  const stopHold = useCallback(() => {
    if (holdDelayRef.current !== null) {
      window.clearTimeout(holdDelayRef.current);
      holdDelayRef.current = null;
    }
    if (holdIntervalRef.current !== null) {
      window.clearInterval(holdIntervalRef.current);
      holdIntervalRef.current = null;
    }
  }, []);

  useEffect(() => stopHold, [stopHold]);

  const applyDelta = useCallback(
    (delta: number) => {
      if (disabled) return;
      const base = Number.isFinite(valueRef.current) ? valueRef.current : 0;
      const next = roundPrecision(clampValue(base + delta, min, max), precision);
      valueRef.current = next;
      onChange(next);
      if (typeof navigator !== "undefined") navigator.vibrate?.(6);
    },
    [disabled, min, max, precision, onChange],
  );

  function startHold(direction: -1 | 1) {
    if (disabled) return;
    stopHold();
    applyDelta(direction * step);
    holdDelayRef.current = window.setTimeout(() => {
      holdIntervalRef.current = window.setInterval(() => {
        applyDelta(direction * step);
      }, 80);
    }, 400);
  }

  function handleFocus() {
    setEditing(true);
    setDraft(formatWellNumber(value, precision, locale));
    window.requestAnimationFrame(() => {
      inputRef.current?.select();
    });
  }

  function commitDraft(raw: string) {
    const parsed = parseWellNumber(raw);
    if (parsed !== null) {
      const next = roundPrecision(clampValue(parsed, min, max), precision);
      valueRef.current = next;
      onChange(next);
    }
    setEditing(false);
  }

  function handleInputChange(raw: string) {
    // Allow digits, single decimal dot or comma, and leading minus when min < 0.
    const pattern = min !== undefined && min < 0 ? /^-?\d*[.,]?\d*$/ : /^\d*[.,]?\d*$/;
    if (!pattern.test(raw)) return;
    setDraft(raw);
    const parsed = parseWellNumber(raw);
    if (parsed !== null) {
      const next = roundPrecision(clampValue(parsed, min, max), precision);
      valueRef.current = next;
      onChange(next);
    }
  }

  function handleKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowUp") {
      event.preventDefault();
      const mult = event.shiftKey ? 4 : 1;
      const next = roundPrecision(clampValue((valueRef.current || 0) + step * mult, min, max), precision);
      valueRef.current = next;
      onChange(next);
      setDraft(formatWellNumber(next, precision, locale));
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      const mult = event.shiftKey ? 4 : 1;
      const next = roundPrecision(clampValue((valueRef.current || 0) - step * mult, min, max), precision);
      valueRef.current = next;
      onChange(next);
      setDraft(formatWellNumber(next, precision, locale));
    } else if (event.key === "Enter") {
      commitDraft(editing ? draft : formatWellNumber(value, precision, locale));
      if (onSubmit) {
        event.preventDefault();
        onSubmit();
      } else {
        const form = event.currentTarget.form;
        if (form) {
          event.preventDefault();
          form.requestSubmit();
        }
      }
    }
  }

  const displayed = editing ? draft : formatWellNumber(value, precision, locale);
  const atMin = min !== undefined && value <= min;
  const atMax = max !== undefined && value >= max;
  const isLg = size === "lg";

  return (
    <div
      className={cx(
        "flex w-full min-w-0 items-stretch overflow-hidden border border-line bg-well shadow-well",
        "transition-[border-color] dur-fast focus-within:border-ring focus-within:ring-1 focus-within:ring-ring",
        isLg ? "well-lg rounded-lg" : "well-md rounded-md",
        disabled && "pointer-events-none opacity-40",
        className,
      )}
    >
      {/* Decrement stepper */}
      <button
        type="button"
        disabled={disabled || atMin}
        aria-label={t("Scade", "Decrease")}
        onPointerDown={(event) => {
          event.preventDefault();
          startHold(-1);
        }}
        onPointerUp={stopHold}
        onPointerLeave={stopHold}
        onPointerCancel={stopHold}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            applyDelta(-step);
          }
        }}
        className={cx(
          "flex shrink-0 select-none items-center justify-center border-r border-line text-text-2",
          "transition-[background-color,color] dur-fast hover:bg-control hover:text-text active:bg-control-hi",
          "disabled:pointer-events-none disabled:opacity-35",
          isLg ? "w-14" : "w-11",
        )}
      >
        <Minus className={isLg ? "size-5.5" : "size-4.5"} strokeWidth={1.75} />
      </button>

      {/* Centre readout + label/unit row */}
      <div
        onClick={() => inputRef.current?.focus()}
        className={cx(
          "flex min-w-0 flex-1 cursor-text flex-col justify-between",
          isLg ? "px-2.5 py-2" : "px-2 py-1.5",
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <label htmlFor={inputId} className="type-micro truncate text-text-3">
            {label}
          </label>
          <div className="flex shrink-0 items-center gap-1.5">
            {unit && <span className="type-micro text-text-3">{unit}</span>}
            {headerAction}
          </div>
        </div>
        <input
          ref={inputRef}
          id={inputId}
          name={name}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          disabled={disabled}
          value={displayed}
          onFocus={handleFocus}
          onBlur={() => commitDraft(draft)}
          onChange={(event) => handleInputChange(event.target.value)}
          onKeyDown={handleKeyDown}
          aria-label={typeof label === "string" ? label : undefined}
          className={cx(
            "w-full min-w-0 border-0 bg-transparent p-0 text-center text-text outline-none focus-visible:outline-none",
            isLg ? "type-readout-l" : "type-readout",
          )}
        />
      </div>

      {/* Increment stepper */}
      <button
        type="button"
        disabled={disabled || atMax}
        aria-label={t("Crește", "Increase")}
        onPointerDown={(event) => {
          event.preventDefault();
          startHold(1);
        }}
        onPointerUp={stopHold}
        onPointerLeave={stopHold}
        onPointerCancel={stopHold}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            applyDelta(step);
          }
        }}
        className={cx(
          "flex shrink-0 select-none items-center justify-center border-l border-line text-text-2",
          "transition-[background-color,color] dur-fast hover:bg-control hover:text-text active:bg-control-hi",
          "disabled:pointer-events-none disabled:opacity-35",
          isLg ? "w-14" : "w-11",
        )}
      >
        <Plus className={isLg ? "size-5.5" : "size-4.5"} strokeWidth={1.75} />
      </button>
    </div>
  );
}

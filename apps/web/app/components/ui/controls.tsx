"use client";

// Instrument interactive controls (Section 3.4-3.7):
// Button (2px bottom loading bar, zero spinners, optional 2-step danger confirm),
// IconButton (>=44px hit area, pressed toggle), Input (inline error state),
// Textarea, Segmented (ResizeObserver sliding indicator + LED readiness variant), Select (uses Sheet).

import {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import { AlertCircle, Check, ChevronDown, Search, type LucideIcon } from "lucide-react";
import { useLanguage } from "@/app/components/language-provider";
import {
  buttonClass,
  iconButtonClass,
  inputClass,
  resolveButtonSize,
  type ButtonSize,
  type ButtonVariant,
  type IconButtonSize,
  type IconButtonVariant,
} from "./styles";
import { Sheet } from "./sheet";
import { cx, type Tone } from "./tone";

export function tap() {
  if (typeof navigator !== "undefined") navigator.vibrate?.(10);
}

const buttonIconSize: Record<ButtonSize, string> = {
  sm: "size-4",
  md: "size-4.5",
  lg: "size-5",
  xl: "size-5.5",
};

type ButtonProps = Omit<ComponentProps<"button">, "onClick"> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  tone?: Tone;
  large?: boolean;
  small?: boolean;
  block?: boolean;
  icon?: LucideIcon;
  iconRight?: LucideIcon;
  loading?: boolean;
  busy?: boolean;
  // Two-step danger confirmation (Section 3.4): first tap arms for 3s, second tap executes.
  twoStepConfirm?: boolean;
  confirmLabel?: ReactNode;
  onClick?: (event: React.MouseEvent<HTMLButtonElement>) => unknown;
};

export function Button({
  variant = "primary",
  size,
  tone,
  large,
  small,
  block,
  icon: Icon,
  iconRight: IconRight,
  loading: loadingProp,
  busy,
  twoStepConfirm,
  confirmLabel,
  disabled,
  onClick,
  className,
  children,
  type = "button",
  ...rest
}: ButtonProps) {
  const { t } = useLanguage();
  const [running, setRunning] = useState(false);
  const [armed, setArmed] = useState(false);
  const armTimerRef = useRef<number | null>(null);

  const isLoading = Boolean(loadingProp || busy || running);
  const resolvedSize = resolveButtonSize({ size, large, small });
  const iconCls = buttonIconSize[resolvedSize];

  useEffect(() => {
    return () => {
      if (armTimerRef.current !== null) window.clearTimeout(armTimerRef.current);
    };
  }, []);

  async function press(event: React.MouseEvent<HTMLButtonElement>) {
    if (isLoading) {
      event.preventDefault();
      return;
    }
    if (variant === "danger" && (twoStepConfirm || confirmLabel) && !armed) {
      event.preventDefault();
      setArmed(true);
      if (armTimerRef.current !== null) window.clearTimeout(armTimerRef.current);
      armTimerRef.current = window.setTimeout(() => setArmed(false), 3000);
      return;
    }
    if (armed) {
      setArmed(false);
      if (armTimerRef.current !== null) {
        window.clearTimeout(armTimerRef.current);
        armTimerRef.current = null;
      }
    }
    if (variant === "primary" || resolvedSize === "lg" || resolvedSize === "xl") tap();
    const result = onClick?.(event);
    if (result && typeof (result as Promise<unknown>).then === "function") {
      setRunning(true);
      try {
        await result;
      } finally {
        setRunning(false);
      }
    }
  }

  return (
    <button
      {...rest}
      type={type}
      disabled={disabled || isLoading}
      aria-busy={isLoading || undefined}
      onClick={press}
      className={buttonClass({ variant, size: resolvedSize, tone, block, className })}
    >
      {Icon && <Icon className={cx(iconCls, "shrink-0")} strokeWidth={1.75} />}
      {armed ? <span>{confirmLabel ?? t("Confirmă", "Confirm")}</span> : children}
      {IconRight && <IconRight className={cx(iconCls, "shrink-0")} strokeWidth={1.75} />}
      {isLoading && (
        <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 overflow-hidden">
          <span
            className={cx(
              "block h-full w-1/3 animate-loading-bar",
              variant === "primary" ? "bg-accent-ink/40" : "bg-accent-text",
            )}
          />
        </span>
      )}
    </button>
  );
}

const iconButtonGlyphSize: Record<IconButtonSize, string> = {
  sm: "size-4",
  md: "size-4.5",
  lg: "size-5",
};

export function IconButton({
  icon: Icon,
  label,
  size = "md",
  variant,
  pressed,
  tone,
  plain,
  className,
  type = "button",
  ...rest
}: Omit<ComponentProps<"button">, "children"> & {
  icon: LucideIcon;
  label: string;
  size?: IconButtonSize;
  variant?: IconButtonVariant;
  pressed?: boolean;
  tone?: Tone;
  plain?: boolean;
}) {
  return (
    <button
      {...rest}
      type={type}
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      className={iconButtonClass({ size, variant, pressed, tone, plain, className })}
    >
      <Icon className={iconButtonGlyphSize[size]} strokeWidth={1.75} />
    </button>
  );
}

export type InputProps = ComponentProps<"input"> & {
  label?: ReactNode;
  error?: ReactNode;
  tall?: boolean;
  big?: boolean;
  center?: boolean;
  compact?: boolean;
};

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, error, tall, big, center, compact, id, className, ...rest },
  ref,
) {
  const autoId = useId();
  const inputId = id ?? (label || error ? autoId : undefined);
  const errorId = error ? `${autoId}-err` : undefined;

  const field = (
    <input
      ref={ref}
      id={inputId}
      aria-invalid={error ? true : rest["aria-invalid"]}
      aria-describedby={errorId ?? rest["aria-describedby"]}
      {...rest}
      className={inputClass({ big, center, compact, tall, error: Boolean(error), className })}
    />
  );

  if (!label && !error) return field;

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      {label && (
        <label htmlFor={inputId} className="type-micro text-text-3">
          {label}
        </label>
      )}
      {field}
      {error && (
        <p id={errorId} role="alert" className="type-body-s flex items-center gap-1.5 text-red">
          <AlertCircle className="size-4 shrink-0" strokeWidth={1.75} />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
});

export function Textarea({ className, error, ...rest }: ComponentProps<"textarea"> & { error?: boolean }) {
  return (
    <textarea
      {...rest}
      aria-invalid={error || rest["aria-invalid"]}
      className={inputClass({
        error,
        className: cx("h-auto min-h-24 resize-y py-2.5", className),
      })}
    />
  );
}

export type SegmentedSize = "sm" | "md";
export type SegmentedFit = "content" | "equal";
export type SegmentedVariant = "default" | "led";

export interface SegmentedOption<T extends string> {
  value: T;
  label: ReactNode;
  icon?: LucideIcon;
  ariaLabel?: string;
}

// Section 3.7: sliding indicator measured via ResizeObserver (handles unequal RO/EN widths),
// roving tabindex + arrow keys, plus `variant="led"` for 1-5 readiness check-in rows.
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  size = "md",
  fit = "content",
  scroll,
  variant = "default",
  label,
  className,
}: {
  value: T;
  options: SegmentedOption<T>[];
  onChange: (value: T) => void;
  size?: SegmentedSize;
  fit?: SegmentedFit;
  scroll?: boolean;
  variant?: SegmentedVariant;
  inCard?: boolean;
  label?: string;
  className?: string;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [indicator, setIndicator] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });

  const activeIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );

  const measureIndicator = useCallback(() => {
    const track = trackRef.current;
    const activeButton = buttonRefs.current[activeIndex];
    if (!track || !activeButton) return;
    setIndicator({
      left: activeButton.offsetLeft,
      width: activeButton.offsetWidth,
      ready: true,
    });
  }, [activeIndex]);

  useLayoutEffect(() => {
    if (variant !== "default") return;
    measureIndicator();
  }, [variant, measureIndicator, options, size, fit]);

  useEffect(() => {
    if (variant !== "default") return;
    const track = trackRef.current;
    if (!track || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => measureIndicator());
    observer.observe(track);
    for (const btn of buttonRefs.current) {
      if (btn) observer.observe(btn);
    }
    return () => observer.disconnect();
  }, [variant, measureIndicator, options.length]);

  useEffect(() => {
    if (!scroll || variant !== "default") return;
    const activeButton = buttonRefs.current[activeIndex];
    activeButton?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
  }, [scroll, variant, activeIndex]);

  function handleKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      nextIndex = (index + 1) % options.length;
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      nextIndex = (index - 1 + options.length) % options.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = options.length - 1;
    }
    if (nextIndex === null) return;
    event.preventDefault();
    const target = options[nextIndex];
    if (target) {
      onChange(target.value);
      buttonRefs.current[nextIndex]?.focus();
    }
  }

  // LED 1-5 readiness rating row (Section 3.7)
  if (variant === "led") {
    const selectedIdx = options.findIndex((option) => option.value === value);
    return (
      <div
        role="radiogroup"
        aria-label={label}
        className={cx("grid w-full gap-1", className)}
        style={{ gridTemplateColumns: `repeat(${Math.max(1, options.length)}, minmax(0, 1fr))` }}
      >
        {options.map((option, index) => {
          const isSelected = index === selectedIdx;
          const isBelow = selectedIdx >= 0 && index < selectedIdx;
          const textLabel = typeof option.label === "string" ? option.label : option.ariaLabel;
          return (
            <button
              key={option.value}
              ref={(el) => {
                buttonRefs.current[index] = el;
              }}
              type="button"
              role="radio"
              aria-checked={isSelected}
              aria-label={option.ariaLabel ?? textLabel}
              tabIndex={isSelected || (selectedIdx < 0 && index === 0) ? 0 : -1}
              onClick={() => onChange(option.value)}
              onKeyDown={(event) => handleKeyDown(event, index)}
              className={cx(
                "relative flex h-7 items-center justify-center rounded-xs border type-micro transition-colors dur-fast",
                "after:absolute after:-inset-y-2 after:inset-x-0 after:content-['']",
                isSelected
                  ? "border-accent-text bg-accent-text text-canvas"
                  : isBelow
                    ? "border-transparent bg-accent-text/35 text-text"
                    : "border-line bg-well text-text-3 hover:border-line-strong hover:text-text-2",
              )}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    );
  }

  const heightCls = size === "sm" ? "h-8" : "h-10";

  return (
    <div
      className={cx(
        "min-w-0",
        scroll ? "w-full overflow-x-auto" : fit === "equal" ? "w-full" : "inline-flex max-w-full",
        className,
      )}
    >
      <div
        ref={trackRef}
        role="radiogroup"
        aria-label={label}
        className={cx(
          "relative inline-flex items-stretch rounded-md border border-line bg-well p-0.5 shadow-well",
          heightCls,
          fit === "equal" && !scroll ? "w-full" : "w-max max-w-full",
          scroll && "w-max",
        )}
      >
        {/* Sliding indicator */}
        {indicator.ready && (
          <span
            aria-hidden="true"
            style={{
              width: `${indicator.width}px`,
              transform: `translateX(${indicator.left}px)`,
            }}
            className="pointer-events-none absolute inset-y-0.5 left-0 rounded-seg border border-line-strong bg-segment-indicator shadow-plate transition-[transform,width] dur-base"
          />
        )}

        {options.map((option, index) => {
          const active = option.value === value;
          const Icon = option.icon;
          const titleText = typeof option.label === "string" ? option.label : option.ariaLabel;
          return (
            <button
              key={option.value}
              ref={(el) => {
                buttonRefs.current[index] = el;
              }}
              type="button"
              role="radio"
              aria-checked={active}
              aria-label={option.ariaLabel}
              title={titleText}
              tabIndex={active ? 0 : -1}
              onClick={() => onChange(option.value)}
              onKeyDown={(event) => handleKeyDown(event, index)}
              className={cx(
                "relative z-10 inline-flex items-center justify-center gap-1.5 rounded-seg px-3 type-body-s font-medium whitespace-nowrap transition-colors dur-fast",
                fit === "equal" && !scroll && "flex-1 basis-0",
                active ? "text-text" : "text-text-2 hover:text-text",
              )}
            >
              {Icon && <Icon className="size-3.5 shrink-0" strokeWidth={1.75} />}
              <span>{option.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export type Option = { value: string; label: string; subtitle?: string };

// Instrument Select: input trigger + L3 Sheet with optional search (zero backdrop-blur, zero hex literals).
export function Select({
  value,
  defaultValue,
  options,
  onChange,
  name,
  title,
  placeholder,
  searchable,
  required,
  disabled,
  error,
  id,
  className,
}: {
  value?: string;
  defaultValue?: string;
  options: Option[];
  onChange?: (value: string) => void;
  name?: string;
  title?: string;
  placeholder?: string;
  searchable?: boolean;
  required?: boolean;
  disabled?: boolean;
  error?: boolean;
  id?: string;
  className?: string;
}) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [own, setOwn] = useState(defaultValue ?? "");
  const [query, setQuery] = useState("");
  const current = value ?? own;
  const selected = options.find((option) => option.value === current);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return needle
      ? options.filter((option) => `${option.label} ${option.subtitle ?? ""}`.toLowerCase().includes(needle))
      : options;
  }, [options, query]);

  function choose(next: string) {
    setOwn(next);
    onChange?.(next);
    setOpen(false);
  }

  return (
    <>
      {name && <input type="hidden" name={name} value={current} required={required} />}
      <button
        type="button"
        id={id}
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={selected?.label ?? placeholder}
        onClick={() => {
          setQuery("");
          setOpen(true);
        }}
        className={inputClass({
          error,
          className: cx("flex items-center justify-between gap-2 text-left", className),
        })}
      >
        <span className="flex min-w-0 flex-1 flex-col">
          <span className={cx("truncate", selected ? "text-text" : "text-text-3")}>
            {selected?.label ?? placeholder ?? ""}
          </span>
        </span>
        {searchable ? (
          <Search className="size-4 shrink-0 text-text-3" strokeWidth={1.75} />
        ) : (
          <ChevronDown className="size-4 shrink-0 text-text-3" strokeWidth={1.75} />
        )}
      </button>

      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={title ?? placeholder ?? t("Selectează", "Select")}
        size={searchable ? "full" : "auto"}
      >
        <div className="flex flex-col gap-3">
          {searchable && (
            <Input
              type="search"
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("Caută...", "Search...")}
            />
          )}
          <div role="listbox" className="flex flex-col">
            {filtered.length === 0 && (
              <p className="type-body-s py-6 text-center text-text-3">
                {t("Niciun rezultat.", "No results.")}
              </p>
            )}
            {filtered.map((option, index) => {
              const isSelected = option.value === current;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => choose(option.value)}
                  className={cx(
                    "flex min-h-12 w-full items-center justify-between gap-3 px-3 text-left transition-colors dur-fast",
                    index > 0 && "border-t border-line",
                    isSelected
                      ? "bg-accent-dim text-accent-text"
                      : "text-text hover:bg-control active:bg-control-hi",
                  )}
                >
                  <span className="flex min-w-0 flex-1 flex-col py-2">
                    <span className="type-body truncate font-medium">{option.label}</span>
                    {option.subtitle && (
                      <span className="type-body-s truncate text-text-2">{option.subtitle}</span>
                    )}
                  </span>
                  {isSelected && <Check className="size-4 shrink-0" strokeWidth={2} />}
                </button>
              );
            })}
          </div>
        </div>
      </Sheet>
    </>
  );
}

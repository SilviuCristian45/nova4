// Instrument class recipes shared by client components and server pages (Section 3.4-3.6).
// Zero raw hex, rgba, px font-size, or duration literals — every value maps to globals.css tokens.

import { cx, toneBorder, toneSoft, toneText, type Tone } from "./tone";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "outline" | "soft";
export type ButtonSize = "sm" | "md" | "lg" | "xl";

const buttonSizeClass: Record<ButtonSize, string> = {
  sm: "h-8 px-3 type-body-s font-medium rounded-ctrl-sm",
  md: "h-10 px-4 btn-text-md rounded-md",
  lg: "h-12 px-5 btn-text-lg rounded-md",
  xl: "h-16 px-6 btn-text-xl rounded-lg",
};

const buttonVariantClass: Record<Exclude<ButtonVariant, "soft">, string> = {
  primary: cx(
    "bg-accent text-accent-ink border-transparent shadow-button",
    "hover:bg-accent-hover active:bg-accent-press active:shadow-none active:translate-y-px",
    "disabled:bg-control disabled:text-text-3 disabled:shadow-none disabled:opacity-100",
    "aria-disabled:bg-control aria-disabled:text-text-3 aria-disabled:shadow-none aria-disabled:opacity-100",
  ),
  secondary: cx(
    "bg-control text-text border-line-strong",
    "hover:bg-control-hi active:bg-control-hi active:translate-y-px",
    "disabled:opacity-40 aria-disabled:opacity-40",
  ),
  outline: cx(
    "bg-transparent text-text border-line-strong",
    "hover:bg-control active:bg-control-hi active:translate-y-px",
    "disabled:opacity-40 aria-disabled:opacity-40",
  ),
  ghost: cx(
    "bg-transparent text-text-2 border-transparent",
    "hover:bg-control hover:text-text active:bg-control-hi active:translate-y-px",
    "disabled:opacity-40 aria-disabled:opacity-40",
  ),
  danger: cx(
    "bg-transparent text-red border-red-outline",
    "hover:bg-red-dim active:bg-red-press active:translate-y-px",
    "disabled:opacity-40 aria-disabled:opacity-40",
  ),
};

export function resolveButtonSize({
  size,
  large,
  small,
}: {
  size?: ButtonSize;
  large?: boolean;
  small?: boolean;
}): ButtonSize {
  if (size) return size;
  if (large) return "lg";
  if (small) return "sm";
  return "md";
}

export function buttonClass({
  variant = "primary",
  size,
  tone = "accent",
  large,
  small,
  block,
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  tone?: Tone;
  large?: boolean;
  small?: boolean;
  block?: boolean;
  className?: string;
} = {}) {
  const resolvedSize = resolveButtonSize({ size, large, small });
  return cx(
    "relative inline-flex shrink-0 items-center justify-center gap-2 overflow-hidden whitespace-nowrap border",
    "transition-[background-color,border-color,color,opacity,transform] dur-fast",
    "disabled:pointer-events-none aria-disabled:pointer-events-none",
    block && "w-full",
    buttonSizeClass[resolvedSize],
    variant === "soft"
      ? cx(toneSoft[tone], toneBorder[tone], "hover:opacity-90 active:translate-y-px disabled:opacity-40")
      : buttonVariantClass[variant],
    className,
  );
}

export type IconButtonSize = "sm" | "md" | "lg";
export type IconButtonVariant = "ghost" | "secondary";

// Hit area is never below 44px: sm (32px visual) and md (40px visual) expand invisibly via ::after.
const iconButtonSizeClass: Record<IconButtonSize, string> = {
  sm: "size-8 rounded-ctrl-sm after:absolute after:-inset-1.5 after:content-['']",
  md: "size-10 rounded-md after:absolute after:-inset-0.5 after:content-['']",
  lg: "size-12 rounded-md",
};

export function iconButtonClass({
  size = "md",
  variant,
  pressed,
  tone,
  plain,
  className,
}: {
  size?: IconButtonSize;
  variant?: IconButtonVariant;
  pressed?: boolean;
  tone?: Tone;
  plain?: boolean;
  className?: string;
} = {}) {
  const resolvedVariant: IconButtonVariant = variant ?? (plain ? "ghost" : "secondary");
  return cx(
    "relative inline-flex shrink-0 items-center justify-center border",
    "transition-[background-color,border-color,color,opacity,transform] dur-fast active:translate-y-px",
    "disabled:pointer-events-none disabled:opacity-40",
    iconButtonSizeClass[size],
    pressed
      ? "border-line-strong bg-control text-accent-text"
      : resolvedVariant === "ghost"
        ? cx(
            "border-transparent bg-transparent hover:bg-control active:bg-control-hi",
            tone ? toneText[tone] : "text-text-2 hover:text-text",
          )
        : tone
          ? cx(toneSoft[tone], toneBorder[tone], "hover:opacity-90")
          : "border-line-strong bg-control text-text-2 hover:bg-control-hi hover:text-text",
    className,
  );
}

export function inputClass({
  big,
  center,
  compact,
  tall,
  error,
  className,
}: {
  big?: boolean;
  center?: boolean;
  compact?: boolean;
  tall?: boolean;
  error?: boolean;
  className?: string;
} = {}) {
  return cx(
    "w-full min-w-0 rounded-md border bg-well text-text shadow-well outline-none",
    tall || big ? "h-12" : "h-11",
    compact ? "px-1.5" : "px-3",
    "transition-[border-color,background-color] dur-fast",
    error
      ? "border-red focus:border-red focus:ring-1 focus:ring-red"
      : "border-line-ui hover:border-line-strong focus:border-ring focus:ring-1 focus:ring-ring",
    "focus-visible:outline-none disabled:pointer-events-none disabled:opacity-40",
    big ? "type-readout" : "type-body",
    (big || center) && "num text-center",
    className,
  );
}

// Server-safe Instrument surface & data display primitives (Section 3.2, 3.3, 3.8-3.10, 3.12).
// Pure physical depth (L0 canvas -> L1 plate -> L2 well -> L3 float), hairline rules, tabular numerals.

import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { ArrowLeft, ArrowUpRight, ChevronRight, type LucideIcon } from "lucide-react";
import { Text } from "@/app/components/language-provider";
import {
  cx,
  toneBar,
  toneBorder,
  toneLeftBar,
  toneSoft,
  toneText,
  type BadgeTone,
  type Tone,
} from "./tone";

export type ScreenWidth = "wide" | "read" | "floor";

const screenWidthClass: Record<ScreenWidth, string> = {
  wide: "screen-wide",
  read: "screen-read",
  floor: "screen-floor",
};

// Kept for legacy callers importing `pageWidth`.
export const pageWidth = "mx-auto w-full screen-wide";

export function Screen({
  width = "wide",
  eyebrow,
  title,
  actions,
  back = "/",
  right,
  children,
  className,
}: {
  width?: ScreenWidth;
  eyebrow?: ReactNode;
  title?: ReactNode;
  actions?: ReactNode;
  back?: string | false;
  right?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const headerActions = actions ?? right;
  const hasHeader = Boolean(eyebrow || title || back || headerActions);

  return (
    <main
      className={cx(
        "mx-auto flex w-full flex-col gap-8 px-4 py-5 pb-24 text-text lg:gap-10 lg:px-8 lg:py-8 lg:pb-12",
        screenWidthClass[width],
        className,
      )}
    >
      {hasHeader && (
        <header className="flex flex-col gap-4 border-b border-line pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            {back && (
              <Link
                href={back}
                aria-label="Back"
                className="relative mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-md border border-line-strong bg-control text-text-2 transition-[background-color,color,transform] dur-fast hover:bg-control-hi hover:text-text active:translate-y-px after:absolute after:-inset-1 after:content-['']"
              >
                <ArrowLeft className="size-4" strokeWidth={1.75} />
                <span className="sr-only">
                  <Text ro="Înapoi" en="Back" />
                </span>
              </Link>
            )}
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
              {title && <h1 className="type-title-l min-w-0 text-text">{title}</h1>}
            </div>
          </div>
          {headerActions && <div className="flex shrink-0 flex-wrap items-center gap-2">{headerActions}</div>}
        </header>
      )}
      {children}
    </main>
  );
}

export function Columns({
  children,
  className,
  three,
  top = true,
}: {
  children: ReactNode;
  className?: string;
  three?: boolean;
  top?: boolean;
}) {
  return (
    <div
      className={cx(
        "grid grid-cols-1 gap-4 md:grid-cols-2 lg:gap-5",
        three && "lg:grid-cols-3",
        top && "items-start",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function Stack({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("flex min-w-0 flex-col gap-4 lg:gap-5", className)}>{children}</div>;
}

export type CardVariant = "plate" | "well" | "float" | "rule";
export type CardPad = "none" | "sm" | "md" | "lg";

const cardVariantClass: Record<CardVariant, string> = {
  plate: "rounded-lg border border-line bg-plate shadow-plate",
  well: "rounded-lg border border-line bg-well shadow-well",
  float: "rounded-xl border border-line-strong bg-float shadow-float",
  rule: "rounded-none border-0 border-t border-line bg-transparent pt-5",
};

const cardPadClass: Record<CardPad, string> = {
  none: "",
  sm: "p-3",
  md: "p-4",
  lg: "p-4 lg:p-5",
};

const cardHeaderPadClass: Record<CardPad, string> = {
  none: "px-4 py-3 lg:px-5",
  sm: "pb-3",
  md: "pb-3",
  lg: "pb-3.5",
};

export interface CardHeaderSlot {
  title: ReactNode;
  meta?: ReactNode;
  action?: ReactNode;
}

export type CardProps = ComponentProps<"section"> & {
  variant?: CardVariant;
  pad?: CardPad;
  header?: ReactNode | CardHeaderSlot;
  footer?: ReactNode;
  interactive?: boolean;
  // Legacy props retained until M6 completes.
  tone?: Tone;
  padded?: boolean;
};

function isCardHeaderSlot(value: ReactNode | CardHeaderSlot): value is CardHeaderSlot {
  return typeof value === "object" && value !== null && "title" in value && !("$$typeof" in value);
}

export function Card({
  children,
  variant = "plate",
  pad,
  header,
  footer,
  interactive,
  tone,
  padded,
  className,
  ...rest
}: CardProps) {
  const resolvedPad: CardPad =
    pad ?? (variant === "rule" ? "none" : padded === false ? "none" : "lg");

  const surfaceClass = tone
    ? cx("rounded-lg border", toneSoft[tone], toneBorder[tone])
    : cardVariantClass[variant];

  const hasBody = children !== undefined && children !== null && children !== false;

  return (
    <section
      {...rest}
      className={cx(
        "flex min-w-0 flex-col",
        surfaceClass,
        variant !== "rule" && cardPadClass[resolvedPad],
        resolvedPad !== "none" ? "gap-3.5" : "gap-0",
        variant !== "rule" && resolvedPad === "none" && "overflow-hidden",
        interactive &&
          "cursor-pointer transition-[border-color,transform] dur-fast hover:border-line-strong active:translate-y-px",
        className,
      )}
    >
      {header && (
        <div
          className={cx(
            "flex flex-wrap items-center justify-between gap-x-3 gap-y-2",
            hasBody && "border-b border-line",
            cardHeaderPadClass[resolvedPad],
          )}
        >
          {isCardHeaderSlot(header) ? (
            <>
              <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                <h2 className="type-heading min-w-0 text-text">{header.title}</h2>
                {header.meta && <span className="type-micro shrink-0 text-text-3">{header.meta}</span>}
              </div>
              {header.action && <div className="shrink-0">{header.action}</div>}
            </>
          ) : (
            header
          )}
        </div>
      )}
      {children}
      {footer && (
        <div
          className={cx(
            "flex items-center justify-between gap-3 border-t border-line pt-3",
            resolvedPad === "none" && "px-4 py-3 lg:px-5",
          )}
        >
          {footer}
        </div>
      )}
    </section>
  );
}

// Section 3.3 alias.
export const Plate = Card;

// Inner maps to Card variant="well" (Section 3.3).
export function Inner({ children, className, ...rest }: ComponentProps<"div">) {
  return (
    <div
      {...rest}
      className={cx("flex flex-col gap-2 rounded-lg border border-line bg-well p-3.5 shadow-well", className)}
    >
      {children}
    </div>
  );
}

export function Label({ children, className, ...rest }: ComponentProps<"label">) {
  return (
    <label {...rest} className={cx("type-micro text-text-3", className)}>
      {children}
    </label>
  );
}

export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cx("type-micro text-text-3", className)}>{children}</span>;
}

export function CardTitle({ children, description }: { children: ReactNode; description?: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <h2 className="type-heading text-text">{children}</h2>
      {description && <p className="type-body-s text-text-2">{description}</p>}
    </div>
  );
}

export function Field({
  label,
  htmlFor,
  children,
  className,
}: {
  label: ReactNode;
  htmlFor?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx("flex min-w-0 flex-col gap-1.5", className)}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
    </div>
  );
}

const badgeToneClass: Record<BadgeTone, string> = {
  neutral: "border-transparent bg-control text-text-2",
  outline: "border-line-strong bg-transparent text-text-2",
  accent: "border-transparent bg-accent-dim text-accent-text",
  lime: "border-transparent bg-accent-dim text-accent-text",
  pr: "border-transparent bg-accent text-accent-ink",
  coral: "border-transparent bg-coral-dim text-coral",
  ice: "border-transparent bg-ice-dim text-ice",
  lilac: "border-transparent bg-lilac-dim text-lilac",
  gold: "border-transparent bg-gold-dim text-gold",
  red: "border-transparent bg-red-dim text-red",
};

const badgeDotClass: Record<BadgeTone, string> = {
  neutral: "bg-text-2",
  outline: "bg-text-2",
  accent: "bg-accent-text",
  lime: "bg-accent-text",
  pr: "bg-accent-ink",
  coral: "bg-coral",
  ice: "bg-ice",
  lilac: "bg-lilac",
  gold: "bg-gold",
  red: "bg-red",
};

export function Badge({
  children,
  tone = "neutral",
  dot,
  live,
  className,
}: {
  children?: ReactNode;
  tone?: BadgeTone;
  dot?: boolean;
  live?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cx(
        "type-micro inline-flex h-5 w-fit shrink-0 items-center gap-1.5 rounded-xs border px-1.5 whitespace-nowrap",
        badgeToneClass[tone],
        className,
      )}
    >
      {(dot || live) && (
        <span
          aria-hidden="true"
          className={cx(
            "size-1.5 shrink-0 rounded-full",
            live ? "bg-accent animate-blink" : badgeDotClass[tone],
          )}
        />
      )}
      {children ?? (tone === "pr" ? "PR" : null)}
    </span>
  );
}

// Section 3.12: inline status row with a 2px left bar in tone — zero filled coloured boxes.
export function Message({
  children,
  tone = "red",
  action,
  className,
}: {
  children: ReactNode;
  tone?: Tone;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      role={tone === "red" ? "alert" : "status"}
      className={cx(
        "flex items-center justify-between gap-3 border-l-2 py-1 pl-3 type-body-s text-text",
        toneLeftBar[tone],
        className,
      )}
    >
      <div className="min-w-0 flex-1">{children}</div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export type ProgressSize = "xs" | "sm" | "md";

const progressHeightClass: Record<ProgressSize, string> = {
  xs: "h-0.5 progress-radius-xs",
  sm: "h-1 progress-radius-sm",
  md: "h-2 progress-radius-sm",
};

// Section 3.9: flat fill on well track, optional target tick, over-target gold cap, or segmented LED bar.
export function ProgressBar({
  value,
  max = 100,
  tone = "accent",
  size = "sm",
  target,
  segments,
  label,
  className,
}: {
  value: number;
  max?: number;
  tone?: Tone;
  size?: ProgressSize;
  target?: number;
  segments?: number;
  label?: string;
  className?: string;
}) {
  const safeMax = max > 0 && Number.isFinite(max) ? max : 100;
  const safeValue = Number.isFinite(value) ? Math.max(0, value) : 0;
  const ratio = safeValue / safeMax;
  const overTarget = safeValue > safeMax;

  if (segments && segments > 0) {
    const filled = Math.min(segments, Math.round(ratio * segments));
    const segHeight = size === "xs" ? "h-1" : size === "md" ? "h-2.5" : "h-1.5";
    return (
      <div
        role="progressbar"
        aria-label={label}
        aria-valuenow={Math.round(safeValue)}
        aria-valuemin={0}
        aria-valuemax={Math.round(safeMax)}
        className={cx("flex w-full items-center gap-0.5", className)}
      >
        {Array.from({ length: segments }, (_, index) => (
          <span
            key={index}
            className={cx(
              "flex-1 progress-radius-xs transition-colors dur-base",
              segHeight,
              index < filled ? toneBar[tone] : "bg-control",
            )}
          />
        ))}
      </div>
    );
  }

  const widthPct = Math.min(100, Math.max(0, ratio * 100));
  const targetPct =
    target !== undefined && Number.isFinite(target)
      ? Math.min(100, Math.max(0, (target / safeMax) * 100))
      : null;

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(safeValue)}
      aria-valuemin={0}
      aria-valuemax={Math.round(safeMax)}
      className={cx("relative w-full bg-well", progressHeightClass[size], className)}
    >
      <div className={cx("h-full w-full overflow-hidden", progressHeightClass[size])}>
        <div
          className={cx("h-full transition-[width] dur-base", toneBar[tone])}
          style={{ width: `${widthPct}%` }}
        />
      </div>
      {overTarget && (
        <span
          aria-hidden="true"
          className={cx("pointer-events-none absolute inset-y-0 right-0 w-2 bg-gold", progressHeightClass[size])}
        />
      )}
      {targetPct !== null && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -top-0.75 -bottom-0.75 w-px bg-text"
          style={{ left: `${targetPct}%` }}
        />
      )}
    </div>
  );
}

// Section 3.12: dashed line-strong frame, inline 20px icon in text-3 (no icon-in-soft-circle), heading + body-s + action.
export function Empty({
  icon: Icon,
  title,
  children,
  action,
  className,
}: {
  icon: LucideIcon;
  title?: ReactNode;
  children: ReactNode;
  action?: ReactNode;
  tone?: Tone;
  className?: string;
}) {
  return (
    <div
      className={cx(
        "flex flex-col items-center gap-3 rounded-lg border border-dashed border-line-strong px-6 py-8 text-center",
        className,
      )}
    >
      <Icon className="size-5 text-text-3" strokeWidth={1.75} />
      {title && <h3 className="type-heading text-text">{title}</h3>}
      <p className="type-body-s max-w-sm text-text-2">{children}</p>
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
}

export type ReadoutSize = "hero" | "l" | "m" | "s";
export type ReadoutDeltaTone = "progress" | "neutral" | "risk";

const readoutValueClass: Record<ReadoutSize, string> = {
  hero: "type-hero",
  l: "type-readout-l",
  m: "type-readout",
  s: "type-readout-s",
};

const deltaToneClass: Record<ReadoutDeltaTone, string> = {
  progress: "text-accent-text",
  neutral: "text-text-2",
  risk: "text-gold",
};

// Section 3.10: Numbers are the hero — JetBrains Mono tabular figures + baseline-aligned 0.45x unit in text-3.
export function Readout({
  value,
  unit,
  label,
  delta,
  deltaTone = "progress",
  size = "l",
  tone,
  live,
  className,
}: {
  value: ReactNode;
  unit?: ReactNode;
  label?: ReactNode;
  delta?: ReactNode;
  deltaTone?: ReadoutDeltaTone;
  size?: ReadoutSize;
  tone?: Tone;
  live?: boolean;
  className?: string;
}) {
  return (
    <div className={cx("flex min-w-0 flex-col gap-1.5", className)}>
      {(label || live) && (
        <span className="type-micro inline-flex items-center gap-1.5 text-text-3">
          {live && <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-accent animate-blink" />}
          <span className="truncate">{label}</span>
        </span>
      )}
      <p className={cx("flex flex-wrap items-baseline text-text", readoutValueClass[size], tone && toneText[tone])}>
        <span>{value}</span>
        {unit && <span className="readout-unit text-text-3">{unit}</span>}
      </p>
      {delta && <span className={cx("type-readout-s", deltaToneClass[deltaTone])}>{delta}</span>}
    </div>
  );
}

// Backward-compatible wrapper around Readout (deprecated in favour of Readout).
export function BigNumber({
  value,
  unit,
  className,
}: {
  value: ReactNode;
  unit?: ReactNode;
  className?: string;
}) {
  return <Readout value={value} unit={unit} size="l" className={className} />;
}

export function TextLink({
  href,
  children,
  tone = "accent",
  className,
}: {
  href: string;
  children: ReactNode;
  tone?: Tone;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cx(
        "group type-body-s inline-flex items-center gap-1 font-medium transition-opacity dur-fast hover:opacity-80",
        toneText[tone],
        className,
      )}
    >
      {children}
      <ChevronRight className="size-3.5 transition-transform dur-fast group-hover:translate-x-0.5" strokeWidth={1.75} />
    </Link>
  );
}

// Kept for existing Nutrition/Coach/Gym hub callers until M5 redesigns those pages.
export function CtaCard({
  href,
  label,
  title,
}: {
  href: string;
  label: ReactNode;
  title: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="group relative flex min-h-24 items-center justify-between gap-4 overflow-hidden rounded-lg border border-line bg-plate p-5 shadow-plate transition-[border-color,transform] dur-fast hover:border-line-strong active:translate-y-px"
    >
      <span aria-hidden="true" className="absolute inset-y-0 left-0 w-0.5 bg-accent-text" />
      <div className="flex min-w-0 flex-col gap-1.5 pl-1">
        <span className="type-micro text-accent-text">{label}</span>
        <span className="type-title text-text">{title}</span>
      </div>
      <ArrowUpRight
        className="size-5 shrink-0 text-text-2 transition-[color,transform] dur-fast group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-accent-text"
        strokeWidth={1.75}
      />
    </Link>
  );
}

// Navigation list inside a single plate divided by 1px hairlines; inline icons (no icon-in-box).
export function LinkList({
  items,
}: {
  items: { href: string; title: ReactNode; subtitle?: ReactNode; icon?: LucideIcon }[];
}) {
  return (
    <Card pad="none">
      {items.map((item, index) => {
        const Icon = item.icon;
        return (
          <div key={item.href}>
            {index > 0 && <div className="mx-4 h-px bg-line lg:mx-5" />}
            <Link
              href={item.href}
              className="group flex min-h-12 items-center gap-3 px-4 py-3 transition-colors dur-fast hover:bg-control active:bg-control-hi lg:px-5"
            >
              {Icon && (
                <Icon
                  className="size-4.5 shrink-0 text-text-3 transition-colors dur-fast group-hover:text-text"
                  strokeWidth={1.75}
                />
              )}
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="type-body font-medium text-text">{item.title}</span>
                {item.subtitle && <span className="type-body-s text-text-2">{item.subtitle}</span>}
              </span>
              <ChevronRight
                className="size-4 shrink-0 text-text-3 transition-transform dur-fast group-hover:translate-x-0.5 group-hover:text-text"
                strokeWidth={1.75}
              />
            </Link>
          </div>
        );
      })}
    </Card>
  );
}

// Section 3.12: Shared responsive Table primitive (48px desktop rows, stacked mobile rows).
export interface TableColumn<T> {
  key: string;
  header: ReactNode;
  cell: (row: T, index: number) => ReactNode;
  numeric?: boolean;
  primary?: boolean;
  align?: "left" | "right";
  className?: string;
}

export function Table<T>({
  columns,
  rows,
  rowKey,
  onRowClick,
  empty,
  caption,
  className,
}: {
  columns: TableColumn<T>[];
  rows: T[];
  rowKey: (row: T, index: number) => string;
  onRowClick?: (row: T) => void;
  empty?: ReactNode;
  caption?: string;
  className?: string;
}) {
  if (rows.length === 0) {
    return empty ? <>{empty}</> : null;
  }

  const primaryCol = columns.find((col) => col.primary) ?? columns[0];
  const secondaryCols = columns.filter((col) => col !== primaryCol);

  return (
    <div className={cx("w-full", className)}>
      {/* Desktop table */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full border-collapse text-left">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead>
            <tr className="bg-canvas">
              {columns.map((col) => {
                const right = col.align === "right" || col.numeric;
                return (
                  <th
                    key={col.key}
                    scope="col"
                    className={cx(
                      "type-micro px-3 py-2.5 text-text-3 first:pl-0 last:pr-0",
                      right && "text-right",
                      col.className,
                    )}
                  >
                    {col.header}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr
                key={rowKey(row, index)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={cx(
                  "h-12 border-t border-line transition-colors dur-fast hover:bg-control/50",
                  onRowClick && "cursor-pointer",
                )}
              >
                {columns.map((col) => {
                  const right = col.align === "right" || col.numeric;
                  return (
                    <td
                      key={col.key}
                      className={cx(
                        "px-3 py-2 align-middle first:pl-0 last:pr-0",
                        col.numeric ? "type-readout-s text-text" : "type-body text-text",
                        right && "text-right",
                        col.className,
                      )}
                    >
                      {col.cell(row, index)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile stacked rows */}
      <div className="flex flex-col md:hidden">
        {rows.map((row, index) => {
          const Tag = onRowClick ? "button" : "div";
          return (
            <Tag
              key={rowKey(row, index)}
              type={onRowClick ? "button" : undefined}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              className={cx(
                "flex w-full flex-col gap-1.5 border-t border-line py-3 text-left transition-colors dur-fast",
                onRowClick && "active:bg-control/50",
              )}
            >
              {primaryCol && <div className="type-body font-medium text-text">{primaryCol.cell(row, index)}</div>}
              {secondaryCols.length > 0 && (
                <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                  {secondaryCols.map((col) => (
                    <span key={col.key} className="inline-flex items-baseline gap-1.5">
                      <span className="type-micro text-text-3">{col.header}</span>
                      <span className={col.numeric ? "type-readout-s text-text" : "type-body-s text-text-2"}>
                        {col.cell(row, index)}
                      </span>
                    </span>
                  ))}
                </div>
              )}
            </Tag>
          );
        })}
      </div>
    </div>
  );
}

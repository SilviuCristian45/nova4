"use client";

// Instrument Macro Instrument (Section 4.6):
// Single L2 well containing:
// - Left: 270° SVG arc gauge (140px, 8px stroke, track control, fill accent-text,
//   target tick in text, over-target segment gold) with centred KCAL readout.
// - Right: P (coral) / C (ice) / F (lilac) (+ optional Fibre) rows with ProgressBar md
//   and target tick + mono readout-s values.
// Stacks vertically on mobile (gauge above rows).

import { useLanguage } from "./language-provider";
import { Card, ProgressBar, cx } from "./ui";

export interface MacroInstrumentProps {
  kcal: number;
  targetKcal: number;
  protein: number;
  targetProtein: number;
  carbs: number;
  targetCarbs: number;
  fat: number;
  targetFat: number;
  fiber?: number;
  targetFiber?: number;
  loading?: boolean;
  footer?: React.ReactNode;
  className?: string;
}

function formatThinInt(value: number): string {
  return Math.round(value)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, "\u202F");
}

function formatMacroNum(value: number, locale: string): string {
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toLocaleString(locale, { maximumFractionDigits: 1 });
}

export function MacroInstrument({
  kcal,
  targetKcal,
  protein,
  targetProtein,
  carbs,
  targetCarbs,
  fat,
  targetFat,
  fiber,
  targetFiber,
  loading = false,
  footer,
  className,
}: MacroInstrumentProps) {
  const { t, locale } = useLanguage();

  // 270° arc gauge geometry: 140px diameter, 8px stroke
  const size = 140;
  const cxPos = size / 2;
  const cyPos = size / 2;
  const stroke = 8;
  const r = (size - stroke) / 2 - 4; // room for outer target tick
  const circumference = 2 * Math.PI * r;
  const arcLen = circumference * 0.75; // 270 degrees

  const hasTarget = targetKcal > 0;
  const overTarget = hasTarget && kcal > targetKcal;
  const ratio = hasTarget ? Math.min(1, kcal / targetKcal) : kcal > 0 ? 1 : 0;
  const fillLen = loading ? 0 : arcLen * ratio;

  // Over-target gold cap (last ~14% of the 270° arc when kcal > target)
  const overCapLen = overTarget && !loading ? Math.min(arcLen * 0.14, fillLen) : 0;
  const primaryLen = Math.max(0, fillLen - overCapLen);

  // Target tick at 270° end (45° clockwise from +X in standard SVG coordinates, since start is 135°)
  // Angle in radians: 135° + 270° = 405° = 45°
  const tickRad = (45 * Math.PI) / 180;
  const tickInner = r - stroke / 2 - 2;
  const tickOuter = r + stroke / 2 + 2;
  const tickX1 = cxPos + tickInner * Math.cos(tickRad);
  const tickY1 = cyPos + tickInner * Math.sin(tickRad);
  const tickX2 = cxPos + tickOuter * Math.cos(tickRad);
  const tickY2 = cyPos + tickOuter * Math.sin(tickRad);

  const deltaKcal = hasTarget ? Math.abs(Math.round(targetKcal - kcal)) : 0;

  const macroRows: {
    key: string;
    label: string;
    value: number;
    target: number;
    tone: "coral" | "ice" | "lilac" | "accent";
  }[] = [
    { key: "protein", label: t("PROTEINE", "PROTEIN"), value: protein, target: targetProtein, tone: "coral" },
    { key: "carbs", label: t("CARBOHIDRAȚI", "CARBS"), value: carbs, target: targetCarbs, tone: "ice" },
    { key: "fat", label: t("GRĂSIMI", "FAT"), value: fat, target: targetFat, tone: "lilac" },
  ];

  if (typeof fiber === "number") {
    macroRows.push({
      key: "fiber",
      label: t("FIBRE", "FIBRE"),
      value: fiber,
      target: targetFiber ?? 30,
      tone: "accent",
    });
  }

  return (
    <Card variant="well" pad="lg" footer={footer} className={className}>
      <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-center sm:gap-8">
        {/* Left: 270° arc gauge */}
        <div className="flex shrink-0 flex-col items-center gap-1.5">
          <div className="relative flex size-[140px] items-center justify-center">
            <svg
              viewBox={`0 0 ${size} ${size}`}
              className="size-full"
              role="img"
              aria-label={
                hasTarget
                  ? `${Math.round(kcal)} / ${Math.round(targetKcal)} kcal`
                  : `${Math.round(kcal)} kcal`
              }
            >
              {/* 270° Track rotated so the 90° opening sits at the bottom */}
              <g transform={`rotate(135 ${cxPos} ${cyPos})`}>
                <circle
                  cx={cxPos}
                  cy={cyPos}
                  r={r}
                  fill="none"
                  stroke="var(--control)"
                  strokeWidth={stroke}
                  strokeDasharray={`${arcLen} ${circumference}`}
                  strokeLinecap="butt"
                />
                {primaryLen > 0 && (
                  <circle
                    cx={cxPos}
                    cy={cyPos}
                    r={r}
                    fill="none"
                    stroke="var(--accent-text)"
                    strokeWidth={stroke}
                    strokeDasharray={`${primaryLen} ${circumference}`}
                    strokeLinecap="butt"
                  />
                )}
                {overCapLen > 0 && (
                  <circle
                    cx={cxPos}
                    cy={cyPos}
                    r={r}
                    fill="none"
                    stroke="var(--gold)"
                    strokeWidth={stroke}
                    strokeDasharray={`${overCapLen} ${circumference}`}
                    strokeDashoffset={-primaryLen}
                    strokeLinecap="butt"
                  />
                )}
              </g>

              {/* Target tick in --text at 100% */}
              {hasTarget && (
                <line
                  x1={tickX1}
                  y1={tickY1}
                  x2={tickX2}
                  y2={tickY2}
                  stroke="var(--text)"
                  strokeWidth={1.5}
                  strokeLinecap="butt"
                />
              )}
            </svg>

            <div className="absolute inset-0 flex flex-col items-center justify-center pt-1 text-center">
              <span className="type-readout font-semibold text-text">
                {formatThinInt(kcal)}
              </span>
              <span className="type-micro-s text-text-3">
                {hasTarget ? `/ ${formatThinInt(targetKcal)} KCAL` : "KCAL"}
              </span>
            </div>
          </div>

          {hasTarget && (
            <span
              className={cx(
                "type-micro",
                overTarget ? "text-gold" : "text-text-2",
              )}
            >
              {overTarget
                ? `+${formatThinInt(deltaKcal)} KCAL ${t("PESTE", "OVER")}`
                : `${formatThinInt(deltaKcal)} KCAL ${t("RĂMASE", "LEFT")}`}
            </span>
          )}
        </div>

        {/* Right: P / C / F (+ optional Fibre) rows */}
        <div className="flex w-full min-w-0 flex-1 flex-col gap-3.5">
          {macroRows.map((row) => {
            const safeMax = row.target > 0 ? row.target : Math.max(1, row.value);
            return (
              <div key={row.key} className="flex flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="type-micro text-text-3">{row.label}</span>
                  <span className="type-readout-s text-text">
                    {formatMacroNum(row.value, locale)}
                    <span className="text-text-3">
                      {row.target > 0 ? ` / ${formatMacroNum(row.target, locale)} G` : " G"}
                    </span>
                  </span>
                </div>
                <ProgressBar
                  value={loading ? 0 : row.value}
                  max={safeMax}
                  target={row.target > 0 ? row.target : undefined}
                  tone={row.tone}
                  size="md"
                  label={row.label}
                />
              </div>
            );
          })}
        </div>
      </div>
    </Card>
  );
}

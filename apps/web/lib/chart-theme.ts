// Shared Instrument chart theme for Recharts (Section 3.12).
// Pure CSS-variable references — zero hard-coded hex or rgba values.

import type { CSSProperties } from "react";

export const chartTheme = {
  grid: {
    horizontal: true,
    vertical: false,
    stroke: "var(--line)",
    strokeWidth: 1,
  },
  axis: {
    tick: {
      fill: "var(--text-3)",
      fontFamily: "var(--font-mono)",
      fontSize: 10,
      fontWeight: 500,
    },
    axisLine: {
      stroke: "var(--line)",
      strokeWidth: 1,
    },
    tickLine: false as const,
  },
  series: {
    strokeWidth: 1.75,
    areaFillOpacity: 0.08,
    activeDot: {
      r: 6,
      stroke: "var(--plate)",
      strokeWidth: 2,
    },
    prDiamondSize: 8,
  },
  colors: {
    accent: "var(--accent)",
    accentText: "var(--accent-text)",
    coral: "var(--coral)",
    ice: "var(--ice)",
    lilac: "var(--lilac)",
    gold: "var(--gold)",
    red: "var(--red)",
    text: "var(--text)",
    text2: "var(--text-2)",
    text3: "var(--text-3)",
    control: "var(--control)",
    plate: "var(--plate)",
    well: "var(--well)",
    line: "var(--line)",
    lineStrong: "var(--line-strong)",
  },
  tooltip: {
    contentStyle: {
      backgroundColor: "var(--float)",
      border: "1px solid var(--line-strong)",
      borderRadius: "var(--radius-md)",
      boxShadow: "var(--shadow-float)",
      color: "var(--text)",
      padding: "8px 12px",
    } satisfies CSSProperties,
    labelStyle: {
      fontFamily: "var(--font-mono)",
      fontSize: "11px",
      fontWeight: 500,
      letterSpacing: "0.08em",
      textTransform: "uppercase",
      color: "var(--text-3)",
      marginBottom: "4px",
    } satisfies CSSProperties,
    itemStyle: {
      fontFamily: "var(--font-mono)",
      fontSize: "13px",
      fontWeight: 500,
      fontVariantNumeric: "tabular-nums",
      padding: "1px 0",
    } satisfies CSSProperties,
    cursor: {
      stroke: "var(--line-strong)",
      strokeWidth: 1,
    },
  },
} as const;

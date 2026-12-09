// Instrument Canvas 2D PNG renderer for RepLog PR Cards and Wrapped Cards (Section 4.4).
// Reads every colour, font, and geometry constant from share-card-tokens.ts (zero hex/rgba literals, zero gradients).
// Preloads Geist + JetBrains Mono via document.fonts.load before drawing.

import type { PrShareCardInput, ShareAspect, WrappedSummary } from "@replog/shared";
import {
  SHARE_CARD_DOMAIN,
  SHARE_CARD_FONTS,
  SHARE_CARD_GEOMETRY,
  SHARE_CARD_PALETTES,
  type ShareCardTheme,
} from "./share-card-tokens";

async function ensureFontsLoaded() {
  if (typeof document === "undefined" || !("fonts" in document)) return;
  try {
    await Promise.all(
      SHARE_CARD_FONTS.preloadSpecs.map((spec) => document.fonts.load(spec).catch(() => [])),
    );
    await document.fonts.ready;
  } catch {
    // Proceed with best available face if browser restricts FontFaceSet.
  }
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  return lines;
}

function drawTrackedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  letterSpacingPx: number,
) {
  if (letterSpacingPx === 0) {
    ctx.fillText(text, x, y);
    return;
  }
  let cursor = x;
  for (const ch of text) {
    ctx.fillText(ch, cursor, y);
    cursor += ctx.measureText(ch).width + letterSpacingPx;
  }
}

function toPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("PNG generation failed"))),
      "image/png",
    );
  });
}

function splitNumberAndUnit(formatted: string): { num: string; unit: string } {
  const match = formatted.trim().match(/^([\d.,\s\u00A0\u202F]+)\s*(.*)$/);
  if (!match) return { num: formatted.trim(), unit: "" };
  return { num: match[1].trim(), unit: (match[2] ?? "").trim().toUpperCase() };
}

function drawFooter(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  margin: number,
  fontSize: number,
  leftLabel: string,
  palette: (typeof SHARE_CARD_PALETTES)[ShareCardTheme],
) {
  const ruleY = height - margin - 52;
  ctx.strokeStyle = palette.rule;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(margin, ruleY);
  ctx.lineTo(width - margin, ruleY);
  ctx.stroke();

  ctx.font = `500 ${fontSize}px ${SHARE_CARD_FONTS.mono}`;
  ctx.fillStyle = palette.text3;
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  ctx.fillText(leftLabel, margin, height - margin);
  ctx.textAlign = "right";
  ctx.fillText(SHARE_CARD_DOMAIN, width - margin, height - margin);
  ctx.textAlign = "left";
}

export async function renderPrCardCanvas(
  input: PrShareCardInput,
  options: {
    aspect: ShareAspect;
    theme?: ShareCardTheme;
    exerciseLabel: string;
    dateLabel: string;
    weightFormatted: string;
    oneRmFormatted: string;
    deltaLabel?: string;
    sparkline?: number[];
    hideDate?: boolean;
    labels: {
      badge: string;
      bestSet: string;
      est1rm: string;
      reps: string;
      footer: string;
    };
  },
): Promise<Blob> {
  await ensureFontsLoaded();

  const theme: ShareCardTheme = options.theme ?? "obsidian";
  const palette = SHARE_CARD_PALETTES[theme];
  const geo = SHARE_CARD_GEOMETRY[options.aspect];
  const { width: W, height: H, margin } = geo;
  const contentW = W - margin * 2;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available");

  // Single flat surface fill (zero gradients)
  ctx.fillStyle = palette.canvas;
  ctx.fillRect(0, 0, W, H);

  // Top header row (above Story safe zone)
  const headerY = margin + geo.headerSize;
  ctx.font = `600 ${geo.headerSize}px ${SHARE_CARD_FONTS.mono}`;
  ctx.fillStyle = palette.text;
  ctx.textBaseline = "alphabetic";
  drawTrackedText(ctx, "REPLOG", margin, headerY, Math.round(geo.headerSize * 0.18));

  if (!options.hideDate) {
    ctx.font = `500 ${geo.headerSize}px ${SHARE_CARD_FONTS.mono}`;
    ctx.fillStyle = palette.text3;
    ctx.textAlign = "right";
    ctx.fillText(options.dateLabel.toUpperCase(), W - margin, headerY);
    ctx.textAlign = "left";
  }

  // Main content starts below Story safeTop
  let y = geo.safeTop;

  // Badge: 56px tall #C8F031 block with PERSONAL RECORD / RECORD PERSONAL in mono 600 #0B0C05
  const badgeText = options.labels.badge.toUpperCase();
  ctx.font = `600 ${geo.badgeFontSize}px ${SHARE_CARD_FONTS.mono}`;
  const badgeTrack = Math.round(geo.badgeFontSize * 0.1);
  const badgeTextW =
    ctx.measureText(badgeText).width + Math.max(0, badgeText.length - 1) * badgeTrack;
  const badgeW = Math.min(contentW, badgeTextW + 44);
  ctx.fillStyle = palette.accent;
  ctx.fillRect(margin, y, badgeW, geo.badgeHeight);
  ctx.fillStyle = palette.accentInk;
  ctx.textBaseline = "middle";
  drawTrackedText(ctx, badgeText, margin + 22, y + geo.badgeHeight / 2 + 1, badgeTrack);

  // Exercise name: Geist 600, max 2 lines
  y += geo.badgeHeight + 56;
  ctx.textBaseline = "alphabetic";
  ctx.font = `600 ${geo.exerciseSize}px ${SHARE_CARD_FONTS.sans}`;
  ctx.fillStyle = palette.text;
  const titleLines = wrapLines(ctx, options.exerciseLabel, contentW, 2);
  for (const line of titleLines) {
    ctx.fillText(line, margin, y);
    y += Math.round(geo.exerciseSize * 1.15);
  }

  // Hero weight readout (JetBrains Mono 600 320px Story / 260px Post, auto-fit to contentW)
  const { num: weightNum, unit: weightUnit } = splitNumberAndUnit(options.weightFormatted);
  let heroFontSize = geo.heroSize;
  ctx.font = `600 ${geo.unitSize}px ${SHARE_CARD_FONTS.mono}`;
  const unitW = weightUnit ? ctx.measureText(weightUnit).width + 24 : 0;
  while (heroFontSize > 120) {
    ctx.font = `600 ${heroFontSize}px ${SHARE_CARD_FONTS.mono}`;
    if (ctx.measureText(weightNum).width + unitW <= contentW) break;
    heroFontSize -= 16;
  }

  y += Math.round(heroFontSize * 0.92);
  ctx.font = `600 ${heroFontSize}px ${SHARE_CARD_FONTS.mono}`;
  ctx.fillStyle = palette.text;
  ctx.fillText(weightNum, margin, y);
  const numMeasuredW = ctx.measureText(weightNum).width;

  if (weightUnit) {
    ctx.font = `500 ${geo.unitSize}px ${SHARE_CARD_FONTS.mono}`;
    ctx.fillStyle = palette.text3;
    ctx.fillText(weightUnit, margin + numMeasuredW + 20, y);
  }

  // Sub line: x N REPS · E1RM ... (extra clearance for Romanian decimal comma descender)
  y += 96;
  ctx.font = `500 ${geo.subSize}px ${SHARE_CARD_FONTS.mono}`;
  ctx.fillStyle = palette.text2;
  const subParts = [
    `× ${input.reps} ${options.labels.reps.toUpperCase()}`,
    `${options.labels.est1rm.toUpperCase()} ${options.oneRmFormatted.toUpperCase()}`,
  ];
  if (input.rir !== null) subParts.push(`RIR ${input.rir}`);
  ctx.fillText(subParts.join(" · "), margin, y);

  // Optional Delta line
  if (options.deltaLabel) {
    y += 58;
    ctx.font = `600 ${geo.subSize}px ${SHARE_CARD_FONTS.mono}`;
    ctx.fillStyle = palette.accentText;
    ctx.fillText(options.deltaLabel.toUpperCase(), margin, y);
  }

  // Optional Sparkline (12 best sets, 3px text2 stroke, 18px accent diamond on final point)
  const spark = options.sparkline && options.sparkline.length >= 2 ? options.sparkline.slice(-12) : null;
  if (spark && y + 72 + geo.sparklineHeight < H - geo.safeBottom) {
    const sparkTop = y + 72;
    const sparkH = geo.sparklineHeight;
    const minVal = Math.min(...spark);
    const maxVal = Math.max(...spark);
    const span = Math.max(1, maxVal - minVal);

    // Baseline rule
    ctx.strokeStyle = palette.rule;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(margin, sparkTop + sparkH);
    ctx.lineTo(W - margin, sparkTop + sparkH);
    ctx.stroke();

    ctx.strokeStyle = palette.text2;
    ctx.lineWidth = geo.sparklineStroke;
    ctx.beginPath();
    let lastX = margin;
    let lastY = sparkTop + sparkH / 2;
    spark.forEach((val, idx) => {
      const px = margin + (idx / (spark.length - 1)) * contentW;
      const py = sparkTop + sparkH - ((val - minVal) / span) * (sparkH - 24) - 12;
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
      lastX = px;
      lastY = py;
    });
    ctx.stroke();

    // 18px accent diamond on final PR point
    const r = geo.prDiamondSize / 2;
    ctx.fillStyle = palette.accent;
    ctx.strokeStyle = palette.accentText;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(lastX, lastY - r);
    ctx.lineTo(lastX + r, lastY);
    ctx.lineTo(lastX, lastY + r);
    ctx.lineTo(lastX - r, lastY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  drawFooter(ctx, W, H, margin, geo.footerSize, options.labels.footer, palette);

  return toPngBlob(canvas);
}

// Compact front-figure muscle silhouette for Wrapped card (Section 4.4)
function drawWrappedSilhouette(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  topY: number,
  heightPx: number,
  highlightedMuscles: Set<string>,
  palette: (typeof SHARE_CARD_PALETTES)[ShareCardTheme],
) {
  const scale = heightPx / 320;
  ctx.save();
  ctx.translate(centerX - 90 * scale, topY);
  ctx.scale(scale, scale);

  const fillFor = (id: string) => (highlightedMuscles.has(id) ? palette.ice : palette.control);

  // Head + neck
  ctx.fillStyle = palette.control;
  ctx.beginPath();
  ctx.arc(90, 24, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(82, 38, 16, 12);

  // Chest
  ctx.fillStyle = fillFor("chest");
  ctx.fillRect(63, 58, 25, 32);
  ctx.fillRect(92, 58, 25, 32);
  // Shoulders
  ctx.fillStyle = fillFor("shoulders");
  ctx.beginPath();
  ctx.ellipse(50, 68, 12, 14, 0, 0, Math.PI * 2);
  ctx.ellipse(130, 68, 12, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  // Arms
  ctx.fillStyle = fillFor("biceps");
  ctx.fillRect(40, 84, 15, 38);
  ctx.fillRect(125, 84, 15, 38);
  // Abs
  ctx.fillStyle = fillFor("abs");
  ctx.fillRect(74, 96, 32, 56);
  // Quads
  ctx.fillStyle = fillFor("quads");
  ctx.fillRect(63, 162, 22, 76);
  ctx.fillRect(95, 162, 22, 76);
  // Calves
  ctx.fillStyle = fillFor("calves");
  ctx.fillRect(66, 248, 16, 64);
  ctx.fillRect(98, 248, 16, 64);

  ctx.restore();
}

export async function renderWrappedCardCanvas(
  summary: WrappedSummary,
  options: {
    aspect: ShareAspect;
    theme?: ShareCardTheme;
    language: "ro" | "en";
    volumeFormatted: string;
    formatExercise: (id: string) => string;
    formatLift: (weightKg: number, reps: number) => string;
    labels: {
      eyebrow: string;
      workouts: string;
      sets: string;
      volume: string;
      streak: string;
      weeks: string;
      topExercises: string;
      topMuscles: string;
      bestLift: string;
    };
  },
): Promise<Blob> {
  await ensureFontsLoaded();

  const theme: ShareCardTheme = options.theme ?? "obsidian";
  const palette = SHARE_CARD_PALETTES[theme];
  const geo = SHARE_CARD_GEOMETRY[options.aspect];
  const { width: W, height: H, margin } = geo;
  const contentW = W - margin * 2;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available");

  // Flat surface fill
  ctx.fillStyle = palette.canvas;
  ctx.fillRect(0, 0, W, H);

  // Header
  const headerY = margin + geo.headerSize;
  ctx.font = `600 ${geo.headerSize}px ${SHARE_CARD_FONTS.mono}`;
  ctx.fillStyle = palette.text;
  drawTrackedText(ctx, "REPLOG", margin, headerY, Math.round(geo.headerSize * 0.18));

  const periodLabel = (
    options.language === "ro" ? summary.periodLabelRo : summary.periodLabelEn
  ).toUpperCase();
  ctx.font = `500 ${geo.headerSize}px ${SHARE_CARD_FONTS.mono}`;
  ctx.fillStyle = palette.text3;
  ctx.textAlign = "right";
  ctx.fillText(periodLabel, W - margin, headerY);
  ctx.textAlign = "left";

  let y = geo.safeTop;

  // Eyebrow
  ctx.font = `500 24px ${SHARE_CARD_FONTS.mono}`;
  ctx.fillStyle = palette.text3;
  drawTrackedText(ctx, options.labels.eyebrow.toUpperCase(), margin, y, 2);

  // Hero total volume
  const { num: volNum, unit: volUnit } = splitNumberAndUnit(options.volumeFormatted);
  let volFont = options.aspect === "story" ? 164 : 132;
  ctx.font = `500 44px ${SHARE_CARD_FONTS.mono}`;
  const volUnitW = volUnit ? ctx.measureText(volUnit).width + 20 : 0;
  while (volFont > 80) {
    ctx.font = `600 ${volFont}px ${SHARE_CARD_FONTS.mono}`;
    if (ctx.measureText(volNum).width + volUnitW <= contentW) break;
    volFont -= 12;
  }
  y += Math.round(volFont * 0.98);
  ctx.font = `600 ${volFont}px ${SHARE_CARD_FONTS.mono}`;
  ctx.fillStyle = palette.text;
  ctx.fillText(volNum, margin, y);
  const volNumMeasuredW = ctx.measureText(volNum).width;
  if (volUnit) {
    ctx.font = `500 44px ${SHARE_CARD_FONTS.mono}`;
    ctx.fillStyle = palette.text3;
    ctx.fillText(volUnit, margin + volNumMeasuredW + 20, y);
  }

  // 2x2 readout block divided by 1px hairline rules
  y += 56;
  const cellW = contentW / 2;
  const cellH = 148;
  ctx.strokeStyle = palette.rule;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(margin, y);
  ctx.lineTo(W - margin, y);
  ctx.moveTo(margin, y + cellH);
  ctx.lineTo(W - margin, y + cellH);
  ctx.moveTo(margin, y + cellH * 2);
  ctx.lineTo(W - margin, y + cellH * 2);
  ctx.moveTo(margin + cellW, y);
  ctx.lineTo(margin + cellW, y + cellH * 2);
  ctx.stroke();

  const stats = [
    { label: options.labels.workouts, value: String(summary.totalWorkouts), accent: false },
    { label: options.labels.sets, value: String(summary.totalWorkingSets), accent: false },
    {
      label: options.labels.streak,
      value: `${summary.bestWeeklyStreak} ${options.labels.weeks.toUpperCase()}`,
      accent: true,
    },
    {
      label: options.labels.bestLift,
      value: summary.bestLift
        ? options.formatLift(summary.bestLift.weightKg, summary.bestLift.reps)
        : "—",
      accent: false,
    },
  ];

  stats.forEach((item, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const tx = margin + col * cellW + (col === 1 ? 32 : 0);
    const ty = y + row * cellH;

    ctx.font = `500 22px ${SHARE_CARD_FONTS.mono}`;
    ctx.fillStyle = palette.text3;
    ctx.fillText(item.label.toUpperCase(), tx, ty + 46);

    ctx.font = `600 46px ${SHARE_CARD_FONTS.mono}`;
    ctx.fillStyle = item.accent ? palette.accentText : palette.text;
    ctx.fillText(item.value, tx, ty + 108);
  });

  y += cellH * 2 + 56;

  // Lower split: Top exercises left + 280px front heatmap silhouette right (when space permits)
  const showSilhouette = options.aspect === "story" && summary.topMuscles.length > 0;
  const listW = showSilhouette ? contentW - 220 : contentW;

  if (summary.topExercises.length > 0) {
    ctx.font = `500 22px ${SHARE_CARD_FONTS.mono}`;
    ctx.fillStyle = palette.text3;
    ctx.fillText(options.labels.topExercises.toUpperCase(), margin, y);
    y += 46;

    summary.topExercises.slice(0, 3).forEach((ex, i) => {
      const exName = options.formatExercise(ex.exercise);
      const clipped = exName.length > 26 ? `${exName.slice(0, 25)}…` : exName;
      ctx.font = `500 26px ${SHARE_CARD_FONTS.mono}`;
      ctx.fillStyle = palette.text3;
      ctx.fillText(`0${i + 1}`, margin, y);

      ctx.font = `600 30px ${SHARE_CARD_FONTS.sans}`;
      ctx.fillStyle = palette.text;
      ctx.fillText(clipped, margin + 56, y);

      ctx.font = `500 24px ${SHARE_CARD_FONTS.mono}`;
      ctx.fillStyle = palette.text2;
      ctx.textAlign = "right";
      ctx.fillText(`${ex.sets}`, margin + listW, y);
      ctx.textAlign = "left";
      y += 58;
    });
  }

  if (showSilhouette) {
    const highlighted = new Set<string>(summary.topMuscles.map((m) => m.muscle));
    drawWrappedSilhouette(ctx, W - margin - 90, y - 220, 260, highlighted, palette);
  }

  drawFooter(
    ctx,
    W,
    H,
    margin,
    geo.footerSize,
    options.language === "ro" ? summary.comparisonRo : summary.comparisonEn,
    palette,
  );

  return toPngBlob(canvas);
}

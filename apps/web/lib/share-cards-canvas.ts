// Client-side Canvas 2D PNG renderer for RepLog PR Cards and Period Wrapped Cards.
// Pure obsidian (#09090b) & acid-lime (#c8f031) palette, zero external deps, 100% offline/private.

import type { PrShareCardInput, ShareAspect, WrappedSummary } from "@replog/shared";

const FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
const MONO = "ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace";

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawObsidianBackground(ctx: CanvasRenderingContext2D, W: number, H: number) {
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#09090b");
  bg.addColorStop(0.55, "#0d0f08");
  bg.addColorStop(1, "#1a2405");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const glow = ctx.createRadialGradient(W * 0.85, H * 0.14, 0, W * 0.85, H * 0.14, W * 0.65);
  glow.addColorStop(0, "rgba(200, 240, 49, 0.28)");
  glow.addColorStop(1, "rgba(200, 240, 49, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.split(/\s+/);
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

function toPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("PNG generation failed"))), "image/png");
  });
}

export async function renderPrCardCanvas(
  input: PrShareCardInput,
  options: {
    aspect: ShareAspect;
    exerciseLabel: string;
    dateLabel: string;
    weightFormatted: string;
    oneRmFormatted: string;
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
  const W = 1080;
  const H = options.aspect === "story" ? 1920 : 1350;
  const pad = 76;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available");

  drawObsidianBackground(ctx, W, H);

  const topOffset = options.aspect === "story" ? 210 : 96;

  // Brand + PR badge
  roundRect(ctx, pad, topOffset, 290, 52, 26);
  ctx.fillStyle = "rgba(200, 240, 49, 0.16)";
  ctx.fill();
  ctx.strokeStyle = "rgba(200, 240, 49, 0.55)";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.font = `700 22px ${MONO}`;
  ctx.fillStyle = "#c8f031";
  ctx.textBaseline = "middle";
  ctx.fillText(`★  ${options.labels.badge.toUpperCase()}`, pad + 26, topOffset + 27);

  // Exercise Name
  ctx.textBaseline = "alphabetic";
  ctx.font = `800 66px ${FONT}`;
  ctx.fillStyle = "#fafafa";
  const titleLines = wrapLines(ctx, options.exerciseLabel, W - pad * 2, 2);
  let y = topOffset + 145;
  for (const line of titleLines) {
    ctx.fillText(line, pad, y);
    y += 78;
  }

  // Hero card
  const heroY = y + 36;
  const heroH = options.aspect === "story" ? 440 : 380;
  roundRect(ctx, pad, heroY, W - pad * 2, heroH, 32);
  ctx.fillStyle = "#141417";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.1)";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Accent bar on left of hero card
  roundRect(ctx, pad, heroY + 28, 8, heroH - 56, 4);
  ctx.fillStyle = "#c8f031";
  ctx.fill();

  ctx.font = `600 24px ${MONO}`;
  ctx.fillStyle = "#a1a1aa";
  ctx.fillText(options.labels.bestSet.toUpperCase(), pad + 44, heroY + 78);

  const liftText = `${options.weightFormatted} × ${input.reps}`;
  ctx.font = `800 112px ${MONO}`;
  ctx.fillStyle = "#fafafa";
  ctx.fillText(liftText, pad + 44, heroY + 215);

  ctx.font = `500 28px ${FONT}`;
  ctx.fillStyle = "#a1a1aa";
  const subParts = [`${input.reps} ${options.labels.reps}`];
  if (input.rir !== null) subParts.push(`RIR ${input.rir}`);
  if (!options.hideDate) subParts.push(options.dateLabel);
  ctx.fillText(subParts.join("  ·  "), pad + 44, heroY + 290);

  // Estimated 1RM Highlight Tile
  const tileY = heroY + heroH + 32;
  const tileH = 220;
  roundRect(ctx, pad, tileY, W - pad * 2, tileH, 28);
  ctx.fillStyle = "rgba(200, 240, 49, 0.12)";
  ctx.fill();
  ctx.strokeStyle = "rgba(200, 240, 49, 0.4)";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.font = `600 24px ${MONO}`;
  ctx.fillStyle = "#c8f031";
  ctx.fillText(options.labels.est1rm.toUpperCase(), pad + 40, tileY + 66);

  ctx.font = `800 94px ${MONO}`;
  ctx.fillStyle = "#c8f031";
  ctx.fillText(options.oneRmFormatted, pad + 40, tileY + 174);

  // Footer
  ctx.font = `700 26px ${MONO}`;
  ctx.fillStyle = "#c8f031";
  ctx.fillText("REPLOG", pad, H - 76);
  ctx.font = `500 24px ${FONT}`;
  ctx.fillStyle = "#71717a";
  ctx.textAlign = "right";
  ctx.fillText(options.labels.footer, W - pad, H - 76);

  return toPngBlob(canvas);
}

export async function renderWrappedCardCanvas(
  summary: WrappedSummary,
  options: {
    aspect: ShareAspect;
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
  const W = 1080;
  const H = options.aspect === "story" ? 1920 : 1350;
  const pad = 72;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available");

  drawObsidianBackground(ctx, W, H);

  let y = options.aspect === "story" ? 150 : 88;

  // Eyebrow + Period Title
  ctx.font = `700 24px ${MONO}`;
  ctx.fillStyle = "#c8f031";
  ctx.fillText(options.labels.eyebrow.toUpperCase(), pad, y);
  y += 66;

  ctx.font = `800 64px ${FONT}`;
  ctx.fillStyle = "#fafafa";
  ctx.fillText(options.language === "ro" ? summary.periodLabelRo : summary.periodLabelEn, pad, y);
  y += 44;

  // Fun comparison pill
  const compText = options.language === "ro" ? summary.comparisonRo : summary.comparisonEn;
  ctx.font = `600 24px ${MONO}`;
  const compW = Math.min(W - pad * 2, ctx.measureText(compText).width + 48);
  roundRect(ctx, pad, y, compW, 48, 24);
  ctx.fillStyle = "rgba(200, 240, 49, 0.14)";
  ctx.fill();
  ctx.strokeStyle = "rgba(200, 240, 49, 0.45)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = "#c8f031";
  ctx.textBaseline = "middle";
  ctx.fillText(compText, pad + 24, y + 25);
  ctx.textBaseline = "alphabetic";
  y += 84;

  // 2x2 KPI Grid
  const gap = 22;
  const tileW = (W - pad * 2 - gap) / 2;
  const tileH = 156;
  const kpis = [
    { label: options.labels.workouts, value: String(summary.totalWorkouts), accent: true },
    { label: options.labels.sets, value: String(summary.totalWorkingSets), accent: false },
    { label: options.labels.volume, value: options.volumeFormatted, accent: true },
    { label: options.labels.streak, value: `${summary.bestWeeklyStreak} ${options.labels.weeks}`, accent: false },
  ];

  kpis.forEach((k, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const tx = pad + col * (tileW + gap);
    const ty = y + row * (tileH + gap);
    roundRect(ctx, tx, ty, tileW, tileH, 24);
    ctx.fillStyle = "#141417";
    ctx.fill();
    ctx.strokeStyle = k.accent ? "rgba(200, 240, 49, 0.35)" : "rgba(255,255,255,0.08)";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.font = `600 20px ${MONO}`;
    ctx.fillStyle = "#a1a1aa";
    ctx.fillText(k.label.toUpperCase(), tx + 28, ty + 48);

    ctx.font = `800 50px ${MONO}`;
    ctx.fillStyle = k.accent ? "#c8f031" : "#fafafa";
    ctx.fillText(k.value, tx + 28, ty + 118);
  });

  y += tileH * 2 + gap + 34;

  // Top 3 Exercises panel
  if (summary.topExercises.length > 0) {
    const panelH = 80 + summary.topExercises.length * 64;
    roundRect(ctx, pad, y, W - pad * 2, panelH, 24);
    ctx.fillStyle = "#141417";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.font = `700 20px ${MONO}`;
    ctx.fillStyle = "#a1a1aa";
    ctx.fillText(options.labels.topExercises.toUpperCase(), pad + 28, y + 46);

    summary.topExercises.forEach((ex, i) => {
      const rowY = y + 98 + i * 62;
      ctx.font = `700 26px ${MONO}`;
      ctx.fillStyle = i === 0 ? "#c8f031" : "#a1a1aa";
      ctx.fillText(`0${i + 1}`, pad + 28, rowY);

      ctx.font = `600 28px ${FONT}`;
      ctx.fillStyle = "#fafafa";
      const exLabel = options.formatExercise(ex.exercise);
      const clipped = exLabel.length > 34 ? `${exLabel.slice(0, 33)}…` : exLabel;
      ctx.fillText(clipped, pad + 82, rowY);

      ctx.font = `700 24px ${MONO}`;
      ctx.fillStyle = "#a1a1aa";
      ctx.textAlign = "right";
      ctx.fillText(`${ex.sets} sets`, W - pad - 28, rowY);
      ctx.textAlign = "left";
    });
    y += panelH + 26;
  }

  // Top Muscles + Best Lift row
  if (summary.topMuscles.length > 0 && y + 170 < H - 100) {
    const panelH = 152;
    roundRect(ctx, pad, y, W - pad * 2, panelH, 24);
    ctx.fillStyle = "#141417";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.font = `700 20px ${MONO}`;
    ctx.fillStyle = "#a1a1aa";
    ctx.fillText(options.labels.topMuscles.toUpperCase(), pad + 28, y + 46);

    let chipX = pad + 28;
    for (const m of summary.topMuscles) {
      const text = `${options.language === "ro" ? m.ro : m.en} · ${m.effectiveSets}`;
      ctx.font = `700 24px ${MONO}`;
      const chipW = ctx.measureText(text).width + 36;
      if (chipX + chipW > W - pad - 20) break;
      roundRect(ctx, chipX, y + 72, chipW, 50, 25);
      ctx.fillStyle = "rgba(200, 240, 49, 0.14)";
      ctx.fill();
      ctx.fillStyle = "#c8f031";
      ctx.textBaseline = "middle";
      ctx.fillText(text, chipX + 18, y + 98);
      ctx.textBaseline = "alphabetic";
      chipX += chipW + 14;
    }
    y += panelH + 26;
  }

  if (summary.bestLift && y + 140 < H - 100) {
    const panelH = 136;
    roundRect(ctx, pad, y, W - pad * 2, panelH, 24);
    ctx.fillStyle = "rgba(200, 240, 49, 0.10)";
    ctx.fill();
    ctx.strokeStyle = "rgba(200, 240, 49, 0.35)";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.font = `700 20px ${MONO}`;
    ctx.fillStyle = "#c8f031";
    ctx.fillText(options.labels.bestLift.toUpperCase(), pad + 28, y + 44);

    ctx.font = `700 30px ${FONT}`;
    ctx.fillStyle = "#fafafa";
    const liftTitle = options.formatExercise(summary.bestLift.exercise);
    ctx.fillText(liftTitle.length > 32 ? `${liftTitle.slice(0, 31)}…` : liftTitle, pad + 28, y + 96);

    ctx.font = `800 34px ${MONO}`;
    ctx.fillStyle = "#c8f031";
    ctx.textAlign = "right";
    ctx.fillText(options.formatLift(summary.bestLift.weightKg, summary.bestLift.reps), W - pad - 28, y + 96);
    ctx.textAlign = "left";
  }

  // Footer
  ctx.font = `700 26px ${MONO}`;
  ctx.fillStyle = "#c8f031";
  ctx.fillText("REPLOG WRAPPED", pad, H - 68);
  ctx.font = `500 22px ${FONT}`;
  ctx.fillStyle = "#71717a";
  ctx.textAlign = "right";
  ctx.fillText("100% private · client-generated", W - pad, H - 68);

  return toPngBlob(canvas);
}

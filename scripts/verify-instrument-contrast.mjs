#!/usr/bin/env node
/**
 * WCAG 2.1 contrast gate for RepLog 2030 "Instrument" design tokens (Section 2.1).
 * Exits non-zero if any text/surface pair falls below 4.5:1 or any UI/data pair falls below 3:1.
 */

const THEMES = {
  dark: {
    canvas: "#0A0A0B",
    plate: "#131315",
    well: "#08080A",
    control: "#1D1D20",
    float: "#18181B",
    lineUi: "#6A6A64",
    text: "#F2F2EE",
    text2: "#A8A8A0",
    text3: "#85857E",
    accent: "#C8F031",
    accentInk: "#0B0C05",
    accentText: "#C8F031",
    coral: "#FF7F5C",
    ice: "#7CC4FF",
    lilac: "#B4A3FF",
    gold: "#FFC233",
    red: "#FF5A5F",
    heatIce1: "#4B7AA6",
    heatCoral1: "#B0543B",
  },
  light: {
    canvas: "#F3F2EE",
    plate: "#FBFBF9",
    well: "#EAE9E3",
    control: "#E3E2DB",
    float: "#FFFFFF",
    lineUi: "#83827B",
    text: "#0B0B0A",
    text2: "#4A4A45",
    text3: "#63635C",
    accent: "#C8F031",
    accentInk: "#0B0C05",
    accentText: "#4F6B00",
    coral: "#C9471F",
    ice: "#1F6FB8",
    lilac: "#5B48C9",
    gold: "#946500",
    red: "#C42B34",
    heatIce1: "#537FA8",
    heatCoral1: "#B35A3D",
  },
};

function hexToRgb(hex) {
  const clean = hex.replace("#", "");
  return [
    parseInt(clean.slice(0, 2), 16) / 255,
    parseInt(clean.slice(2, 4), 16) / 255,
    parseInt(clean.slice(4, 6), 16) / 255,
  ];
}

function relativeLuminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(fg, bg) {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

let failures = 0;

for (const [themeName, t] of Object.entries(THEMES)) {
  const checks = [];
  for (const bgKey of ["canvas", "plate", "well"]) {
    for (const fgKey of ["text", "text2", "text3", "accentText"]) {
      checks.push({ fgKey, bgKey, min: 4.5 });
    }
  }
  checks.push({ fgKey: "accentInk", bgKey: "accent", min: 4.5 });
  for (const bgKey of ["plate", "well"]) {
    for (const fgKey of ["coral", "ice", "lilac", "gold", "red", "lineUi"]) {
      checks.push({ fgKey, bgKey, min: 3.0 });
    }
  }
  checks.push({ fgKey: "heatIce1", bgKey: "control", min: 3.0 });
  checks.push({ fgKey: "heatCoral1", bgKey: "control", min: 3.0 });

  console.log(`\n=== ${themeName.toUpperCase()} ===`);
  for (const c of checks) {
    const ratio = contrast(t[c.fgKey], t[c.bgKey]);
    const ok = ratio >= c.min;
    if (!ok) failures++;
    console.log(
      `${ok ? "PASS" : "FAIL"}  ${c.fgKey.padEnd(10)} (${t[c.fgKey]}) on ${c.bgKey.padEnd(6)} (${t[c.bgKey]})  ->  ${ratio.toFixed(2)}:1 (min ${c.min}:1)`,
    );
  }
}

if (failures > 0) {
  console.error(`\n[CONTRAST GATE FAILED] ${failures} pair(s) below WCAG AA threshold.`);
  process.exit(1);
}
console.log("\n[CONTRAST GATE PASSED] All Instrument pairs meet WCAG AA.");

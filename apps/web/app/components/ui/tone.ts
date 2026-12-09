// Instrument semantic and data tones from globals.css.
// Signal Lime (accent / legacy lime) carries primary actions and live/PR moments;
// data tones (coral, ice, lilac, gold, red) encode real metrics and statuses only.
// Class names are spelled out in full so Tailwind scans them statically.

export type DataTone = "coral" | "ice" | "lilac" | "gold";
export type Tone = "accent" | "lime" | "coral" | "ice" | "lilac" | "gold" | "red";
export type BadgeTone = "neutral" | "outline" | "pr" | Tone;

export const GROUP_TONE_CYCLE: readonly DataTone[] = ["coral", "ice", "lilac", "gold"];

export function getGroupTone(groupIndex: number): DataTone {
  const safe = Math.abs(Math.floor(groupIndex)) % GROUP_TONE_CYCLE.length;
  return GROUP_TONE_CYCLE[safe] ?? "coral";
}

// Section 2.1 & 4.3: Superset group bars cycle coral -> ice -> lilac -> gold (never lime).
const GROUP_LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H"];

export function supersetGroupTone(group: string | null | undefined): DataTone {
  const trimmed = typeof group === "string" ? group.trim().toUpperCase() : "";
  if (!trimmed) return "coral";
  const idx = GROUP_LETTERS.indexOf(trimmed);
  if (idx >= 0) return getGroupTone(idx);
  let hash = 0;
  for (let i = 0; i < trimmed.length; i++) hash = (hash * 31 + trimmed.charCodeAt(i)) >>> 0;
  return getGroupTone(hash);
}

export const toneText: Record<Tone, string> = {
  accent: "text-accent-text",
  lime: "text-accent-text",
  coral: "text-coral",
  ice: "text-ice",
  lilac: "text-lilac",
  gold: "text-gold",
  red: "text-red",
};

// Flat fill used for progress fills, dots, and left indicator bars (uses accent-text so light mode meets contrast).
export const toneBar: Record<Tone, string> = {
  accent: "bg-accent-text",
  lime: "bg-accent-text",
  coral: "bg-coral",
  ice: "bg-ice",
  lilac: "bg-lilac",
  gold: "bg-gold",
  red: "bg-red",
};

export const toneSolid: Record<Tone, string> = {
  accent: "bg-accent",
  lime: "bg-accent",
  coral: "bg-coral",
  ice: "bg-ice",
  lilac: "bg-lilac",
  gold: "bg-gold",
  red: "bg-red",
};

export const toneSoft: Record<Tone, string> = {
  accent: "bg-accent-dim text-accent-text",
  lime: "bg-accent-dim text-accent-text",
  coral: "bg-coral-dim text-coral",
  ice: "bg-ice-dim text-ice",
  lilac: "bg-lilac-dim text-lilac",
  gold: "bg-gold-dim text-gold",
  red: "bg-red-dim text-red",
};

export const toneBorder: Record<Tone, string> = {
  accent: "border-line-strong",
  lime: "border-line-strong",
  coral: "border-line-strong",
  ice: "border-line-strong",
  lilac: "border-line-strong",
  gold: "border-line-strong",
  red: "border-red-outline",
};

export const toneLeftBar: Record<Tone, string> = {
  accent: "border-l-accent-text",
  lime: "border-l-accent-text",
  coral: "border-l-coral",
  ice: "border-l-ice",
  lilac: "border-l-lilac",
  gold: "border-l-gold",
  red: "border-l-red",
};

export function cx(...classes: (string | false | null | undefined)[]) {
  return classes.filter(Boolean).join(" ");
}

// Share-card canvas colour & geometry tokens (Section 4.4).
// Exempt from the no-hex grep gate because Canvas 2D and off-screen RN views require concrete colour strings.

export type ShareCardTheme = "obsidian" | "paper";
export type ShareCardFormat = "story" | "post";

export interface ShareCardPalette {
  canvas: string;
  plate: string;
  well: string;
  control: string;
  rule: string;
  text: string;
  text2: string;
  text3: string;
  accent: string;
  accentText: string;
  accentInk: string;
  coral: string;
  ice: string;
  lilac: string;
  gold: string;
}

export const SHARE_CARD_PALETTES: Record<ShareCardTheme, ShareCardPalette> = {
  obsidian: {
    canvas: "#0A0A0B",
    plate: "#131315",
    well: "#08080A",
    control: "#1D1D20",
    rule: "rgba(255,255,255,0.14)",
    text: "#F2F2EE",
    text2: "#A8A8A0",
    text3: "#85857E",
    accent: "#C8F031",
    accentText: "#C8F031",
    accentInk: "#0B0C05",
    coral: "#FF7F5C",
    ice: "#7CC4FF",
    lilac: "#B4A3FF",
    gold: "#FFC233",
  },
  paper: {
    canvas: "#F3F2EE",
    plate: "#FBFBF9",
    well: "#EAE9E3",
    control: "#E3E2DB",
    rule: "rgba(11,11,10,0.18)",
    text: "#0B0B0A",
    text2: "#4A4A45",
    text3: "#63635C",
    accent: "#C8F031",
    accentText: "#4F6B00",
    accentInk: "#0B0C05",
    coral: "#C9471F",
    ice: "#1F6FB8",
    lilac: "#5B48C9",
    gold: "#946500",
  },
};

export interface ShareCardGeometry {
  width: number;
  height: number;
  margin: number;
  safeTop: number;
  safeBottom: number;
  heroSize: number;
  unitSize: number;
  exerciseSize: number;
  badgeHeight: number;
  badgeFontSize: number;
  subSize: number;
  headerSize: number;
  footerSize: number;
  sparklineHeight: number;
  sparklineStroke: number;
  prDiamondSize: number;
}

export const SHARE_CARD_GEOMETRY: Record<ShareCardFormat, ShareCardGeometry> = {
  story: {
    width: 1080,
    height: 1920,
    margin: 72,
    safeTop: 250,
    safeBottom: 280,
    heroSize: 320,
    unitSize: 72,
    exerciseSize: 72,
    badgeHeight: 56,
    badgeFontSize: 26,
    subSize: 36,
    headerSize: 28,
    footerSize: 24,
    sparklineHeight: 160,
    sparklineStroke: 3,
    prDiamondSize: 18,
  },
  post: {
    width: 1080,
    height: 1350,
    margin: 72,
    safeTop: 120,
    safeBottom: 120,
    heroSize: 260,
    unitSize: 72,
    exerciseSize: 64,
    badgeHeight: 56,
    badgeFontSize: 26,
    subSize: 34,
    headerSize: 28,
    footerSize: 24,
    sparklineHeight: 140,
    sparklineStroke: 3,
    prDiamondSize: 18,
  },
};

export const SHARE_CARD_FONTS = {
  sans: '"Geist", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  mono: '"JetBrains Mono", ui-monospace, "SF Mono", Menlo, monospace',
  preloadSpecs: [
    '600 72px "Geist"',
    '500 36px "JetBrains Mono"',
    '600 320px "JetBrains Mono"',
  ],
} as const;

export const SHARE_CARD_DOMAIN = "replog.app";

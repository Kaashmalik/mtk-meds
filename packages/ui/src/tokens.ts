/**
 * Semantic design tokens from the design system plan §2 (raw → semantic → component).
 * Ratios were recomputed on 4 December 2026; the unit test re-checks every pair
 * so a token change can never silently break WCAG 2.2 AA.
 */

export type ThemeName = "light" | "dark";

export interface ThemeTokens {
  canvas: string;
  surface: string;
  text: string;
  textMuted: string;
  ctaFill: string;
  ctaText: string;
  ctaHover: string;
  focus: string;
  border: string;
  statusSuccessFg: string;
  statusSuccessBg: string;
  statusPrecautionFg: string;
  statusPrecautionBg: string;
  statusBlockFg: string;
  statusBlockBg: string;
  statusNeutralFg: string;
  statusNeutralBg: string;
  /** UI v2 (5 December 2026): the navy sidebar from the dashboard reference. */
  sidebarBg: string;
  sidebarText: string;
  sidebarMuted: string;
  sidebarActiveBg: string;
  sidebarActiveText: string;
  /** Soft card edge: decorative only, so it is not held to the 3:1 non-text rule (inputs keep `border`). */
  cardBorder: string;
}

export const themes: Record<ThemeName, ThemeTokens> = {
  light: {
    canvas: "#EEF5F6",
    surface: "#FFFFFF",
    text: "#0F172A",
    textMuted: "#475569",
    ctaFill: "#0F766E",
    ctaText: "#FFFFFF",
    ctaHover: "#115E59",
    focus: "#0F766E",
    border: "#64748B",
    statusSuccessFg: "#065F46",
    statusSuccessBg: "#D1FAE5",
    statusPrecautionFg: "#92400E",
    statusPrecautionBg: "#FEF3C7",
    statusBlockFg: "#991B1B",
    statusBlockBg: "#FEE2E2",
    statusNeutralFg: "#334155",
    statusNeutralBg: "#E2E8F0",
    sidebarBg: "#0B2A3C",
    sidebarText: "#E6F1F5",
    sidebarMuted: "#A9C3CF",
    sidebarActiveBg: "#0F766E",
    sidebarActiveText: "#FFFFFF",
    cardBorder: "#DCE7EC",
  },
  dark: {
    canvas: "#0B1220",
    surface: "#111C2D",
    text: "#F1F5F9",
    textMuted: "#A7B6CA",
    ctaFill: "#5EEAD4",
    ctaText: "#042F2E",
    ctaHover: "#99F6E4",
    focus: "#5EEAD4",
    border: "#8193AB",
    statusSuccessFg: "#6EE7B7",
    statusSuccessBg: "#11352B",
    statusPrecautionFg: "#FCD34D",
    statusPrecautionBg: "#3D2E12",
    statusBlockFg: "#FCA5A5",
    statusBlockBg: "#3F1D24",
    statusNeutralFg: "#CBD5E1",
    statusNeutralBg: "#243247",
    sidebarBg: "#061923",
    sidebarText: "#E6F1F5",
    sidebarMuted: "#A9C3CF",
    sidebarActiveBg: "#0F766E",
    sidebarActiveText: "#FFFFFF",
    cardBorder: "#22344A",
  },
};

/** Status is always text + icon/shape, never colour alone (design §2). */
export const statusIcons = {
  success: "circle-check",
  precaution: "triangle",
  block: "octagon-stop",
  neutral: "outlined-dash",
} as const;

/**
 * Stat cards (dashboard reference): a gradient from `from` to `to` with `text` on top.
 * Text must reach 4.5:1 on BOTH ends of the gradient; the test checks every stop.
 */
export const statCards = {
  teal: { from: "#0B4F63", to: "#0E6B7C", text: "#FFFFFF", icon: "#7FE3D6" },
  green: { from: "#08613F", to: "#0B7A4F", text: "#FFFFFF", icon: "#9BF0C4" },
  violet: { from: "#4535B8", to: "#5B48D0", text: "#FFFFFF", icon: "#CFC6FF" },
  amber: { from: "#FFF4E2", to: "#FFE3BC", text: "#13233A", icon: "#E08A00" },
} as const;
export type StatTone = keyof typeof statCards;

export const spacing = [4, 8, 12, 16, 24, 32] as const;
export const touchTarget = { wcagMinimum: 24, primary: 44, comfortable: 48 } as const;
export const motionMs = { confirm: [80, 160], navigate: [100, 180] } as const;

function luminance(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = c.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
}

/** Pairs that must meet the minimum ratio (4.5 text, 3 non-text). */
export function requiredPairs(t: ThemeTokens): { name: string; fg: string; bg: string; min: number }[] {
  return [
    { name: "text/surface", fg: t.text, bg: t.surface, min: 4.5 },
    { name: "text/canvas", fg: t.text, bg: t.canvas, min: 4.5 },
    { name: "muted/surface", fg: t.textMuted, bg: t.surface, min: 4.5 },
    { name: "muted/canvas", fg: t.textMuted, bg: t.canvas, min: 4.5 },
    { name: "cta", fg: t.ctaText, bg: t.ctaFill, min: 4.5 },
    { name: "cta-hover", fg: t.ctaText, bg: t.ctaHover, min: 4.5 },
    { name: "focus/canvas", fg: t.focus, bg: t.canvas, min: 3 },
    { name: "focus/surface", fg: t.focus, bg: t.surface, min: 3 },
    { name: "border/surface", fg: t.border, bg: t.surface, min: 3 },
    { name: "success", fg: t.statusSuccessFg, bg: t.statusSuccessBg, min: 4.5 },
    { name: "precaution", fg: t.statusPrecautionFg, bg: t.statusPrecautionBg, min: 4.5 },
    { name: "block", fg: t.statusBlockFg, bg: t.statusBlockBg, min: 4.5 },
    { name: "neutral", fg: t.statusNeutralFg, bg: t.statusNeutralBg, min: 4.5 },
    { name: "sidebar text", fg: t.sidebarText, bg: t.sidebarBg, min: 4.5 },
    { name: "sidebar muted", fg: t.sidebarMuted, bg: t.sidebarBg, min: 4.5 },
    { name: "sidebar active", fg: t.sidebarActiveText, bg: t.sidebarActiveBg, min: 4.5 },
  ];
}

/** CSS custom properties for a theme, e.g. `--mtk-text: #0F172A;`. */
export function toCssVariables(t: ThemeTokens): string {
  return Object.entries(t)
    .map(([k, v]) => `  --mtk-${k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}: ${v};`)
    .join("\n");
}

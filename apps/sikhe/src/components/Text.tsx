import { Platform, StyleSheet, Text as RNText, useWindowDimensions, type TextProps, type TextStyle } from "react-native";
import { useTheme } from "@/theme/theme";
import { FONT } from "@/theme/tokens";
import type { Colors } from "@/theme/tokens";

/**
 * The type scale, set like a newspaper: headlines and reading text in Source
 * Serif, labels and bylines in Libre Franklin, and Gurbani in Noto Serif
 * Gurmukhi with room to breathe.
 */
const VARIANTS = {
  /** Screen titles. */
  display: { fontFamily: FONT.display, fontSize: 26, lineHeight: 31, letterSpacing: -0.2 },
  /** Lead headlines. */
  headline: { fontFamily: FONT.display, fontSize: 21, lineHeight: 26, letterSpacing: -0.1 },
  /** Card and story titles. */
  title: { fontFamily: FONT.display, fontSize: 15.5, lineHeight: 20 },
  /** Reading text, in serif like a newspaper column. */
  body: { fontFamily: FONT.serif, fontSize: 15, lineHeight: 23 },
  /** Body text a step quieter: summaries and translations. */
  small: { fontFamily: FONT.serif, fontSize: 13.5, lineHeight: 19.5 },
  /** Bylines, dates and sources. */
  meta: { fontFamily: FONT.sans, fontSize: 11, lineHeight: 15 },
  /** Section labels, in small spaced capitals. */
  label: { fontFamily: FONT.sansBold, fontSize: 10.5, lineHeight: 13, letterSpacing: 1.2, textTransform: "uppercase" },
  button: { fontFamily: FONT.sansBold, fontSize: 12, lineHeight: 16, letterSpacing: 0.4 },
  gurmukhi: { fontFamily: FONT.gurmukhi, fontSize: 22, lineHeight: 38 },
  gurmukhiLarge: { fontFamily: FONT.gurmukhi, fontSize: 26, lineHeight: 44 },
} satisfies Record<string, TextStyle>;

export type TextVariant = keyof typeof VARIANTS;

/** Which colour each variant takes unless told otherwise. */
const DEFAULT_COLOR: Record<TextVariant, keyof Colors> = {
  display: "ink",
  headline: "ink",
  title: "ink",
  body: "ink",
  small: "inkSoft",
  meta: "inkSoft",
  label: "ink",
  button: "ink",
  gurmukhi: "ink",
  gurmukhiLarge: "ink",
};

export function Text({
  variant = "body",
  color,
  style,
  level,
  ...props
}: TextProps & { variant?: TextVariant; color?: keyof Colors; /** For a heading: 1 for the page's own, 2 for its sections, 3 for what's in them. */ level?: 1 | 2 | 3 }) {
  const { colors } = useTheme();
  const scale = useTypeScale();
  const base = StyleSheet.flatten([VARIANTS[variant], { color: colors[color ?? DEFAULT_COLOR[variant]] }, style]) ?? {};
  const heading = level || props.accessibilityRole === "header" ? { accessibilityRole: "header" as const, "aria-level": level ?? 2 } : null;
  return <RNText {...props} {...heading} {...(isPunjabi(props.children) && LANG)} style={readable(scale === 1 ? base : scaled(base, scale), colors.inkFaint)} />;
}

/**
 * On a laptop-sized screen the web site sets its type a size smaller, so more
 * fits on screen; phones keep the full size. Layout and pictures keep their
 * own sizes: only the type changes.
 */
export function useTypeScale() {
  const { width } = useWindowDimensions();
  return Platform.OS === "web" && width >= 900 ? 0.85 : 1;
}

/** Tells screen readers and translators that Gurmukhi is Punjabi. Text that is mostly English around a word or two isn't marked. */
const LANG = { lang: "pa" } as object;
function isPunjabi(children: unknown): boolean {
  const words = (Array.isArray(children) ? children : [children]).filter((c) => typeof c === "string").join("");
  const gurmukhi = words.match(/[\u0A00-\u0A7F]/g)?.length ?? 0;
  return gurmukhi > 0 && gurmukhi >= (words.match(/[A-Za-z]/g)?.length ?? 0);
}

/** Nothing on the site is set smaller than this. */
export const SMALLEST = 12;

/** Raises type below the smallest size to it, opening the lines to match. Capitals are already wide, so their spacing closes a little, and quiet grey ones lose their bold so they stay quiet. */
function readable(style: TextStyle, quiet: string): TextStyle {
  const size = style.fontSize;
  if (typeof size !== "number" || size >= SMALLEST) return style;
  const up = SMALLEST / size;
  return {
    ...style,
    fontSize: SMALLEST,
    ...(typeof style.lineHeight === "number" && { lineHeight: Math.max(style.lineHeight * Math.min(up, 1.2), 15) }),
    ...(style.textTransform === "uppercase" && typeof style.letterSpacing === "number" && { letterSpacing: Math.min(style.letterSpacing, 0.5) }),
    ...(style.textTransform === "uppercase" && style.color === quiet && style.fontFamily === FONT.sansBold && { fontFamily: FONT.sansMedium }),
  };
}

function scaled(style: TextStyle, scale: number): TextStyle {
  const by = (v: unknown) => (typeof v === "number" ? v * scale : v) as number | undefined;
  return { ...style, fontSize: by(style.fontSize), lineHeight: by(style.lineHeight), letterSpacing: by(style.letterSpacing) };
}

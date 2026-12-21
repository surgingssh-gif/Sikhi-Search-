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
  ...props
}: TextProps & { variant?: TextVariant; color?: keyof Colors }) {
  const { colors } = useTheme();
  const scale = useTypeScale();
  const base = [VARIANTS[variant], { color: colors[color ?? DEFAULT_COLOR[variant]] }, style];
  return <RNText {...props} style={scale === 1 ? base : scaled(StyleSheet.flatten(base) ?? {}, scale)} />;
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

function scaled(style: TextStyle, scale: number): TextStyle {
  const by = (v: unknown) => (typeof v === "number" ? v * scale : v) as number | undefined;
  return { ...style, fontSize: by(style.fontSize), lineHeight: by(style.lineHeight), letterSpacing: by(style.letterSpacing) };
}

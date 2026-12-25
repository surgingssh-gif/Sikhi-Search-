/**
 * Sikhe's design tokens, in the style of a modern digital newspaper: white
 * page, black ink, thin neutral rules, serif headlines, small spaced sans-serif labels
 * and one bright blue. The dark palette is soft enough to read Gurbani by at Amritvela.
 */

export interface Colors {
  /** The page. */
  bg: string;
  /** Cards and sheets that sit on the page. */
  surface: string;
  /** A quieter fill: chips, inputs, pressed rows. */
  sunken: string;
  ink: string;
  /** Secondary text: bylines, dates, captions. */
  inkSoft: string;
  /** Tertiary text and inactive icons. */
  inkFaint: string;
  line: string;
  /** The heavy rules a newspaper uses between sections. */
  rule: string;
  /** The link blue, for small marks and highlights. */
  accent: string;
  /** Blue dark enough to read as text on `bg` and `surface`. */
  accentInk: string;
  /** A wash of blue behind highlighted content. */
  accentWash: string;
  /** Text on a filled `accent` button. */
  onAccent: string;
  danger: string;
}

export const LIGHT: Colors = {
  // A warm white page, near-black ink and a deep navy accent.
  bg: "#FDFCF9",
  surface: "#FDFCF9",
  sunken: "#F3F1EC",
  ink: "#20201E",
  inkSoft: "#4A4843",
  inkFaint: "#6A6862",
  line: "#E2E0DA",
  rule: "#20201E",
  accent: "#25466B",
  accentInk: "#25466B",
  accentWash: "#EDF0F4",
  onAccent: "#FFFFFF",
  danger: "#A8322F",
};

export const DARK: Colors = {
  bg: "#121212",
  surface: "#121212",
  sunken: "#1C1C1C",
  ink: "#F1F1F0",
  inkSoft: "#C2C2C0",
  inkFaint: "#979795",
  line: "#2C2C2C",
  rule: "#F1F1F0",
  accent: "#3987E5",
  accentInk: "#6FA8EE",
  accentWash: "#1B2534",
  onAccent: "#0B1520",
  danger: "#E66767",
};

/** Font family names, as loaded in the root layout. */
export const FONT = {
  /** Headlines: Source Serif 4, bold. */
  display: "SourceSerif4_700Bold",
  displayItalic: "SourceSerif4_400Regular_Italic",
  /** Reading text. */
  serif: "SourceSerif4_400Regular",
  /** News headlines: a step lighter than the bold display face, for easy scanning. */
  headline: "SourceSerif4_600SemiBold",
  serifBold: "SourceSerif4_700Bold",
  /** Labels, bylines and controls: Libre Franklin. */
  sans: "LibreFranklin_400Regular",
  sansMedium: "LibreFranklin_500Medium",
  sansBold: "LibreFranklin_700Bold",
  /** The nameplate only: Playfair Display, extra bold. */
  nameplate: "PlayfairDisplay_800ExtraBold",
  /** The nameplate itself: Playfair Display, black italic. */
  nameplateItalic: "PlayfairDisplay_900Black_Italic",
  gurmukhi: "NotoSerifGurmukhi_400Regular",
  gurmukhiBold: "NotoSerifGurmukhi_600SemiBold",
} as const;

/** Spacing steps, in points. */
export const SPACE = { xs: 4, sm: 7, md: 10, lg: 14, xl: 20, xxl: 28, xxxl: 40 } as const;

export const RADIUS = { sm: 4, md: 6, lg: 6, pill: 999 } as const;

/** The widest a column of reading gets on a big screen. */
export const READING_WIDTH = 720;
/** The widest the page gets, masthead included: nearly the full window on a 13-inch laptop, with a margin either side on bigger screens. */
export const PAGE_WIDTH = 1176;
/** From this width pages set a side column beside the main one. */
export const WIDE = 980;
/** Below this width the masthead stacks and its sections scroll sideways. */
export const NARROW = 680;


/**
 * Sikhe's design tokens, in the style of a financial broadsheet: warm paper,
 * black ink, hairline rules, serif headlines, small spaced sans-serif labels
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
  bg: "#FBFAF7",
  surface: "#FBFAF7",
  sunken: "#F3F1EC",
  ink: "#121212",
  inkSoft: "#45443F",
  inkFaint: "#6B6A66",
  line: "#DCDAD3",
  rule: "#121212",
  accent: "#2A78D6",
  accentInk: "#2266BC",
  accentWash: "#E9F0F9",
  onAccent: "#FFFFFF",
  danger: "#C2383A",
};

export const DARK: Colors = {
  bg: "#161615",
  surface: "#161615",
  sunken: "#1F1F1D",
  ink: "#F2F1EC",
  inkSoft: "#C3C2B7",
  inkFaint: "#9A9890",
  line: "#2E2E2B",
  rule: "#F2F1EC",
  accent: "#3987E5",
  accentInk: "#6FA8EE",
  accentWash: "#1B2534",
  onAccent: "#0B1520",
  danger: "#E66767",
};

/** Font family names, as loaded in the root layout. */
export const FONT = {
  /** Headlines: Newsreader, semibold, a newspaper face made for screens. */
  display: "Newsreader_600SemiBold",
  displayItalic: "Newsreader_400Regular_Italic",
  /** Reading text. */
  serif: "Newsreader_400Regular",
  /** News headlines. */
  headline: "Newsreader_600SemiBold",
  serifBold: "Newsreader_600SemiBold",
  /** Labels, bylines and controls: Inter. */
  sans: "Inter_400Regular",
  sansMedium: "Inter_500Medium",
  sansBold: "Inter_600SemiBold",
  /** The nameplate only: Playfair Display, extra bold. */
  nameplate: "PlayfairDisplay_800ExtraBold",
  /** The nameplate itself: Playfair Display, black italic. */
  nameplateItalic: "PlayfairDisplay_900Black_Italic",
  gurmukhi: "NotoSerifGurmukhi_400Regular",
  gurmukhiBold: "NotoSerifGurmukhi_600SemiBold",
} as const;

/**
 * The type scale: every text size on the site is one of these steps, so the
 * same kind of text is always the same size.
 */
export const TYPE = {
  /** Section labels, credits, dates. */
  caption: 12.5,
  /** Bylines and small print. */
  meta: 13.5,
  /** Quiet text: summaries, translations, sources. */
  small: 15.5,
  /** Interface and card text. */
  body: 17,
  /** Decks under headlines. */
  deck: 18.5,
  /** Article reading text. */
  read: 19.5,
  /** Card headlines and subheads. */
  title: 22,
  /** Section headlines. */
  subhead: 26,
  /** Big headlines. */
  head: 32,
  /** The lead story and article headlines. */
  lead: 44,
} as const;

/** Spacing steps, in points. */
export const SPACE = { xs: 4, sm: 7, md: 10, lg: 14, xl: 20, xxl: 28, xxxl: 40 } as const;

export const RADIUS = { sm: 4, md: 6, lg: 6, pill: 999 } as const;

/** The widest a column of reading gets on a big screen. */
export const READING_WIDTH = 720;
/** The widest the page gets, masthead included. */
export const PAGE_WIDTH = 1080;
/** From this width pages set a side column beside the main one. */
export const WIDE = 980;
/** Below this width the masthead stacks and its sections scroll sideways. */
export const NARROW = 680;


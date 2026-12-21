/**
 * The paper's picture rules, with no other dependencies, so the app can use
 * them without pulling in the model clients.
 */
import type { EditionArticle } from "./edition";

/** Sections whose good-news features may carry a conceptual AI illustration. */
export const FEATURE_KICKERS = ["Heritage", "Seva", "Education", "Achievement", "Achievements", "Celebration", "Community"];

/**
 * Whether a story may carry a conceptual AI illustration: only good-news
 * features, never news of events, and never when it has a photograph.
 */
export const mayIllustrate = (article: Pick<EditionArticle, "tone" | "kicker" | "photo">) => article.tone === "good" && FEATURE_KICKERS.includes(article.kicker) && !article.photo;

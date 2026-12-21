/**
 * The paper's picture rules, with no other dependencies, so the app can use
 * them without pulling in the model clients.
 */
import type { EditionArticle } from "./edition";

/**
 * Whether the art desk may make AI artwork for a story: only once the photo
 * desk has looked and found no photograph worth running. A photograph of the
 * real place always wins.
 */
export const mayIllustrate = (article: Pick<EditionArticle, "photo">) => article.photo === null;

/**
 * Whether a story's AI artwork is shown: only art made by the art desk (it
 * records its medium and label), and never beside a photograph. The paintings
 * made before the art desk stay in the old issues' files but are not shown.
 */
export const showsArt = (article: Pick<EditionArticle, "photo" | "art">) => !!article.art?.medium && !!article.art.label && !article.photo;

/**
 * The paper's picture rules, with no other dependencies, so the app can use
 * them without pulling in the model clients.
 */
import type { EditionArticle } from "./edition";

/**
 * Whether the art desk may make AI artwork for a story: once the photo desk
 * has looked and found no photograph worth running, or when the art desk
 * chose the story for artwork because its photograph is only a generic view.
 */
export const mayIllustrate = (article: Pick<EditionArticle, "photo" | "prefersArt">) => article.photo === null || (!!article.photo && !!article.prefersArt);

/**
 * Whether a story's AI artwork is shown: only art made by the art desk (it
 * records its medium and label), and in place of a photograph only when the
 * art desk chose the story for artwork. The paintings
 * made before the art desk stay in the old issues' files but are not shown.
 */
export const showsArt = (article: Pick<EditionArticle, "photo" | "art" | "prefersArt">) => !!article.art?.medium && !!article.art.label && (!article.photo || !!article.prefersArt);

/**
 * The paper's picture rules, with no other dependencies, so the app can use
 * them without pulling in the model clients.
 */
import type { EditionArticle } from "./edition";

/**
 * Outlets that speak for the Indian government or carry its line on Sikhs as
 * news: state broadcasters and agencies, party papers, and sites whose Sikh
 * coverage is mostly claims about Khalistan and Pakistan. They are never a
 * source for the paper, and their old briefs aren't shown. What the
 * government says still reaches readers through independent reporting.
 */
export const GOVERNMENT_LINE =
  /^(khalsa vox|dd news|dd india|doordarshan|all india radio|newsonair|air news|ani|ani news|aninews|asian news international|press information bureau|pib|organiser|panchjanya|opindia|hindupost|hindu post|swarajya|the frustrated indian|tfipost|postcard news|sudarshan news|cityairnews|howl\.link|the sentinel - of this land)(?![a-z])/i;

/** Indian television and its websites: real newsrooms, but loud on Sikhs abroad. Used only behind better reporting. */
export const INDIAN_TV = /^(news18|cnn-news18|republic|republic world|times now|zee news|wion|firstpost|india today|india tv|aaj tak|abp|abp live)\b/i;

/** Party politics in India, which few readers abroad follow. */
const PARTY_POLITICS =
  /\b(akali|akalis|punar surjit|waris punjab de|sanjha morcha|shiromani akali dal|sad|bsp|bjp|aap|aam aadmi|congress mp|congress leader|2027 polls?|punjab polls?|assembly polls?|punjab assembly|vidhan sabha|lok sabha|rajya sabha|chief minister|deputy cm|cm|rekha gupta|priyanka|rahul gandhi|puri praises|mla|mlas)\b/i;
/** Indian officials' and media claims about Sikhs, with nothing shown to back them. */
const OFFICIAL_CLAIMS = /\b(india alleges|pakistani plot|isi|terror[- ]modules?|anti-india)\b/i;
/** What these readers care about wherever it happens. */
const CAUSES =
  /\b(khalra|nijjar|pannun|khalistan\w*|transnational repression|political prisoners?|bandi singhs?|genocide|1984|bluestar|hate crimes?|turban|dastaar|patka|kirpan|asylum|deport\w*|torture|disappear\w*|threatened sikh|modi|security funding|religious freedom)\b/i;

export type StoryRegion = "na" | "diaspora" | "punjab" | "sikhi";

/**
 * How much Sikhs abroad would want to read a story, 0-3: the paper's own
 * rating where it has one, otherwise a guess from where it happened and what
 * it is about, for the issues written before stories were rated for this.
 */
export function readerInterest(story: { interest?: number; headline: string; kicker: string; region: StoryRegion }): number {
  if (typeof story.interest === "number") return story.interest;
  const abroad = story.region === "na" || story.region === "diaspora";
  if (OFFICIAL_CLAIMS.test(story.headline)) return 0.5;
  if (!abroad && PARTY_POLITICS.test(story.headline)) return 0.5;
  const base = { na: 2.5, diaspora: 2, sikhi: 1.5, punjab: 1 }[story.region];
  return Math.min(3, base + (CAUSES.test(`${story.kicker} ${story.headline}`) ? 0.75 : 0));
}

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

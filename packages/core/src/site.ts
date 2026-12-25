/**
 * Every page's title, description and link preview, said once: the build
 * writes them into each page's HTML (scripts/build-pages.ts), where WhatsApp
 * and search engines read them without running the app, and the app uses the
 * same titles for the browser tab as readers move around.
 */
import { HISTORY_EVENTS, type HistoryEvent } from "./history/events";
import { showsArt } from "./magazine/rules";
import type { Edition, EditionArticle } from "./magazine/edition";

export const SITE_URL = "https://sikhe.org";
export const SITE_NAME = "Sikhe";
export const LAST_ANG = 1430;

export interface PageMeta {
  /** The page's address on the site, such as "/week". */
  path: string;
  /** The page's own title, without the site's name. */
  title: string;
  description: string;
  /** The preview picture: a path on the site. The site's own card when missing. */
  image?: string;
  imageAlt?: string | undefined;
  /** Set for articles. */
  article?: { published: string; section: string };
  /** The address search engines should use instead, for pages that only forward to another. */
  canonical?: string;
  /** Never listed in search engines, even after launch: accounts, settings, moderation, writing a post. */
  hidden?: boolean;
}

const TODAY: Omit<PageMeta, "path"> = {
  title: "Sikhe: News of the Sikh Kaum",
  description: "Daily news for Sikhs everywhere: the stories that matter to the Sikh kaum from Canada, the United States, Britain, Punjab and beyond, with the day's Hukamnama.",
};
const HUKAMNAMA: Omit<PageMeta, "path"> = {
  title: "Today's Hukamnama from Sri Darbar Sahib",
  description: "The Hukamnama of the day from Sri Darbar Sahib, Amritsar, in Gurmukhi with its meaning in English and Punjabi.",
};

/** The pages with a fixed address. */
export const STATIC_PAGES: PageMeta[] = [
  { path: "/", ...TODAY },
  { path: "/week", title: "This Week in Sikh News", description: "The week's most important Sikh news in one short read, the stories still unfolding, and a search of everything Sikhe has published." },
  { path: "/punjab", title: "Punjab News", description: "News from Punjab for Sikhs around the world: the Panth, gurdwaras, politics, farming, education and culture." },
  { path: "/diaspora", title: "Sikh Diaspora News", description: "News of Sikhs in the United States, Canada, the United Kingdom, Australia, Europe and beyond: rights, community, achievements and gurdwaras." },
  { path: "/history", title: "Sikh History", description: "The Gurus, the shaheeds, the Takhts and the turning points of Sikh history, with what happened this week in years past." },
  { path: "/timeline", title: "A Timeline of Sikh History", description: "Dated events in Sikh history from Guru Nanak Dev Ji to today, era by era, each with its source." },
  { path: "/calendar", title: "Sikh Calendar", description: "Gurpurabs, shaheedi days, Sangrands and other days of the Nanakshahi calendar, dated by the SGPC's printed Jantri, with the history of each day." },
  { path: "/hukamnama", ...HUKAMNAMA },
  { path: "/discussions", title: "Discussions", description: "Sikhs talking about the news, Sikhi, history and life in the diaspora. Anyone can read; sign in to take part." },
  { path: "/discussions/topics", title: "Discussion Topics", description: "Every topic people are discussing on Sikhe, from Sikhi and Punjab to politics, history and culture." },
  { path: "/discussions/new", title: "Start a Discussion", description: "Start a discussion on Sikhe.", hidden: true },
  // One address for every Wikipedia article read here, so there is nothing of its own to list.
  { path: "/article", title: "Sikh History Article", description: "An article on Sikh history, read on Sikhe with its source.", hidden: true },
  { path: "/settings", title: "Settings", description: "How Sikhe looks and reads on this device.", hidden: true },
  { path: "/account", title: "Your Account", description: "Sign in to Sikhe, or manage your profile, saved pages and notifications.", hidden: true },
  { path: "/admin", title: "Moderation", description: "For Sikhe's moderators.", hidden: true },
  // Addresses that only open another page.
  { path: "/news", ...TODAY, canonical: "/" },
  { path: "/map", ...TODAY, canonical: "/" },
  { path: "/ask", ...TODAY, canonical: "/" },
  { path: "/gurbani", ...HUKAMNAMA, canonical: "/hukamnama" },
];

const longDate = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });

/** Cut at a word, for descriptions. */
export function shorten(text: string, max = 200): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1).replace(/\s+\S*$/, "").replace(/[,;:.\s]+$/, "")}…`;
}

export const articlePath = (date: string, slug: string) => `/issue/${date}/${slug}`;

export function articleMeta(date: string, generatedAt: string, article: EditionArticle, image?: string): PageMeta {
  return {
    path: articlePath(date, article.slug),
    title: article.headline,
    description: shorten(article.dek),
    ...(image ? { image, imageAlt: pictureOf(article)?.alt } : {}),
    article: { published: generatedAt, section: article.kicker },
  };
}

/** The picture a story is shown with, if it has one: the same choice the app makes. */
export const pictureOf = (article: EditionArticle) => (showsArt(article) ? article.art! : (article.photo ?? null));

export const issueMeta = (edition: Pick<Edition, "date" | "articles">): PageMeta => ({
  path: `/issue/${edition.date}`,
  title: `Sikhe for ${longDate(edition.date)}`,
  description: shorten(`In this issue: ${edition.articles.map((a) => a.headline).join("; ")}`),
});

export const eventMeta = (event: HistoryEvent): PageMeta => ({
  path: `/calendar/history/${event.id}`,
  title: `${event.title} (${event.date.slice(0, 4)})`,
  description: shorten(event.summary),
});

export const angMeta = (ang: number): PageMeta => ({
  path: `/ang/${ang}`,
  title: `Ang ${ang}, Sri Guru Granth Sahib Ji`,
  description: `Ang ${ang} of Sri Guru Granth Sahib Ji in Gurmukhi, with its meaning.`,
});

/** People's own words: the caller passes only what is already public. */
export const discussionMeta = (d: { id: string; title: string; excerpt: string }): PageMeta => ({
  path: `/discussions/${d.id}`,
  title: shorten(d.title, 110),
  description: shorten(d.excerpt) || "A discussion on Sikhe.",
});

export const topicMeta = (t: { id: string; name: string; about?: string | null }): PageMeta => ({
  path: `/discussions/topic/${t.id}`,
  title: `${shorten(t.name, 90)}: Discussions`,
  description: shorten(t.about || `What people are saying about ${t.name} on Sikhe.`),
});

/** The browser tab's words: "Title | Sikhe", unless the title already says Sikhe first. */
export const tabTitle = (title: string) => (title.startsWith(SITE_NAME) ? title : `${title} | ${SITE_NAME}`);

/** The title of a page whose address alone says what it is, for the app. Null when the page itself knows better. */
export function titleOfPath(pathname: string): string | null {
  const path = pathname.replace(/\/+$/, "") || "/";
  const fixed = STATIC_PAGES.find((p) => p.path === path);
  if (fixed) return path === "/article" ? null : tabTitle(fixed.title);
  const ang = /^\/ang\/(\d+)$/.exec(path);
  if (ang) return tabTitle(angMeta(Number(ang[1])).title);
  const issue = /^\/issue\/(\d{4}-\d{2}-\d{2})$/.exec(path);
  if (issue) return tabTitle(issueMeta({ date: issue[1]!, articles: [] }).title);
  const event = /^\/calendar\/history\/([\w-]+)$/.exec(path);
  const found = event && HISTORY_EVENTS.find((e) => e.id === event[1]);
  return found ? tabTitle(eventMeta(found).title) : null;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const DEFAULT_IMAGE = "/og-default.png";

/** The tags for one page. Without `address`, for the page any unknown address gets, no address is claimed. */
export function headTags(meta: PageMeta, { site = SITE_URL, address = true, launched = false }: { site?: string; address?: boolean; launched?: boolean } = {}): string {
  const url = `${site}${meta.canonical ?? meta.path}`;
  const image = `${site}${meta.image ?? DEFAULT_IMAGE}`;
  const alt = meta.image ? (meta.imageAlt ?? meta.title) : "Sikhe, news of the Sikh kaum";
  const name = (n: string, v: string) => `<meta name="${n}" content="${esc(v)}">`;
  const prop = (n: string, v: string) => `<meta property="${n}" content="${esc(v)}">`;
  // Before launch nothing is listed; after it, everything but the private pages and wrong addresses.
  const listed = launched && address && !meta.hidden;
  return [
    ...(listed ? [] : [name("robots", launched ? "noindex" : "noindex, nofollow")]),
    `<title>${esc(tabTitle(meta.title))}</title>`,
    name("description", meta.description),
    ...(address ? [`<link rel="canonical" href="${esc(url)}">`] : []),
    prop("og:site_name", SITE_NAME),
    prop("og:type", meta.article ? "article" : "website"),
    prop("og:title", meta.title),
    prop("og:description", meta.description),
    ...(address ? [prop("og:url", url)] : []),
    prop("og:image", image),
    prop("og:image:width", "1200"),
    prop("og:image:height", "630"),
    prop("og:image:alt", alt),
    ...(meta.article ? [prop("article:published_time", meta.article.published), prop("article:section", meta.article.section)] : []),
    name("twitter:card", "summary_large_image"),
    name("twitter:title", meta.title),
    name("twitter:description", meta.description),
    name("twitter:image", image),
    name("twitter:image:alt", alt),
  ].join("\n    ");
}

/** What apps send to fetch a link's preview. They are let in before launch, or a shared link would show nothing. */
const PREVIEW_BOTS = ["facebookexternalhit", "Facebot", "WhatsApp", "Twitterbot", "LinkedInBot", "Slackbot", "Slackbot-LinkExpanding", "Slack-ImgProxy", "TelegramBot", "Discordbot"];

export function robotsTxt(launched: boolean, site = SITE_URL): string {
  if (launched) return `User-agent: *\nAllow: /\n\nSitemap: ${site}/sitemap.xml\n`;
  return `# Not launched yet: only link previews are allowed.\n${PREVIEW_BOTS.map((b) => `User-agent: ${b}\n`).join("")}Allow: /\n\nUser-agent: *\nDisallow: /\n`;
}

/** Every page search engines may list. */
export function sitemap(pages: PageMeta[], site = SITE_URL): string {
  const urls = pages
    .filter((p) => !p.hidden && !p.canonical)
    .map((p) => `  <url><loc>${esc(`${site}${p.path}`)}</loc>${p.article ? `<lastmod>${esc(p.article.published)}</lastmod>` : ""}</url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
}

const START = "<!-- page -->";
const END = "<!-- /page -->";

/** The app's HTML with one page's tags in its head. Safe to run on a page that already has some. */
export function withHead(html: string, tags: string): string {
  const bare = html.replace(new RegExp(`\\s*${START}[\\s\\S]*?${END}`), "").replace(/\s*<title>[\s\S]*?<\/title>/, "").replace(/<meta name="robots"[^>]*>/g, "");
  if (!/<meta name="viewport"[^>]*>/.test(bare)) throw new Error("The app's HTML has no viewport tag to put the page's tags after");
  // A function, so a "$" in a headline is only a "$".
  return bare.replace(/<meta name="viewport"[^>]*>/, (m) => `${m}\n    ${START}\n    ${tags}\n    ${END}`);
}

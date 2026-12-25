/**
 * Writes an HTML file for every page of the built site, each with its own
 * title, description and link preview in the HTML itself, because WhatsApp
 * and the like read a page without running it. Every file opens the same app.
 * Runs after build-news.ts, which has just put the issues into the site.
 *
 * It also writes robots.txt and, once launched, sitemap.xml. One setting
 * decides: SITE_LAUNCHED=true lets search engines list the site. Anything
 * else keeps it out, with "noindex" on every page.
 *
 * Usage: tsx scripts/build-pages.ts <dist folder> [editions folder]
 */
import { createHash } from "node:crypto";
import { cp, mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { HISTORY_EVENTS } from "@ask-sikhi/core/history";
import type { EditionArticle } from "@ask-sikhi/core";
import {
  angMeta,
  articleMeta,
  discussionMeta,
  eventMeta,
  headTags,
  issueMeta,
  LAST_ANG,
  pictureOf,
  robotsTxt,
  sitemap,
  STATIC_PAGES,
  topicMeta,
  withHead,
  type PageMeta,
} from "@ask-sikhi/core/site";
import { readEditions } from "./week";

const exists = (file: string) => stat(file).then(() => true, () => false);

/** The preview picture for a story, 1200 by 630 and light enough for WhatsApp. Kept with the back issues, so each is made once. */
async function card(article: EditionArticle, date: string, editionsDir: string, dist: string): Promise<string | undefined> {
  const picture = pictureOf(article);
  if (!picture) return undefined;
  try {
    const original = await readFile(path.join(editionsDir, picture.file));
    // Named after the picture's contents: a repainted picture gets a new address, which apps then fetch again.
    const name = `${date}/${article.slug}-card-${createHash("sha256").update(original).digest("hex").slice(0, 8)}.jpg`;
    const kept = path.join(editionsDir, name);
    if (!(await exists(kept))) {
      const { default: sharp } = await import("sharp");
      await writeFile(kept, await sharp(original).resize(1200, 630, { fit: "cover" }).flatten({ background: "#FDFCF9" }).jpeg({ quality: 80, mozjpeg: true }).toBuffer());
    }
    const served = path.join(dist, "data/editions", name);
    await mkdir(path.dirname(served), { recursive: true });
    await cp(kept, served);
    return `/data/editions/${name}`;
  } catch (err) {
    console.error(`No preview picture for "${article.headline}": ${String(err)}`);
    return undefined;
  }
}

/** Public discussions and topics, as a signed-out reader sees them. */
async function discussionPages(): Promise<PageMeta[]> {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key || !process.env.EXPO_PUBLIC_DISCUSSIONS) return [];
  const get = async <T>(query: string): Promise<T[]> => {
    const res = await fetch(`${url}/rest/v1/${query}`, { headers: { apikey: key }, signal: AbortSignal.timeout(15_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as T[];
  };
  try {
    const [discussions, topics] = await Promise.all([
      get<{ id: string; title: string; excerpt: string }>("discussion_list?select=id,title,excerpt&status=eq.approved&order=last_activity_at.desc&limit=1000"),
      get<{ id: string; name: string; about: string | null }>("topic_list?select=id,name,about&order=last_activity_at.desc&limit=1000"),
    ]);
    return [...discussions.map(discussionMeta), ...topics.map(topicMeta)];
  } catch (err) {
    // They still open, with the site's general preview, until the next build.
    console.error("The discussions' previews couldn't be made:", err);
    return [];
  }
}

export async function buildPages(dist: string, editionsDir: string, launched = false): Promise<PageMeta[]> {
  const shell = await readFile(path.join(dist, "index.html"), "utf8");
  // The dist folder may be a reused build: pages from the last run go first, so one that is gone doesn't linger.
  for (const dir of ["issue", "calendar", "discussions", "ang"]) await rm(path.join(dist, dir), { recursive: true, force: true });

  const pages: PageMeta[] = [...STATIC_PAGES, ...HISTORY_EVENTS.map(eventMeta)];
  for (let n = 1; n <= LAST_ANG; n++) pages.push(angMeta(n));
  for (const edition of await readEditions(editionsDir)) {
    pages.push(issueMeta(edition));
    for (const a of edition.articles) pages.push(articleMeta(edition.date, edition.generatedAt, a, await card(a, edition.date, editionsDir, dist)));
  }
  pages.push(...(await discussionPages()));

  // Early issues sometimes ran a story again under the same headline; the later one says its date, so no two pages share a title.
  const titles = new Set<string>();
  for (const page of [...pages].reverse()) {
    if (page.article && titles.has(page.title)) page.title = `${page.title} (${page.path.split("/")[2]})`;
    titles.add(page.title);
  }

  for (const page of pages) {
    if (!/^\/[\w\-./]*$/.test(page.path) || page.path.includes("..")) throw new Error(`Not a page address: ${page.path}`);
    const html = withHead(shell, headTags(page, { launched }));
    if (page.path === "/") {
      await writeFile(path.join(dist, "index.html"), html);
      continue;
    }
    // GitHub Pages serves /week from week.html, with no redirect.
    const file = path.join(dist, `${page.path}.html`);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, html);
    // A page with others under it, such as /discussions, is also its folder's index, whichever of the two a host looks for first.
    if (pages.some((p) => p.path.startsWith(`${page.path}/`))) {
      await mkdir(path.join(dist, page.path), { recursive: true });
      await writeFile(path.join(dist, page.path, "index.html"), html);
    }
  }
  // Any other address opens the app too: one it knows, such as a new discussion, or its page for a wrong one.
  const { title, description } = STATIC_PAGES[0]!;
  await writeFile(path.join(dist, "404.html"), withHead(shell, headTags({ path: "/", title, description }, { address: false, launched })));
  await writeFile(path.join(dist, "robots.txt"), robotsTxt(launched));
  await rm(path.join(dist, "sitemap.xml"), { force: true });
  if (launched) await writeFile(path.join(dist, "sitemap.xml"), sitemap(pages));
  return pages;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [dist, editionsDir = ".editions"] = process.argv.slice(2);
  if (!dist) {
    console.error("Usage: tsx scripts/build-pages.ts <dist folder> [editions folder]");
    process.exit(1);
  }
  const launched = process.env.SITE_LAUNCHED === "true";
  const pages = await buildPages(dist, editionsDir, launched);
  console.log(launched ? "Launched: search engines may list the site." : "Not launched: search engines are kept out (SITE_LAUNCHED isn't \"true\").");
  console.log(`${pages.length} pages written, ${pages.filter((p) => p.image).length} with their own preview picture.`);
}

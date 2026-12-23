/**
 * Writes published articles again from fresh research, without publishing
 * anything: the results are kept for review.
 *
 *   npx tsx scripts/rewrite-articles.ts out-dir 2026-12-23/tytler-1984 2026-12-19/windsor
 *
 * Each argument is an issue's date and the start of an article's slug.
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { AnthropicJsonLlm, fetchFullArticle, isGoogleNewsLink, resolveGoogleNewsUrl, rewriteArticle, searchNews, type Edition, type EditionArticle, type NewsItem } from "@ask-sikhi/core";

const SITE = "https://surgingssh-gif.github.io/Sikhi-Search-/data/editions";
const [out = "rewrites", ...wanted] = process.argv.slice(2);
if (!process.env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY is needed.");
const llm = new AnthropicJsonLlm({});
await mkdir(out, { recursive: true });

const words = (a: EditionArticle) => a.paragraphs.reduce((n, p) => n + p.text.split(/\s+/).length, 0);
/** The article's own reports, as the writer's stories. */
const storiesOf = (a: EditionArticle): NewsItem[] =>
  a.sources
    .filter((s) => !s.background)
    .map((s) => ({
      id: s.id, title: s.title, url: s.url, source: s.outlet, feedId: "", language: "en", publishedAt: s.publishedAt, snippet: "", categories: ["panth"], image: s.image ?? null,
      place: s.place && s.at ? { name: s.place, region: "India", ...s.at } : null,
      interest: 3, tone: "neutral", kind: a.tone === "good" ? "community" : null, appeal: 3, beat: null, summary: null, event: null, america: false, relevance: 3, rated: "guess",
    }) as NewsItem);

const report: string[] = [];
const say = (m: string) => {
  console.log(m);
  report.push(m);
};
const done: { date: string; slug: string; article: EditionArticle }[] = [];
let total = 0;
const queue = [...wanted];
await Promise.all(
  Array.from({ length: 5 }, async () => {
    for (let ref = queue.shift(); ref; ref = queue.shift()) {
      const [date, prefix] = ref.split("/") as [string, string];
      try {
        const issue = (await (await fetch(`${SITE}/${date}.json`)).json()) as Edition;
        const old = issue.articles.find((a) => a.slug.startsWith(prefix));
        if (!old) {
          say(`${ref}: no such article.`);
          continue;
        }
        const { article, costUsd } = await rewriteArticle({
          stories: storiesOf(old),
          kind: "feature",
          llm,
          search: searchNews,
          fetchText: async (item) => {
            const url = isGoogleNewsLink(item.url) ? await resolveGoogleNewsUrl(item.url) : item.url;
            return url ? fetchFullArticle(url) : [];
          },
          log: (m) => say(`  · ${m}`),
        });
        total += costUsd;
        say(`${ref}: ${words(old)} words -> ${article ? words(article) : "not enough reporting"} ($${costUsd.toFixed(3)})`);
        // Its address, pictures and tone stay as they were.
        if (article) done.push({ date, slug: old.slug, article: { ...old, ...article, slug: old.slug, tone: old.tone } });
      } catch (err) {
        say(`${ref}: ${String(err)}`);
      }
    }
  }),
);
say(`Total: $${total.toFixed(3)}`);
await writeFile(path.join(out, "articles.json"), JSON.stringify(done, null, 1));
await writeFile(path.join(out, "report.txt"), report.join("\n"));

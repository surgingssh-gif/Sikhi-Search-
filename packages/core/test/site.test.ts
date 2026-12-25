import { describe, expect, it } from "vitest";
import { HISTORY_EVENTS } from "../src/history/events";
import { angMeta, articleMeta, eventMeta, headTags, issueMeta, robotsTxt, shorten, sitemap, STATIC_PAGES, tabTitle, titleOfPath, withHead } from "../src/site";
import type { EditionArticle } from "../src";

const SHELL = `<head><meta name="robots" content="noindex, nofollow">
    <meta name="viewport" content="width=device-width" />
    <title>Sikhe</title></head>`;
const story = { slug: "a-story", headline: `Sikhs Win $1 "Test" Case & More`, dek: "What <happened>.", kicker: "Rights", photo: null, art: null } as unknown as EditionArticle;

describe("page titles and previews", () => {
  it("gives every fixed page and history event its own title and description", () => {
    const pages = [...STATIC_PAGES.filter((p) => !p.canonical), ...HISTORY_EVENTS.map(eventMeta), angMeta(1), angMeta(2)];
    expect(new Set(pages.map((p) => p.title)).size).toBe(pages.length);
    expect(new Set(pages.map((p) => p.description)).size).toBe(pages.length);
  });

  it("writes an article's tags into the HTML, escaped", () => {
    const html = withHead(SHELL, headTags(articleMeta("2026-12-24", "2026-12-24T11:06:52Z", story, "/data/editions/x.jpg")));
    expect(html).toContain("<title>Sikhs Win $1 &quot;Test&quot; Case &amp; More | Sikhe</title>");
    expect(html).toContain('<meta property="og:type" content="article">');
    expect(html).toContain('<meta property="og:image" content="https://sikhe.org/data/editions/x.jpg">');
    expect(html).toContain('<link rel="canonical" href="https://sikhe.org/issue/2026-12-24/a-story">');
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image">');
    expect(html).toContain("What &lt;happened&gt;.");
    expect(html).toContain("noindex");
  });

  it("replaces a page's tags rather than adding a second set", () => {
    const twice = withHead(withHead(SHELL, headTags(STATIC_PAGES[0]!)), headTags(STATIC_PAGES[1]!));
    expect(twice.match(/<title>/g)).toHaveLength(1);
    expect(twice.match(/og:title/g)).toHaveLength(1);
    expect(twice).toContain(STATIC_PAGES[1]!.title);
  });

  it("names the browser tab from the address, and leaves loaded pages to name themselves", () => {
    expect(titleOfPath("/week/")).toBe("This Week in Sikh News | Sikhe");
    expect(titleOfPath("/")).toBe("Sikhe: News of the Sikh Kaum");
    expect(titleOfPath("/ang/12")).toBe("Ang 12, Sri Guru Granth Sahib Ji | Sikhe");
    expect(titleOfPath("/issue/2026-12-24")).toBe(tabTitle(issueMeta({ date: "2026-12-24", articles: [] }).title));
    expect(titleOfPath("/issue/2026-12-24/a-story")).toBeNull();
  });

  it("keeps the site out of search engines until it is launched", () => {
    const page = STATIC_PAGES[0]!;
    const shell = SHELL.replace(/<meta name="robots"[^>]*>/, "");
    expect(withHead(shell, headTags(page))).toContain('content="noindex, nofollow"');
    expect(robotsTxt(false)).toMatch(/User-agent: \*\nDisallow: \/\n$/);
    expect(robotsTxt(false)).toMatch(/User-agent: Twitterbot\n[\s\S]*Allow: \//);
    const live = withHead(withHead(shell, headTags(page)), headTags(page, { launched: true }));
    expect(live).not.toContain("noindex");
    expect(robotsTxt(true)).not.toContain("Disallow");
    expect(robotsTxt(true)).toContain("Sitemap: https://sikhe.org/sitemap.xml");
  });

  it("never lists private pages, wrong addresses or forwarding ones", () => {
    const account = STATIC_PAGES.find((p) => p.path === "/account")!;
    expect(headTags(account, { launched: true })).toContain('content="noindex"');
    expect(headTags(STATIC_PAGES[0]!, { launched: true, address: false })).toContain("noindex");
    const map = sitemap(STATIC_PAGES);
    expect(map).toContain("<loc>https://sikhe.org/week</loc>");
    expect(map).not.toMatch(/account|admin|settings|gurbani/);
  });

  it("shortens at a word", () => {
    expect(shorten("one two three four", 12)).toBe("one two…");
  });
});

import { describe, expect, it } from "vitest";
import { credibilityOf, editorialScore } from "../src/magazine/edition";
import { GOVERNMENT_LINE, readerInterest } from "../src/magazine/rules";
import type { NewsItem } from "../src/news/news";

const now = Date.parse("2026-12-23T12:00:00Z");
const item = (over: Partial<NewsItem>) => ({ source: "CBC", interest: 2, relevance: 3, appeal: 2, publishedAt: "2026-12-23T06:00:00Z", ...over }) as NewsItem;

describe("news for Sikhs abroad", () => {
  it("never uses outlets that carry the Indian government's line", () => {
    for (const source of ["Khalsa Vox", "DD News", "ANI", "Organiser", "OpIndia"]) expect(credibilityOf({ source })).toBe(0);
    for (const source of ["Sikh Siyasat", "CBC", "The Tribune", "Al Jazeera", "Anita's Local Paper"]) expect(GOVERNMENT_LINE.test(source)).toBe(false);
    expect(credibilityOf({ source: "News18" })).toBeLessThan(credibilityOf({ source: "Yuba Net" }));
  });
  it("puts what readers want ahead of Panthic politics that is merely important", () => {
    const protest = item({ source: "Al Jazeera", interest: 3, relevance: 2 });
    const akali = item({ source: "The Tribune", interest: 0, relevance: 3, appeal: 3 });
    expect(editorialScore(protest, now)).toBeGreaterThan(editorialScore(akali, now));
  });
  it("guesses the interest of stories from older issues, and trusts a rating where there is one", () => {
    const guess = (headline: string, region: Parameters<typeof readerInterest>[0]["region"], kicker = "Rights") => readerInterest({ headline, kicker, region });
    expect(guess("Ninth Circuit Upholds Asylum Denial for Sikh Mann Party Member", "na")).toBe(3);
    expect(guess("Panthic Unity Efforts Multiply Ahead of Punjab 2027 Polls, Exposing Akali Rifts", "punjab", "Punjab")).toBeLessThan(1);
    expect(guess("Kartarpur Corridor Stays Shut as India Alleges Pakistani Plot Over Pilgrims", "diaspora")).toBeLessThan(1);
    expect(guess("Congress Passes Pray Safe Act to Help Gurdwaras", "na")).toBeGreaterThan(2);
    expect(readerInterest({ interest: 1, headline: "Khalistan referendum", kicker: "Khalistan", region: "na" })).toBe(1);
  });
});

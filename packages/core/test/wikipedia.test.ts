import { describe, expect, it, vi } from "vitest";
import { honourNames, parseSections, WikipediaClient } from "../src/history/wikipedia";

const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });

describe("parseSections", () => {
  it("splits an article into sections and drops the source lists", () => {
    const text = [
      "Baba Deep Singh was a Sikh martyr.",
      "",
      "== Early life ==",
      "He was born in 1682.",
      "",
      "== Legacy ==",
      "=== Memorials ===",
      "A gurdwara marks the place.",
      "== See also ==",
      "Sikh martyrs",
      "== References ==",
      "=== Notes ===",
      "1. A note.",
    ].join("\n");
    expect(parseSections(text)).toEqual([
      { heading: null, level: 1, paragraphs: ["Baba Deep Singh was a Sikh martyr."] },
      { heading: "Early life", level: 2, paragraphs: ["He was born in 1682."] },
      { heading: "Legacy", level: 2, paragraphs: [] },
      { heading: "Memorials", level: 3, paragraphs: ["A gurdwara marks the place."] },
    ]);
  });
});

describe("WikipediaClient", () => {
  it("adds 'sikh' to a search, identifies itself and keeps Wikipedia's order", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      json({
        query: {
          pages: [
            { title: "Battle of Saragarhi", index: 2, extract: "The Battle of Saragarhi was fought by 21 Sikh soldiers in 1897." },
            { title: "Saragarhi", index: 1, description: "Village", extract: "Saragarhi is a village in Kohat, where 21 Sikh soldiers held the fort.", thumbnail: { source: "https://img" } },
          ],
        },
      }),
    );
    const client = new WikipediaClient({ fetch });
    const results = await client.search("saragarhi");
    expect(results.map((r) => r.title)).toEqual(["Saragarhi", "Battle of Saragarhi"]);
    expect(results[0]).toMatchObject({ description: "Village", thumbnail: "https://img", url: "https://en.wikipedia.org/wiki/Saragarhi" });
    const [url, init] = fetch.mock.calls[0]!;
    expect(new URL(String(url)).searchParams.get("gsrsearch")).toBe("saragarhi sikh");
    expect((init?.headers as Record<string, string>)["user-agent"]).toMatch(/^Sikhe\//);
  });

  it("keeps only articles about Sikh things and about what was searched for", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      json({
        query: {
          pages: [
            { title: "History of Nigeria", index: 1, description: "Aspect of history", extract: "The history of Nigeria can be traced to settlers in the region." },
            { title: "Sikh Regiment", index: 2, extract: "The Sikh Regiment is an infantry regiment of the Indian Army." },
            { title: "Sikhism in Nigeria", index: 3, extract: "Sikhism in Nigeria is practised by a small community of Sikhs." },
            { title: "Angad", index: 4, description: "Topics referred to by the same term", extract: "Angad may refer to Guru Angad, a Sikh Guru." },
          ],
        },
      }),
    );
    const client = new WikipediaClient({ fetch });
    expect((await client.search("nigerian history")).map((r) => r.title)).toEqual(["Sikhism in Nigeria"]);
  });

  it("does not add 'sikh' twice, and caches", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () => json({ query: { pages: [] } }));
    const client = new WikipediaClient({ fetch });
    await client.search("Sikh Empire");
    await client.search("Sikh Empire");
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(new URL(String(fetch.mock.calls[0]![0])).searchParams.get("gsrsearch")).toBe("Sikh Empire");
  });

  it("returns summaries in the order asked, following redirects", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      json({ query: { redirects: [{ from: "Harmandir Sahib", to: "Golden Temple" }], pages: [{ title: "Golden Temple" }, { title: "Akal Takht" }, { title: "Nowhere", missing: true }] } }),
    );
    const client = new WikipediaClient({ fetch });
    expect((await client.summaries(["Akal Takht", "Harmandir Sahib", "Nowhere"])).map((s) => s.title)).toEqual(["Akal Takht", "Golden Temple"]);
  });

  it("returns null for a missing article", async () => {
    const client = new WikipediaClient({ fetch: async () => json({ query: { pages: [{ title: "Nope", missing: true }] } }) });
    expect(await client.article("Nope")).toBeNull();
  });
});

describe("honourNames", () => {
  it("names the Gurus in full, and leaves other people and places alone", () => {
    expect(honourNames("Angad was born in 1504. Angad's father met Nanak.")).toBe(
      "Guru Angad Dev Ji was born in 1504. Guru Angad Dev Ji's father met Guru Nanak Dev Ji.",
    );
    expect(honourNames("Hargobind built the Akal Takht; Guru Tegh Bahadur was martyred.")).toBe(
      "Guru Hargobind Sahib Ji built the Akal Takht; Guru Tegh Bahadur Sahib Ji was martyred.",
    );
    expect(honourNames("The Guru Granth Sahib is the scripture.")).toBe("Sri Guru Granth Sahib Ji is the scripture.");
    expect(honourNames("Guru Nanak Dev Ji taught.")).toBe("Guru Nanak Dev Ji taught.");
    for (const kept of ["Guru Nanak Dev University", "Nanak Singh wrote novels", "Air Marshal Arjan Singh", "Bhai Gobind Singh", "Sri Hargobindpur", "Nanakshahi"]) {
      expect(honourNames(kept)).toBe(kept);
    }
  });
});

describe("honourNames for other Sikh figures", () => {
  it("gives them the titles Sikhs use, and leaves other people with the same names alone", () => {
    expect(honourNames("Bhindranwale was killed in 1984; Sukha and Jinda were hanged in 1992.")).toBe(
      "Sant Jarnail Singh Bhindranwale was killed in 1984; Bhai Sukhdev Singh Sukha and Bhai Harjinder Singh Jinda were hanged in 1992.",
    );
    expect(honourNames("Deep Singh fought on. Mata Gujri and Mai Bhago. Ranjit Singh ruled Lahore.")).toBe(
      "Baba Deep Singh Ji fought on. Mata Gujri Ji and Mai Bhago Ji. Maharaja Ranjit Singh ruled Lahore.",
    );
    expect(honourNames("Baba Ajit Singh fell at Chamkaur.")).toBe("Sahibzada Baba Ajit Singh Ji fell at Chamkaur.");
    // Another man's surname, and plain "Jarnail Singh" only where the passage is about Sant Jarnail Singh Bhindranwale.
    expect(honourNames("Jarnail Singh Bhindranwale joined the Taksal, led by Gurbachan Singh Bhindranwale. Jarnail Singh was seventh of eight.")).toBe(
      "Sant Jarnail Singh Bhindranwale joined the Taksal, led by Gurbachan Singh Bhindranwale. Sant Jarnail Singh Bhindranwale was seventh of eight.",
    );
    expect(honourNames("Jarnail Singh, a journalist, threw a shoe.")).toBe("Jarnail Singh, a journalist, threw a shoe.");
    expect(honourNames("Shaheed Bhai Mani Singh")).toBe("Shaheed Bhai Mani Singh Ji");
    for (const kept of ["Sardar Ajit Singh", "Sant Fateh Singh", "Gautama Buddha", "Gurdas Maan", "Bhai Sukha Singh", "the Bhindranwale Tiger Force", "Ranjit Singh Dhillon"]) {
      expect(honourNames(kept)).toBe(kept);
    }
  });
});

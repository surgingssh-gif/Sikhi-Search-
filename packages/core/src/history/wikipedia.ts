import { balanced, sikhWording } from "../style";
export { sikhWording } from "../style";

/**
 * Sikh history from Wikipedia: search, article text and short summaries for
 * curated collections. Wikipedia text is CC BY-SA 4.0, so everything shown
 * carries the article's link and the licence.
 */

export interface WikiSummary {
  title: string;
  /** Wikipedia's one-line description, e.g. "Sikh military commander (1670–1716)". */
  description: string;
  /** The opening sentences, plain text. */
  extract: string;
  thumbnail: string | null;
  url: string;
}

export interface WikiSection {
  heading: string | null;
  /** 2 for a section, 3 for a subsection. */
  level: number;
  paragraphs: string[];
}

export interface WikiArticle {
  title: string;
  description: string;
  image: string | null;
  sections: WikiSection[];
  url: string;
  /** When the article was last edited, ISO. */
  lastEdited: string | null;
}

export interface WikiCollection {
  id: string;
  title: string;
  blurb: string;
  titles: string[];
}

/** Collections on the History tab. Titles are Wikipedia's canonical ones, checked against the live API. */
export const HISTORY_COLLECTIONS: WikiCollection[] = [
  {
    id: "gurus",
    title: "The Ten Gurus",
    blurb: "From Guru Nanak Dev Ji to Guru Gobind Singh Ji, and Sri Guru Granth Sahib Ji.",
    titles: [
      "Guru Nanak",
      "Guru Angad",
      "Guru Amar Das",
      "Guru Ram Das",
      "Guru Arjan",
      "Guru Hargobind",
      "Guru Har Rai",
      "Guru Har Krishan",
      "Guru Tegh Bahadur",
      "Guru Gobind Singh",
      "Guru Granth Sahib",
    ],
  },
  {
    id: "america",
    title: "Sikhs in North America",
    blurb: "From the first gurdwara in Stockton in 1912 to the first Asian American in Congress.",
    titles: [
      "Sikhism in the United States",
      "Gurdwara Sahib of Stockton",
      "Ghadar movement",
      "Bhagat Singh Thind",
      "Dalip Singh Saund",
      "Punjabi Mexican Americans",
      "Komagata Maru incident",
    ],
  },
  {
    id: "places",
    title: "Takhts and historic gurdwaras",
    blurb: "The five Takhts and the places where Sikh history happened.",
    titles: [
      "Golden Temple",
      "Akal Takht",
      "Takht Kesgarh Sahib",
      "Takht Sri Damdama Sahib",
      "Takht Sri Patna Sahib",
      "Hazur Sahib",
      "Gurdwara Janam Asthan",
      "Gurdwara Darbar Sahib Kartarpur",
      "Gurdwara Sis Ganj Sahib",
      "Gurdwara Hemkund Sahib",
      "Anandpur Sahib",
    ],
  },
  {
    id: "people",
    title: "Warriors, shaheeds and leaders",
    blurb: "The Sikhs who gave everything for the Panth, and those who led it.",
    titles: [
      "Mata Gujri",
      "Mai Bhago",
      "Bhai Mati Das",
      "Bhai Kanhaiya",
      "Banda Singh Bahadur",
      "Bhai Mani Singh",
      "Baba Deep Singh",
      "Jassa Singh Ahluwalia",
      "Ranjit Singh",
      "Hari Singh Nalwa",
      "Akali Phula Singh",
    ],
  },
  {
    id: "turning-points",
    title: "Turning points",
    blurb: "The moments that shaped the Panth, from the Khalsa to 1984.",
    titles: [
      "Khalsa",
      "Vaisakhi",
      "Battle of Chamkaur",
      "Vadda Ghallughara",
      "Sikh Confederacy",
      "Sikh Empire",
      "First Anglo-Sikh War",
      "Second Anglo-Sikh War",
      "Battle of Saragarhi",
      "Singh Sabha movement",
      "Akali movement",
      "Jallianwala Bagh massacre",
      "Partition of India",
      "Operation Blue Star",
      "1984 anti-Sikh riots",
    ],
  },
];

export const WIKIPEDIA_ATTRIBUTION = "Adapted from Wikipedia, the free encyclopedia, with the Gurus and other Sikh figures given their titles. Text available under CC BY-SA 4.0.";

/**
 * The Gurus by their full names. Wikipedia writes "Angad was born…" or
 * "Nanak's teachings"; Sikhe never calls a Guru by a bare first name. Each
 * name, with or without "Guru" before it, becomes the full form. Left alone:
 * a name followed by another capitalised word (Nanak Singh, Guru Nanak Dev
 * University, Gobind Singh Longowal), so other people and places keep theirs,
 * and a name after Bhai, Baba, Mata and the like.
 */
const GURU_NAMES: { names: string[]; full: string }[] = [
  { names: ["Nanak Dev", "Nanak"], full: "Guru Nanak Dev Ji" },
  { names: ["Angad Dev", "Angad"], full: "Guru Angad Dev Ji" },
  { names: ["Amar Das"], full: "Guru Amar Das Ji" },
  { names: ["Ram Das"], full: "Guru Ram Das Ji" },
  { names: ["Arjan Dev", "Arjun Dev", "Arjan"], full: "Guru Arjan Dev Ji" },
  { names: ["Hargobind", "Har Gobind"], full: "Guru Hargobind Sahib Ji" },
  { names: ["Har Rai"], full: "Guru Har Rai Sahib Ji" },
  { names: ["Har Krishan", "Harkrishan", "Har Kishan"], full: "Guru Har Krishan Sahib Ji" },
  { names: ["Tegh Bahadur", "Teg Bahadur"], full: "Guru Tegh Bahadur Sahib Ji" },
  { names: ["Gobind Singh"], full: "Guru Gobind Singh Ji" },
];

/** Titles before a name that mean someone other than the Guru. */
const NOT_THE_GURU = String.raw`(?<!\b(?:Bhai|Baba|Mata|Mai|Bibi|Sant|Raja|Maharaja|Sardar|Bhagat|Saint)\s)`;
/** Not followed by another capitalised word, which would make it a different name or a place. */
const ON_ITS_OWN = String.raw`(?!\s+[A-Z])`;

const GURU_PATTERNS = GURU_NAMES.map(({ names, full }) => ({
  re: new RegExp(`${NOT_THE_GURU}\\b(?:Sri\\s+)?(?:Guru\\s+)?(?:${names.join("|")})(?:\\s+Sahib)?(?:\\s+Ji)?\\b${ON_ITS_OWN}`, "g"),
  full,
}));
const GRANTH = new RegExp(`\\b(?:[Tt]he\\s+)?(?:Sri\\s+)?Guru\\s+Granth\\s+Sahib(?:\\s+Ji)?\\b${ON_ITS_OWN}`, "g");

/**
 * Other Sikh figures by the titles Sikhs give them: "Bhindranwale said…"
 * becomes "Sant Jarnail Singh Bhindranwale said…", "Jinda" becomes "Bhai
 * Harjinder Singh Jinda". A title already there (Sant, Bhai, Baba, Mata…) is
 * taken in and written the standard way. `titled` names are too common on
 * their own, so they're only changed after the title given (Baba Ajit Singh
 * is the Sahibzada; Sardar Ajit Singh and Sant Fateh Singh are other men).
 * A name straight after Singh, Kaur or Khalsa is part of someone else's
 * (Gurbachan Singh Bhindranwale led the Taksal before him). Shaheed, where
 * the text has it, is kept as it is.
 */
const PEOPLE: { names: string[]; full: string; titled?: string; within?: { names: string[]; when: RegExp } }[] = [
  {
    names: ["Jarnail Singh Khalsa Bhindranwale", "Jarnail Singh Bhindranwale", "Jarnail Singh Bhindrawale", "Bhindranwale", "Bhindrawale"],
    full: "Sant Jarnail Singh Bhindranwale",
    // Plain "Jarnail Singh" is him only in a passage about him; elsewhere it's often someone else.
    within: { names: ["Jarnail Singh"], when: /Jarnail Singh (?:Khalsa )?Bhindran?wale/ },
  },
  { names: ["Sukhdev Singh Sukha", "Sukha"], full: "Bhai Sukhdev Singh Sukha" },
  { names: ["Harjinder Singh Jinda", "Jinda"], full: "Bhai Harjinder Singh Jinda" },
  { names: ["Jaswant Singh Khalra", "Khalra"], full: "Bhai Jaswant Singh Khalra" },
  { names: ["Deep Singh"], full: "Baba Deep Singh Ji" },
  { names: ["Banda Singh Bahadur", "Banda Bahadur"], full: "Baba Banda Singh Bahadur" },
  { names: ["Buddha"], full: "Baba Buddha Ji", titled: "Baba|Bhai" },
  { names: ["Gurdit Singh"], full: "Baba Gurdit Singh", titled: "Baba" },
  { names: ["Ajit Singh"], full: "Sahibzada Baba Ajit Singh Ji", titled: "Sahibzada|Baba" },
  { names: ["Jujhar Singh"], full: "Sahibzada Baba Jujhar Singh Ji", titled: "Sahibzada|Baba" },
  { names: ["Zorawar Singh"], full: "Sahibzada Baba Zorawar Singh Ji", titled: "Sahibzada|Baba" },
  { names: ["Fateh Singh"], full: "Sahibzada Baba Fateh Singh Ji", titled: "Sahibzada|Baba" },
  { names: ["Mani Singh"], full: "Bhai Mani Singh Ji" },
  { names: ["Taru Singh"], full: "Bhai Taru Singh Ji" },
  { names: ["Mati Das"], full: "Bhai Mati Das Ji" },
  { names: ["Sati Das"], full: "Bhai Sati Das Ji" },
  { names: ["Dayala", "Dyala"], full: "Bhai Dyala Ji" },
  { names: ["Kanhaiya"], full: "Bhai Kanhaiya Ji", titled: "Bhai" },
  { names: ["Gurdas"], full: "Bhai Gurdas Ji" },
  { names: ["Mardana"], full: "Bhai Mardana Ji" },
  { names: ["Gujri", "Gujar Kaur"], full: "Mata Gujri Ji" },
  { names: ["Sahib Kaur", "Sahib Devan"], full: "Mata Sahib Kaur Ji" },
  { names: ["Sundari"], full: "Mata Sundari Ji", titled: "Mata" },
  { names: ["Khivi"], full: "Mata Khivi Ji" },
  { names: ["Nanaki"], full: "Bebe Nanaki Ji" },
  { names: ["Bhago", "Bhag Kaur"], full: "Mai Bhago Ji" },
  { names: ["Ranjit Singh"], full: "Maharaja Ranjit Singh" },
  { names: ["Hari Singh Nalwa", "Nalwa"], full: "Sardar Hari Singh Nalwa" },
  { names: ["Phula Singh"], full: "Akali Phula Singh" },
  { names: ["Jassa Singh Ahluwalia"], full: "Sardar Jassa Singh Ahluwalia" },
  { names: ["Jassa Singh Ramgarhia"], full: "Sardar Jassa Singh Ramgarhia" },
];

/** Not straight after Singh, Kaur or Khalsa, which would make it part of another person's name. */
const NOT_ANOTHERS = String.raw`(?<!\b(?:Singh|Kaur|Khalsa)\s)`;

/** Titles that may already stand before a name. */
const TITLES = String.raw`(?:(?:Sant|Bhai|Baba|Mata|Mai|Bebe|Bibi|Sardar|Maharaja|Sahibzada|Akali)\s+)`;

const personPattern = (names: string[], titled?: string) =>
  new RegExp(`${NOT_ANOTHERS}\\b${titled ? `(?:(?:${titled})\\s+)+` : `${TITLES}*`}(?:${names.join("|")})(?:\\s+Ji)?\\b${ON_ITS_OWN}`, "g");

const PEOPLE_PATTERNS = PEOPLE.map(({ names, full, titled, within }) => ({
  re: personPattern(names, titled),
  full,
  within: within && { re: personPattern(within.names), when: within.when },
}));

/** The Gurus, Sri Guru Granth Sahib Ji and other Sikh figures, each with the titles Sikhs give them. */
export function honourNames(text: string): string {
  let out = text;
  for (const { re, full } of GURU_PATTERNS) out = out.replace(re, full);
  out = out.replace(GRANTH, "Sri Guru Granth Sahib Ji");
  for (const { re, full, within } of PEOPLE_PATTERNS) {
    if (within && within.when.test(out)) out = out.replace(within.re, full);
    out = out.replace(re, full);
  }
  return out;
}

/** Words that show an article is about Sikhs, Sikhi or the Sikh homeland. */
const SIKH_WORDS = /\b(sikh\w*|sikhi|sikhism|guru|gurus|khalsa|gurdwara\w*|gurudwara\w*|panth\w*|akali\w*|akal takht|takht|amritsar|anandpur|nankana|kartarpur|punjab\w*|singh|kaur|nihang\w*|misl\w*|gurmukhi|gurbani|vaisakhi|baisakhi|ghadar|khalistan\w*)\b/i;

/**
 * Whether a search result is Sikh history. Wikipedia's search finds any
 * article that mentions Sikhs once, so the article itself (its title, its
 * one-line description or its opening) has to be about Sikh things.
 */
export function isSikhTopic(p: { title: string; description?: string; extract?: string }): boolean {
  return SIKH_WORDS.test(`${p.title} ${p.description ?? ""} ${p.extract ?? ""}`);
}

/** Words too common to show what a search is about. */
const FILLER = new Set(["the", "and", "for", "with", "from", "about", "history", "historical", "sikh", "sikhs", "sikhism", "sikhi", "who", "what", "when", "where", "was", "were", "how", "why"]);

/**
 * Whether an article is about what was searched for: one of the query's
 * words (or its stem, so "Nigerian" finds "Nigeria") is in its title,
 * description or opening. Wikipedia pads a search with articles that only
 * match "sikh"; this drops them, so "pizza" finds nothing.
 */
export function matchesQuery(query: string, p: { title: string; description?: string; extract?: string }): boolean {
  const words = query.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 3 && !FILLER.has(w));
  if (!words.length) return true;
  const text = `${p.title} ${p.description ?? ""} ${p.extract ?? ""}`.toLowerCase();
  return words.some((w) => text.includes(w.slice(0, Math.max(4, w.length - 2))));
}

/** The first `n` sentences of a passage. */
function sentences(text: string, n: number): string {
  const parts = text.split(/(?<=[.!?])\s+(?=[A-Z"'(])/);
  return parts.slice(0, n).join(" ");
}

/** Sections of an article that are lists of sources and links, not history. */
const SKIP_SECTIONS = /^(see also|references|notes|footnotes|citations|sources|bibliography|further reading|external links|gallery|works cited|explanatory notes|literature)$/i;

/** Plain-text article as TextExtracts gives it ("== Heading ==" lines), cut into sections. */
export function parseSections(text: string): WikiSection[] {
  const sections: WikiSection[] = [{ heading: null, level: 1, paragraphs: [] }];
  for (const line of text.split("\n")) {
    const heading = line.match(/^(={2,6})\s*(.+?)\s*\1\s*$/);
    if (heading) {
      sections.push({ heading: heading[2]!, level: heading[1]!.length, paragraphs: [] });
      continue;
    }
    const t = line.trim();
    if (t) sections[sections.length - 1]!.paragraphs.push(t);
  }
  // Drop source lists, and everything nested under them.
  const out: WikiSection[] = [];
  let skipping = 0;
  for (const s of sections) {
    if (skipping && s.level > skipping) continue;
    skipping = 0;
    if (s.heading && SKIP_SECTIONS.test(s.heading)) {
      skipping = s.level;
      continue;
    }
    out.push(s);
  }
  // Keep headings with no text of their own when a subsection follows.
  return out.filter((s, i) => s.paragraphs.length > 0 || (out[i + 1] && out[i + 1]!.level > s.level));
}

const articleUrl = (title: string) => `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`;

interface RawPage {
  title: string;
  missing?: boolean;
  index?: number;
  description?: string;
  extract?: string;
  thumbnail?: { source: string };
  original?: { source: string };
  touched?: string;
}

interface RawQuery {
  query?: { pages?: RawPage[]; redirects?: { from: string; to: string }[] };
}

function toSummary(p: RawPage): WikiSummary {
  return {
    title: p.title,
    description: honourNames(sikhWording(balanced(p.description ?? ""))),
    extract: honourNames(sikhWording(sentences(p.extract ?? "", 2))),
    thumbnail: p.thumbnail?.source ?? null,
    url: articleUrl(p.title),
  };
}

export interface WikipediaClientOptions {
  fetch?: typeof globalThis.fetch;
  /** Wikipedia asks every client to identify itself. */
  userAgent?: string;
  cacheTtlMs?: number;
  maxCacheEntries?: number;
}

export class WikipediaError extends Error {}

export class WikipediaClient {
  private readonly fetchImpl: typeof globalThis.fetch;
  private readonly userAgent: string;
  private readonly ttl: number;
  private readonly maxEntries: number;
  private readonly cache = new Map<string, { expires: number; value: unknown }>();

  constructor(options: WikipediaClientOptions = {}) {
    // Bound, because a browser refuses fetch called as a method of another object.
    this.fetchImpl = options.fetch ?? globalThis.fetch.bind(globalThis);
    this.userAgent = options.userAgent ?? "Sikhe/0.1 (Sikh news, Gurbani and history app)";
    this.ttl = options.cacheTtlMs ?? 24 * 60 * 60 * 1000;
    this.maxEntries = options.maxCacheEntries ?? 500;
  }

  /**
   * Sikh history articles matching a query. "Sikh" is added to the search
   * unless the query already names the faith, so "Saragarhi" or "Stockton"
   * find the Sikh side of things. Only articles about Sikh things are kept
   * (see isSikhTopic), and only those about what was asked (see matchesQuery), so
   * "Nigerian history" finds Sikhs in Nigeria or nothing.
   */
  async search(query: string, limit = 20): Promise<WikiSummary[]> {
    const q = query.trim();
    if (!q) return [];
    const term = /\bsikh/i.test(q) ? q : `${q} sikh`;
    const data = await this.get<RawQuery>({
      generator: "search",
      gsrsearch: term,
      gsrlimit: String(limit),
      prop: "pageimages|description|extracts",
      // The whole opening, to judge whether the article is about Sikh things; it's cut to two sentences after.
      exintro: "1",
      explaintext: "1",
      exlimit: String(limit),
      piprop: "thumbnail",
      pithumbsize: "240",
    });
    return (data.query?.pages ?? [])
      // Wikipedia's lists of other pages with the same name aren't history.
      .filter((p) => !p.missing && p.description !== "Topics referred to by the same term" && isSikhTopic(p) && matchesQuery(q, p))
      .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
      .map(toSummary);
  }

  /** Short summaries of up to 50 articles, in the order asked for. Missing titles are left out. */
  async summaries(titles: string[]): Promise<WikiSummary[]> {
    if (!titles.length) return [];
    const data = await this.get<RawQuery>({
      titles: titles.slice(0, 50).join("|"),
      redirects: "1",
      prop: "pageimages|description|extracts",
      exintro: "1",
      explaintext: "1",
      exsentences: "2",
      exlimit: "50",
      piprop: "thumbnail",
      pithumbsize: "240",
    });
    const redirects = new Map((data.query?.redirects ?? []).map((r) => [r.from, r.to]));
    const byTitle = new Map((data.query?.pages ?? []).filter((p) => !p.missing).map((p) => [p.title, p]));
    return titles.map((t) => byTitle.get(redirects.get(t) ?? t)).filter((p) => p !== undefined).map(toSummary);
  }

  /** A whole article as plain text in sections, or null if there is no such article. */
  async article(title: string): Promise<WikiArticle | null> {
    const data = await this.get<RawQuery>({
      titles: title,
      redirects: "1",
      prop: "extracts|pageimages|description|info",
      explaintext: "1",
      exsectionformat: "wiki",
      piprop: "original|thumbnail",
      pithumbsize: "1000",
    });
    const page = data.query?.pages?.[0];
    if (!page || page.missing) return null;
    return {
      title: page.title,
      description: honourNames(sikhWording(balanced(page.description ?? ""))),
      image: page.thumbnail?.source ?? page.original?.source ?? null,
      sections: parseSections(honourNames(sikhWording(page.extract ?? ""))),
      url: articleUrl(page.title),
      lastEdited: page.touched ?? null,
    };
  }

  private async get<T>(params: Record<string, string>): Promise<T> {
    // origin=* lets a browser call Wikipedia directly, without credentials.
    const search = new URLSearchParams({ action: "query", format: "json", formatversion: "2", origin: "*", ...params });
    const url = `https://en.wikipedia.org/w/api.php?${search}`;
    const hit = this.cache.get(url);
    if (hit && hit.expires > Date.now()) return hit.value as T;
    let res: Response;
    try {
      res = await this.fetchImpl(url, { headers: { "user-agent": this.userAgent, "api-user-agent": this.userAgent } });
    } catch (err) {
      throw new WikipediaError(`Wikipedia could not be reached: ${(err as Error).message}`);
    }
    if (!res.ok) throw new WikipediaError(`Wikipedia returned ${res.status}`);
    const value = (await res.json()) as T;
    this.cache.set(url, { expires: Date.now() + this.ttl, value });
    if (this.cache.size > this.maxEntries) this.cache.delete(this.cache.keys().next().value!);
    return value;
  }
}

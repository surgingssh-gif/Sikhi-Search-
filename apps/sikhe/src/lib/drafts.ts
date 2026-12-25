/** The words of a draft that an editor can change, wherever they sit in it. */
export interface DraftField {
  path: (string | number)[];
  label: string;
  text: string;
}

export interface DraftRow {
  id: number;
  kind: "article" | "brief" | "week" | "topic";
  issue_date: string;
  slug: string;
  position: number;
  // The payload is the article, brief, week or ongoing story as the site would print it.
  payload: any; // eslint-disable-line @typescript-eslint/no-explicit-any
  flags: string[];
  status: "pending" | "approved" | "rejected";
  edited: boolean;
  created_at: string;
  decided_at: string | null;
}

export function draftFields({ kind, payload: p }: Pick<DraftRow, "kind" | "payload">): DraftField[] {
  const f = (label: string, text: unknown, ...path: (string | number)[]): DraftField[] => (typeof text === "string" ? [{ label, text, path }] : []);
  if (kind === "article")
    return [
      ...f("Section", p.kicker, "kicker"),
      ...f("Place", p.place, "place"),
      ...f("Headline", p.headline, "headline"),
      ...f("Short headline", p.banner, "banner"),
      ...f("Summary", p.dek, "dek"),
      ...(p.keyPoints ?? []).flatMap((k: string, n: number) => f(`Key point ${n + 1}`, k, "keyPoints", n)),
      ...p.paragraphs.flatMap((x: { text: string; subhead?: string | null }, n: number) => [...f(`Heading above paragraph ${n + 1}`, x.subhead, "paragraphs", n, "subhead"), ...f(`Paragraph ${n + 1}`, x.text, "paragraphs", n, "text")]),
      ...f("Pull quote", p.pullQuote, "pullQuote"),
    ];
  if (kind === "brief") return [...f("Section", p.kicker, "kicker"), ...f("Headline", p.headline, "headline"), ...f("Text", p.text, "text")];
  if (kind === "week")
    return [
      ...(p.briefing ?? []).flatMap((b: { text: string }, n: number) => f(`Briefing sentence ${n + 1}`, b.text, "briefing", n, "text")),
      ...p.stories.flatMap((s: { why: string | null; slug: string }, n: number) => f(`Why story ${n + 1} matters (${s.slug.replace(/-/g, " ")})`, s.why, "stories", n, "why")),
    ];
  return [...f("Where it stands", p.now, "now"), ...f("What's next", p.next, "next"), ...p.updates.slice(0, 2).flatMap((u: { text: string; date: string }, n: number) => f(`Update, ${u.date}`, u.text, "updates", n, "text"))];
}

/** The draft with these fields' words in place. A paragraph left empty is taken out. */
export function withFields<T>(payload: T, fields: DraftField[]): T {
  const next = JSON.parse(JSON.stringify(payload));
  for (const { path, text } of fields) {
    const at = path.slice(0, -1).reduce((o, k) => o[k], next);
    at[path.at(-1)!] = text.trim();
  }
  if (Array.isArray(next.paragraphs)) next.paragraphs = next.paragraphs.filter((p: { text: string }) => p.text).map((p: { subhead?: string | null }) => ({ ...p, subhead: p.subhead || null }));
  if (Array.isArray(next.keyPoints)) next.keyPoints = next.keyPoints.filter(Boolean);
  for (const k of ["place", "pullQuote", "banner"]) if (next[k] === "") next[k] = null;
  return next;
}

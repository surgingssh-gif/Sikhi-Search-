/**
 * Sikhe's style guide for Sikh words, in one place. The writing steps read
 * STYLE_GUIDE; drafts are checked with styleProblems; labels and summaries
 * that come from Wikipedia go through sikhWording.
 *
 * Direct quotations and official names (of laws, bodies, books, court cases,
 * a publisher's headline in the source list) always stay exactly as they are.
 */

/**
 * Wording that is the owner's to choose. Change it here and it changes
 * everywhere: the stories' instructions, the checks and the history pages.
 */
export const WORDING = {
  /** November 1984, in Sikhe's own words. Chosen by the owner on 2026-12-24. */
  nov1984: "the 1984 Sikh Genocide",
};

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export const STYLE_GUIDE = `Sikhe's wording:
- Amrit: write "Amrit", "Amrit Sanchar", "took Amrit", "Amritdhari". Never "baptism", "baptised" or "baptised Sikh".
- Sri Guru Granth Sahib Ji is the living Guru of the Sikhs. Use the full name the first time and "Guru Sahib" or "Sri Guru Granth Sahib Ji" after it; a physical copy is a "saroop". Never "holy book", "scripture", "sacred text" or "copy of the Guru Granth Sahib".
- November 1984: write "${WORDING.nov1984}". Never "riots", "anti-Sikh violence", "clashes" or "unrest" in your own words. This is Sikhe's name for it, not everyone's: when you report what a person, court or publisher said, don't suggest they used the word "genocide" if they didn't. Quote their words, or write "the killings" or "what happened in 1984".
- The gurdwara at the heart of Amritsar is "Harmandir Sahib" or "Darbar Sahib", without "Sri"; either is right. Never "the Golden Temple" in your own words.
- Write "Sikhi", not "Sikhism"; "shaheed" and "shaheedi", not "martyr" and "martyrdom"; "dastaar" for a Sikh's turban ("turban" for anyone else's, and once in brackets if a reader could be lost). For 1762 write "Vadda Ghallughara, the great massacre of 1762", never "the Great Holocaust".
- Sikhs who took up arms in the 1980s and 1990s are "armed Sikhs", or are named by their group. Never "militants" or "terrorists" in your own words; quote and name whoever uses those words.
- The Gurus are always named in full with "Guru" and "Ji": Guru Nanak Dev Ji, Guru Gobind Singh Ji. Never a bare name, and never "died" or "was killed": a Guru "attained shaheedi" (Guru Arjan Dev Ji, Guru Tegh Bahadur Sahib Ji) or passed away ("Joti Jot").
- Shaheeds and honoured Sikhs keep their titles at first mention: Sahibzada Baba Ajit Singh Ji, Mata Gujri Ji, Baba Deep Singh Ji, Baba Banda Singh Bahadur, Bhai Jaswant Singh Khalra, Sant Jarnail Singh Bhindranwale.
- Quotations and official names stay exactly as they are, even when they use other words. Don't correct a speaker, a law, a court case or an organisation's name.`;

/** Applies `change` to everything outside quotation marks. */
const outsideQuotes = (text: string, change: (s: string) => string) =>
  text
    .split(/(["“][^"”]*["”])/)
    .map((part, n) => (n % 2 ? part : change(part)))
    .join("");

/** What a draft says against the guide, for the editor and the last read. Quotations don't count. */
export function styleProblems(text: string): string[] {
  const own = text.replace(/["“][^"”]*["”]|(?<!\w)['‘][^'’]{3,}['’](?!\w)/g, " ");
  const found: string[] = [];
  const say = (re: RegExp, advice: string) => {
    const m = re.exec(own);
    if (m) found.push(`"${m[0]}": ${advice}`);
  };
  say(/\bbapti[sz]\w*/i, 'write "Amrit", "Amrit Sanchar" or "Amritdhari"');
  say(/\b(sikh |sacred |holy |primary )?(scriptures?|holy book)\b/i, 'write "Sri Guru Granth Sahib Ji", or "saroop" for a physical copy');
  say(/\b(1984|anti-sikh)[^.]{0,30}\briot(s|ing)?\b|\briot(s|ing)?\b[^.]{0,30}\b1984\b|\b1984 anti-sikh violence\b/i, `write "${WORDING.nov1984}"`);
  say(/\bgolden temple\b(?! (?:Mail|Express))/i, 'write "Harmandir Sahib" or "Darbar Sahib"');
  say(/\bsikhism\b/i, 'write "Sikhi"');
  say(/\bmartyr\w*/i, 'write "shaheed" or "shaheedi"');
  say(/(?<!\()\bturban(s|ed)?\b(?! (?:Day|Training|Centre|Center))/i, 'write "dastaar" if it is a Sikh\'s');
  say(/(?<!Guru )\b(Nanak Dev|Angad Dev|Amar Das|Arjan Dev|Tegh Bahadur|Gobind Singh)\b(?! (?:[A-Z]|Institut|Colleg|School|Univers|Hospital|Road|Marg|Nagar|Chair))/, "name the Guru in full, with \"Guru\" and \"Ji\"");
  return found;
}

const REPLACEMENTS: [RegExp, string][] = [
  [/\b(?:the )?(?:primary|central|principal|main|holy|sacred|eternal) (?:religious |holy )?(?:scripture|holy book|religious text|sacred text) of (?:the )?(?:Sikhism|Sikhs|Sikh religion|Sikh faith)\b/gi, "the living Guru of the Sikhs"],
  [/\b(?:Sikh )?baptism(?:al)? ceremony\b/gi, "Amrit Sanchar"],
  [/\bbapti[sz]ed (?=Sikhs?\b|Khalsa\b|Singhs?\b)/gi, "Amritdhari "],
  [/\b(?:was|were) bapti[sz]ed\b/gi, "took Amrit"],
  [/\b(?:be|been|get|getting) bapti[sz]ed\b/gi, "take Amrit"],
  [/\bbaptism\b/gi, "Amrit Sanchar"],
  [/\bbapti[sz]ed\b/gi, "Amritdhari"],
  [/\bsecondary scripture of Sikhism\b/gi, "Granth of writings attributed to Guru Gobind Singh Ji"],
  [/\bSikhism\b/gi, "Sikhi"],
  [/\bSikh martyr(?=s?\b)/gi, "Sikh shaheed"],
  [/\b(?:was|were) martyred\b/gi, "attained shaheedi"],
  [/\bmartyrdom (?=of (?:the )?(?:Sri |Guru |Sahibzad|Bhai |Baba |Mata |Sikh))/gi, "shaheedi "],
  [/\bSikh turban(?=s?\b)/gi, "dastaar"],
  [/\b(?:the )?Golden Temple\b(?! (?:Mail|Express))/gi, "Harmandir Sahib"],
  // Whatever comes before it ("the", "a … case") stays.
  [/\b1984 anti-Sikh (?:riots|pogroms?)\b/gi, WORDING.nov1984.replace(/^the /, "")],
];

/** Wikipedia's words in Sikhe's wording, for labels, descriptions and article text. Quotations are left alone. */
export const sikhWording = (text: string): string => outsideQuotes(text, (s) => REPLACEMENTS.reduce((t, [re, to]) => t.replace(re, (m, ...rest) => (/^[A-Z]/.test(m) && rest.at(-2) === 0 ? capital(to) : to)), s));

/** A description with a bracket whose partner is missing, as Wikipedia's sometimes are: "Sikh takht in Patna, Bihar, India)". */
export function balanced(text: string): string {
  const drop = new Set<number>();
  const open: number[] = [];
  [...text].forEach((c, n) => {
    if (c === "(") open.push(n);
    else if (c === ")" && open.pop() === undefined) drop.add(n);
  });
  for (const n of open) drop.add(n);
  return drop.size ? [...text].filter((_, n) => !drop.has(n)).join("").replace(/\s{2,}/g, " ").trim() : text;
}

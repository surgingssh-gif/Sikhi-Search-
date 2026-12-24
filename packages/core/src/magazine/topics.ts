/**
 * Ongoing stories: a few cases Sikhs follow for years, each with where it
 * stands, what is next and how it got here. The background below was
 * researched by hand from the reports it lists; the topic desk
 * (topic-desk.ts) adds to it when something new happens. No other
 * dependencies, so the app can use it without the model clients.
 */

export interface TopicSource {
  outlet: string;
  title: string;
  url: string;
}

export interface TopicUpdate {
  /** When it happened: YYYY-MM-DD, or YYYY-MM or YYYY when that is all we know. */
  date: string;
  text: string;
  sources: TopicSource[];
  /** Our own story on it. */
  article?: { date: string; slug: string };
}

export interface Topic {
  id: string;
  name: string;
  /** Where it stands now, in two or three sentences. */
  now: string;
  next: string;
  /** Newest first. */
  updates: TopicUpdate[];
  /** When a reader was last given something new, as a timestamp. */
  changed: string;
  /** The last issue day the desk looked for news of it, YYYY-MM-DD. */
  checked: string;
}

export interface TopicBase extends Topic {
  /** News searches that find it. */
  searches: string[];
  /** What a headline or summary about it says. */
  match: RegExp;
}

const src = (outlet: string, title: string, url: string): TopicSource => ({ outlet, title, url });

const GLOBE_CHARGES = src("The Globe and Mail", "Bishnoi gang leader charged in connection with slaying of Nijjar", "https://www.theglobeandmail.com/canada/article-authorities-charge-dozens-in-transnational-organized-crime-probe/");
const GLOBE_THEORY = src("The Globe and Mail", "Ottawa declines to say if working theory in Nijjar killing investigation still faults Indian government", "https://www.theglobeandmail.com/politics/article-nijjar-killing-investigation-indian-government-working-theory-ottawa/");
const HT_TRIAL = src("Hindustan Times", "Nijjar murder trial could begin in 2028: Canada prosecution service", "https://www.hindustantimes.com/world-news/nijjar-murder-trial-could-begin-in-2028-canada-prosecution-service-101783413433087.html");
const CTV_FOURTH = src("CTV News", "4th Indian national arrested, charged with murder of Hardeep Singh Nijjar", "https://bc.ctvnews.ca/4th-indian-national-arrested-charged-with-murder-of-hardeep-singh-nijjar-1.6883555");
const AJ_PLEA = src("Al Jazeera", "Indian national admits role in plot to assassinate US Sikh leader", "https://www.aljazeera.com/news/2026/2/14/indian-national-admits-role-in-us-sikh-leaders-assassination-plot");
const AJ_YADAV = src("Al Jazeera", "Who is Vikash Yadav, Indian agent accused by US in Sikh assassination plot?", "https://www.aljazeera.com/news/2024/10/18/who-is-vikash-yadav-indian-agent-accused-by-us-in-sikh-assassination-plot");
const AJ_SENTENCE = src("Al Jazeera", "Indian man sentenced to 19 years in US Sikh separatist assassination plot", "https://www.aljazeera.com/news/2026/11/20/indian-man-sentenced-to-19-years-in-us-sikh-separatist-assassination-plot");
const KUMAR = src("India TV News", "Sajjan Kumar dies at 80: Timeline of his involvement and convictions", "https://www.indiatvnews.com/news/india/sajjan-kumar-dies-at-80-timeline-of-his-inolvement-and-convictions-in-1984-anti-sikh-riots-cases-2026-08-20-1051930");
const BBC_21 = src("BBC", "What to know about the Supreme Court decision on Quebec's secularism bill", "https://www.bbc.com/news/articles/c78j8vk3r50o");
const FBI_STORY = { date: "2026-12-04", slug: "fbi-names-vikash-yadav-as-indian-cabinet-secretariat-employe" };
const TYTLER_STORY = { date: "2026-12-23", slug: "tytler-1984-trial-adjourned-to-january-14-as-witness-seeks-v" };

/** When the background below was last checked by hand. A later date here replaces what the desk has written since. */
const AS_OF = "2026-12-23";
const base = (t: Omit<TopicBase, "changed" | "checked">): TopicBase => ({ ...t, changed: `${AS_OF}T12:00:00.000Z`, checked: AS_OF });

export const TOPIC_BASES: TopicBase[] = [
  base({
    id: "nijjar",
    name: "The killing of Bhai Hardeep Singh Nijjar",
    searches: ["Hardeep Singh Nijjar", "Nijjar murder trial accused"],
    match: /hardeep (singh )?nijjar|nijjar('s)? (case|killing|murder|assassination|trial)/i,
    now: "Four men are in custody in Canada, charged with first-degree murder. In July the US also charged Lawrence Bishnoi, a gang leader jailed in India, with ordering the killing. India denies any role, and no court has ruled on who was behind it.",
    next: "No trial date is set. British Columbia's prosecution service said in July that pre-trial hearings are scheduled into early 2028.",
    updates: [
      { date: "2026-09-28", text: "The FBI puts Goldy Brar, charged alongside Bishnoi, on its Ten Most Wanted list with a reward of up to $1 million.", sources: [src("Global News", "FBI issues $1M reward for man accused in Hardeep Singh Nijjar assassination", "https://globalnews.ca/news/12076043/hardeep-singh-nijjar-goldy-brar-fbi/")] },
      { date: "2026-07-07", text: "US prosecutors charge Lawrence Bishnoi and Goldy Brar, alleging they ordered the assassination. The indictment is silent on whether Indian government agents were behind it, and an RCMP deputy commissioner says nothing in that investigation points to India.", sources: [GLOBE_CHARGES, GLOBE_THEORY] },
      { date: "2026-02", text: "Ottawa asks the Federal Court to keep some evidence out of the trial, citing national security. The World Sikh Organization says that would be a denial of justice.", sources: [src("Global News", "Canada wants to withhold ‘sensitive’ information from trial over Sikh leader's killing", "https://globalnews.ca/news/11671912/canada-sensitive-national-security-information-nijjar-trial-india/")] },
      { date: "2024-10", text: "Canada expels India's high commissioner and five other Indian diplomats.", sources: [GLOBE_THEORY] },
      { date: "2024-05", text: "Police charge four Indian nationals, Karan Brar, Kamalpreet Singh, Karanpreet Singh and Amandeep Singh, with first-degree murder and conspiracy.", sources: [CTV_FOURTH, HT_TRIAL] },
      { date: "2023-09", text: "Prime Minister Justin Trudeau tells Parliament there are “credible allegations” linking the killing to the Indian government. India denies it.", sources: [CTV_FOURTH] },
      { date: "2023-06-18", text: "Bhai Hardeep Singh Nijjar is shot dead outside Guru Nanak Sikh Gurdwara in Surrey, British Columbia.", sources: [CTV_FOURTH] },
    ],
  }),
  base({
    id: "pannun",
    name: "The plot to kill Gurpatwant Singh Pannun",
    searches: ["Pannun plot Vikash Yadav", "Gurpatwant Singh Pannun court"],
    match: /pannun|nikhil gupta|vikash yadav/i,
    now: "Nikhil Gupta was sentenced in November to 235 months in a US prison. Vikash Yadav, the former Indian intelligence officer accused of directing the plot, is charged but not in US custody. India denies any involvement.",
    next: "Yadav would have to be arrested or extradited before he could face trial in the US.",
    updates: [
      { date: "2026-12-02", text: "The FBI says Yadav was employed by the Indian government's Cabinet Secretariat and allegedly directed the plot.", sources: [], article: FBI_STORY },
      { date: "2026-11-20", text: "A judge in New York sentences Gupta to 235 months, more than 19 years. Pannun, in court, calls him “just a foot soldier”.", sources: [AJ_SENTENCE], article: { date: "2026-11-21", slug: "nikhil-gupta-sentenced-to-19-years-in-plot-to-kill-sikh-lead" } },
      { date: "2026-02-13", text: "Gupta pleads guilty to murder-for-hire and two conspiracy charges.", sources: [AJ_PLEA] },
      { date: "2024-10-17", text: "The US unseals charges against Yadav, saying he worked for RAW, India's foreign intelligence agency. India says he is no longer a government employee.", sources: [AJ_YADAV] },
      { date: "2024-06", text: "Gupta is extradited to the US from the Czech Republic.", sources: [], article: FBI_STORY },
      { date: "2023-06", text: "Gupta is arrested in Prague. The hitman he thought he had hired was working with US agents.", sources: [AJ_PLEA] },
    ],
  }),
  base({
    id: "1984",
    name: "Justice for 1984",
    searches: ["1984 Sikh case Tytler", "1984 anti-Sikh court verdict"],
    match: /\b1984\b|tytler|sajjan kumar/i,
    now: "Congress leader Jagdish Tytler is on trial in Delhi for murder over the killing of three Sikhs at Gurdwara Pul Bangash. He has pleaded not guilty. Former Congress MP Sajjan Kumar, convicted in two other cases, died in August while serving life sentences.",
    next: "The Tytler trial returns to court on January 14. The judge will consider letting a witness in San Francisco testify by video.",
    updates: [
      { date: "2026-12", text: "The Tytler trial is adjourned as a San Francisco witness asks to testify by video, citing security.", sources: [], article: TYTLER_STORY },
      { date: "2026-08-20", text: "Sajjan Kumar dies in Delhi at 80, while serving life sentences.", sources: [KUMAR] },
      { date: "2026-01-22", text: "A Delhi court acquits Kumar in a third case, over violence in Janakpuri. H.S. Phoolka, who has fought for the victims for decades, says the order will be challenged.", sources: [src("The Wire", "Delhi Court Acquits Former Congress MP Sajjan Kumar in 1984 Janakpuri Anti-Sikh Riots Case", "https://m.thewire.in/article/law/delhi-court-acquits-former-congress-mp-sajjan-kumar-in-1984-janakpuri-anti-sikh-riots-case")] },
      { date: "2025-07", text: "Harpal Kaur Bedi tells the court she saw Tytler near the gurdwara, urging a mob to loot and kill Sikhs.", sources: [], article: TYTLER_STORY },
      { date: "2025-02-25", text: "Kumar is sentenced to life for the murders of Jaswant Singh and his son Tarundeep Singh.", sources: [KUMAR] },
      { date: "2024-09-13", text: "A Delhi court charges Tytler with murder and other offences. He pleads not guilty.", sources: [src("The Tribune", "1984 riots: Delhi court frames murder charge against Jagdish Tytler", "https://www.tribuneindia.com/news/india/1984-riots-delhi-court-frames-murder-charge-against-jagdish-tytler"), src("The New Indian Express", "Tytler moves HC challenging trial court charges", "https://www.newindianexpress.com/india/2024/Sep/30/1984-anti-sikhs-riots-tytler-moves-hc-challenging-trial-court-charges")] },
      { date: "2018-12-17", text: "The Delhi High Court overturns Kumar's acquittal and jails him for life over the killing of five Sikhs in Palam Colony.", sources: [KUMAR] },
      { date: "1984-11", text: "Mobs attack Sikhs in Delhi and across India after Indira Gandhi's assassination. More than 3,000 Sikhs are reported killed.", sources: [src("The Indian Express", "How one woman's search for another led to murder charge against Jagdish Tytler", "https://indianexpress.com/article/cities/delhi/1984-anti-sikh-riots-murder-charge-jagdish-tytler-9557366/")] },
    ],
  }),
  base({
    id: "bill-21",
    name: "Bill 21 and the dastaar in Quebec",
    searches: ["Bill 21 Quebec Sikh", "Quebec religious symbols ban students"],
    match: /bill 21\b|quebec.{0,40}(religious symbols|secularism|turban|dastaar)/i,
    now: "The law stands. It bars teachers, police officers and judges in Quebec from wearing religious symbols, including the dastaar, at work. Canada's Supreme Court ruled in November that Quebec validly used the notwithstanding clause to override Charter rights.",
    next: "Quebec's new government wants to extend the ban to elementary school students. The World Sikh Organization says it will keep fighting.",
    updates: [
      { date: "2026-11", text: "Quebec's Parti Québécois government says it plans to extend the ban to elementary school students. The World Sikh Organization's Mehramat Kaur urges Ottawa to annul the law if it does.", sources: [src("Yahoo News Canada", "Muslim and Sikh groups vow to keep fighting Quebec's ban on wearing religious symbols at work", "https://ca.news.yahoo.com/muslim-sikh-groups-vow-keep-151931003.html")] },
      { date: "2026-11-27", text: "The Supreme Court of Canada upholds the law, apart from its rule on face coverings for members of Quebec's legislature.", sources: [BBC_21, src("Supreme Court of Canada", "Case in Brief: English Montreal School Board v. Quebec", "https://www.scc-csc.ca/judgments-jugements/cb/2026/41231/")], article: { date: "2026-12-02", slug: "after-canada-s-supreme-court-upholds-bill-21-sikhs-prepare-f" } },
      { date: "2026-03", text: "The Supreme Court hears four days of arguments on the law.", sources: [BBC_21] },
      { date: "2019", text: "Quebec passes Bill 21. Amrit Kaur, who later challenges it with the World Sikh Organization, finishes her teacher training the day it is adopted.", sources: [BBC_21], article: { date: "2026-12-02", slug: "after-canada-s-supreme-court-upholds-bill-21-sikhs-prepare-f" } },
    ],
  }),
];

/** What readers see before the desk's first run. */
export const baseTopic = ({ id, name, now, next, updates, changed, checked }: TopicBase): Topic => ({ id, name, now, next, updates, changed, checked });

/** The topic an article belongs to, if its headline or summary is about one. */
export function topicOf(article: { headline: string; dek: string }): TopicBase | null {
  return TOPIC_BASES.find((t) => t.match.test(article.headline)) ?? TOPIC_BASES.find((t) => t.match.test(article.dek)) ?? null;
}

const MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** "June 18, 2023", "May 2024" or "2019", as precise as the date is. */
export function topicDay(date: string): string {
  const [y, m, d] = date.split("-");
  return m ? `${MONTH[Number(m) - 1]} ${d ? `${Number(d)}, ` : ""}${y}` : y!;
}

/**
 * Sorting the paper's stories for the Punjab and Diaspora pages: which page a
 * story belongs on, where a diaspora story happened, and what a Punjab story
 * is about. Read from the headline, the reporting and the places the
 * publishers gave, never from guesses about the people involved. A story that
 * names no place we know goes on neither page.
 */

export const DIASPORA_REGIONS = [
  { key: "us", label: "United States" },
  { key: "canada", label: "Canada" },
  { key: "uk", label: "United Kingdom" },
  { key: "anz", label: "Australia & New Zealand" },
  { key: "europe", label: "Europe" },
  { key: "asia", label: "Asia" },
  { key: "world", label: "Rest of the world" },
] as const;
export type DiasporaRegion = (typeof DIASPORA_REGIONS)[number]["key"];

const REGION_PATTERNS: [DiasporaRegion, RegExp][] = [
  ["canada", /\b(canada|canadian|ontario|toronto|brampton|mississauga|caledon|surrey|abbotsford|vancouver|british columbia|b\.c\.|bc federation|royal columbian|alberta|calgary|edmonton|winnipeg|manitoba|saskatchewan|windsor|ottawa|montreal|quebec|nova scotia|halifax|carney|rcmp|world sikh organi[sz]ation)\b/gi],
  ["us", /\b(united states|usa|america|american|california|new york|new jersey|washington|texas|dallas|indiana|indianapolis|connecticut|norwich mayor|yuba city|fresno|sacramento|stockton|bakersfield|san francisco|seattle|michigan|ohio|illinois|chicago|virginia|maryland|massachusetts|wisconsin|milwaukee|oak creek|pennsylvania|florida|miami|georgia|arizona|nevada|oregon|colorado|trump|mamdani|white house|fbi|cdl|ninth circuit|sikh coalition|saldef)\b|\bU\.S\./gi],
  ["uk", /\b(united kingdom|uk|britain|british(?! columbia)|england|london|westminster|birmingham|leicester|leicestershire|wolverhampton|slough|southall|hayes|hounslow|ilford|gravesend|luton|grays|coventry|bedworth|leeds|bradford|manchester|derby|nottingham|warwickshire|scotland|glasgow|edinburgh|(?<!south )wales|cardiff|northern ireland|home office)\b/gi],
  ["anz", /\b(australia|australian|melbourne|sydney|brisbane|perth|adelaide|geelong|woolgoolga|queensland|victorian labor|new south wales|nsw|new zealand|auckland|christchurch)\b/gi],
  ["europe", /\b(europe|european|italy|italian|germany|german|france|french|belgium|netherlands|dutch|norway|sweden|denmark|austria|switzerland|swiss|spain|portugal|ireland|greece|poland)\b/gi],
  ["asia", /\b(malaysia|singapore|hong kong|thailand|bangkok|philippines|manila|indonesia|japan|china|dubai|uae|qatar|saudi|kuwait|oman|afghanistan|afghan|kabul|pakistan|pakistani|lahore|nankana|kartarpur|gujranwala|quetta|peshawar)\b/gi],
  ["world", /\b(kenya|nairobi|uganda|tanzania|south africa|africa|fiji|argentina|brazil|mexico|caribbean|trinidad)\b/gi],
];

/** Punjab itself, and the Panth's institutions seated there. */
const PUNJAB = /\b(punjab|punjabi university|amritsar|ludhiana|jalandhar|patiala|bathinda|mohali|chandigarh|hoshiarpur|gurdaspur|pathankot|ferozepur|firozpur|moga|sangrur|faridkot|muktsar|kapurthala|tarn taran|fazilka|barnala|mansa|rupnagar|ropar|nawanshahr|sbs nagar|fatehgarh sahib|anandpur sahib|talwandi sabo|malerkotla|batala|phagwara|jaito|bargari|akal takht|sgpc|jathedar|akali|akalis|chief khalsa diwan|waris punjab de|punar surjit|bluestar|blue star|beadbi|bandi singhs?|rajoana|amritpal singh|panthic unity|panthic issues)\b/gi;
/** The rest of India, and its national bodies. */
const INDIA = /\b(india's|delhi|haryana|hsgmc|dsgmc|himachal|uttarakhand|rajasthan|gujarat|visnagar|kashmir|jammu|j&k|j-k|mumbai|maharashtra|nanded|hazur sahib|patna|kanpur|dhubri|assam|wayanad|kerala|bihar|uttar pradesh|lok sabha|nhrc|national human rights commission|nia|cbi|rss|rahul gandhi|priyanka gandhi|tytler|pul bangash|1984 (?:anti-sikh|families|riots|killings)|national investigation agency)\b/gi;

export type Desk = "punjab" | "india" | "diaspora";
/** What the sorting reads: a headline, the reporting under it, and the places the publishers gave. */
export interface DeskStory {
  headline: string;
  body?: string;
  places?: (string | null | undefined)[];
}

const count = (re: RegExp, text: string) => (text.match(re) ?? []).length;
// "US" in capitals only, so the word "us" doesn't count.
const regionCount = (region: DiasporaRegion, re: RegExp, text: string) => count(re, text) + (region === "us" ? count(/\bUS\b/g, text) : 0);

/** The region a text names most; the first in the list wins a tie. */
function topRegion(text: string): { region: DiasporaRegion; n: number } | null {
  let best: { region: DiasporaRegion; n: number } | null = null;
  for (const [region, re] of REGION_PATTERNS) {
    const n = regionCount(region, re, text);
    if (n > (best?.n ?? 0)) best = { region, n };
  }
  return best;
}
const abroadCount = (text: string) => REGION_PATTERNS.reduce((sum, [region, re]) => sum + regionCount(region, re, text), 0);
/** Punjab or elsewhere in India. In a headline one mention of Punjab is enough; in the reporting, Punjab must be named as often as the rest. */
const homeOf = (text: string, headline = false): { desk: "punjab" | "india"; n: number } | null => {
  const punjab = count(PUNJAB, text);
  const india = count(INDIA, text);
  const least = headline ? 1 : india;
  return punjab + india === 0 ? null : { desk: punjab >= least ? "punjab" : "india", n: punjab + india };
};

/** Akal Takht or the SGPC acting is news from Amritsar, wherever the decision lands. */
const SEATED_IN_AMRITSAR = /^(the )?(akal takht|sgpc)\b/i;

/**
 * Which page a story belongs on. The headline decides where it can; a story
 * abroad that also names Punjab or India is a diaspora story. When the
 * headline names no place, whatever the reporting names most does.
 */
export function deskOf(story: DeskStory): Desk | null {
  if (SEATED_IN_AMRITSAR.test(story.headline)) return "punjab";
  if (topRegion(story.headline)) return "diaspora";
  const home = homeOf(story.headline, true);
  if (home) return home.desk;
  const text = `${(story.places ?? []).filter(Boolean).join(" . ")} . ${story.body ?? ""}`;
  const near = homeOf(text);
  const far = abroadCount(text);
  if (far > (near?.n ?? 0)) return "diaspora";
  return near?.desk ?? null;
}

/** Where a diaspora story happened: the headline first, then what the reporting and its places name most. */
export function diasporaRegionOf(story: DeskStory): DiasporaRegion | null {
  return (topRegion(story.headline) ?? topRegion(`${(story.places ?? []).filter(Boolean).join(" . ")} . ${story.body ?? ""}`))?.region ?? null;
}

export const PUNJAB_TOPICS = [
  { key: "politics", label: "Politics & governance" },
  { key: "institutions", label: "Sikh institutions" },
  { key: "justice", label: "Justice & safety" },
  { key: "agriculture", label: "Farming & water" },
  { key: "culture", label: "Culture & heritage" },
  { key: "education", label: "Education & youth" },
  { key: "economy", label: "Economy" },
  { key: "society", label: "Society" },
  { key: "regional", label: "Around Punjab" },
] as const;
export type PunjabTopic = (typeof PUNJAB_TOPICS)[number]["key"];

const TOPIC_PATTERNS: [PunjabTopic, RegExp][] = [
  ["institutions", /\b(sgpc|akal takht|jathedar|takht|dsgmc|hsgmc|gurdwara committee|gurdwara management|panthic|hukamnama|darbar sahib|golden temple|gurdwara)\b/i],
  ["agriculture", /\b(farmers?|farming|farm|crops?|seeds?|paddy|wheat|sugarcane|stubble|msp|mandis?|kisan|kmm|skm|agricultur\w*|groundwater|canal|irrigation|sutlej|beas|ravi|water dispute|syl)\b/i],
  ["justice", /\b(1984|bluestar|blue star|nia|cbi|terror\w*|kcf|grenades?|blasts?|police|courts?|jail|arrest\w*|shot|killed|murder|attack\w*|disappearances?|sacrilege)\b/i],
  ["politics", /\b(akalis?|shiromani akali dal|sad|bjp|aap|congress|bsp|elections?|polls?|by-?election|assembly|vidhan sabha|mlas?|mps?|cabinet|chief minister|governor|minister|morcha|alliance|government|governance|lok sabha|parliament|politics)\b/i],
  ["economy", /\b(econom\w*|jobs?|unemployment|industry|industrial|investment|budget|debt|loans?|trade|business|exports?|imports?|prices?|inflation|wages?|startups?)\b/i],
  ["education", /\b(schools?|universit\w*|college|students?|education|exams?|teachers?|scholarships?|literacy|punjabi university|athlete|sport\w*|games|t20|quiz|kabaddi|hockey)\b/i],
  ["culture", /\b(heritage|cultur\w*|music|film|cinema|literature|poet\w*|books?|festival|history|historic|museum|arts?|language|gurmukhi|punjabi language|magazine)\b/i],
  ["society", /\b(drugs?|addiction|health|hospital|women|youth|migration|emigration|rights|caste|dalit|crime|protest|villages?|villagers?|panchayat|trees?)\b/i],
];

/** What a Punjab story is about: the headline first, then the reporting. */
export function punjabTopicOf(kicker: string, headline: string, body = ""): PunjabTopic {
  const k = kicker.toLowerCase();
  if (/\b(akal takht|sgpc|jathedar)\b/i.test(headline) && !/\b(books?|universit\w*)\b/i.test(headline)) return "institutions";
  if (/heritage|history|culture|arts?|music|literature|celebration/.test(k)) return "culture";
  if (/education|youth/.test(k)) return "education";
  for (const text of [headline, body]) for (const [topic, re] of TOPIC_PATTERNS) if (re.test(text)) return topic;
  return "regional";
}

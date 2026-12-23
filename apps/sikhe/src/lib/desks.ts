/**
 * Filing the paper's stories for the Punjab and Diaspora pages: where a story
 * happened, and what a Punjab story is about.
 *
 * A story needs real evidence of its place to be filed: the headline counts
 * most, then the summary and opening, and the publisher's own place tag
 * least, since it often names where someone was born. One with no evidence
 * is filed nowhere, rather than under Punjab by default.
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

export const PUNJAB_TOPICS = [
  { key: "politics", label: "Politics & governance" },
  { key: "institutions", label: "Sikh institutions" },
  { key: "society", label: "Justice & society" },
  { key: "agriculture", label: "Agriculture" },
  { key: "economy", label: "Economy" },
  { key: "education", label: "Education & youth" },
  { key: "culture", label: "Culture & heritage" },
  { key: "regional", label: "Around Punjab" },
  { key: "india", label: "Elsewhere in India" },
] as const;
export type PunjabTopic = (typeof PUNJAB_TOPICS)[number]["key"];

type Place = DiasporaRegion | "punjab" | "india";

const PLACES: [Place, RegExp][] = [
  ["canada", /\b(canada|canada's|canadians?|ontario|toronto|brampton|mississauga|caledon|surrey|abbotsford|vancouver|british columbia|b\.c\.|bc federation|royal columbian|alberta|calgary|edmonton|winnipeg|manitoba|saskatchewan|windsor|ottawa|montreal|quebec|nova scotia|halifax|carney|rcmp)\b/gi],
  ["us", /\b(united states|u\.s\.|usa|americans?|california|san francisco|new york|nyc|queens|times square|nassau|new jersey|washington|texas|dallas|houston|indiana|indianapolis|connecticut|norwich|yuba city|fresno|sacramento|stockton|granite bay|bakersfield|seattle|michigan|ohio|illinois|chicago|virginia|henrico|maryland|massachusetts|wisconsin|oak creek|milwaukee|palermo|pennsylvania|florida|miami|georgia's|arizona|glendale|nevada|oregon|colorado|mamdani|white house|fbi|ninth circuit|us congress|u\.s\. house|senate|senator|sikh coalition|sikhs for justice|deportation orders|truckers?|napa)\b/gi],
  ["uk", /\b(united kingdom|uk|britain|british|england|english channel|london|westminster|birmingham|leicester|luton|grays|wolverhampton|slough|southall|hayes|elm park|hounslow|ilford|gravesend|coventry|bedworth|leeds|bradford|manchester|nottingham|warwickshire|scotland|glasgow|edinburgh|cardiff|northern ireland|home office|union jack|network of sikh organisations|henry nowak|kiran kaur)\b/gi],
  ["anz", /\b(australia|australian|australia's|melbourne|sydney|brisbane|perth|adelaide|geelong|glenwood|woolgoolga|victorian|queensland|new south wales|nsw|new zealand|auckland|wellington|christchurch)\b/gi],
  ["europe", /\b(europe|european|italy|italian|germany|german|france|french|belgium|netherlands|dutch|norway|sweden|denmark|austria|switzerland|swiss|spain|portugal|greece|poland)\b/gi],
  ["asia", /\b(malaysia|singapore|bukit brown|hong kong|thailand|bangkok|philippines|manila|indonesia|japan|dubai|uae|qatar|saudi|kuwait|oman|afghanistan|kabul|pakistan|pakistan's|pakistani|lahore|quetta|nankana|wagah|kartarpur|peshawar)\b/gi],
  ["world", /\b(kenya|nairobi|uganda|tanzania|south africa|fiji|argentina|argentina's|brazil|mexico|trinidad)\b/gi],
  // Punjab before the rest of India: when a story is as much about both, it runs with Punjab.
  ["punjab", /\b(punjab|punjab's|amritsar|ludhiana|jalandhar|patiala|bathinda|mohali|chandigarh|gurdaspur|hoshiarpur|mahilpur|moga|barnala|sangrur|mansa|phagwara|ropar|rupnagar|faridkot|jaito|ferozepur|tarn taran|kapurthala|anandpur|damdama sahib|talwandi sabo|sbs nagar|gwaddi|akal takht|sgpc|shiromani|akali|waris punjab|punar surjit|sad|panthic|sacrilege law|darbar sahib|golden temple|chief khalsa diwan|dhami|rajoana|bhagwant mann|amritpal singh|nihang)\b/gi],
  ["india", /\b(delhi|new delhi|delhi's|dsgmc|gujarat|haryana|hsgmc|himachal|uttarakhand|kashmir|jammu|j&k|j-k|rajasthan|mumbai|maharashtra|nanded|assam|dhubri|kerala|wayanad|bihar|patna|uttar pradesh|kanpur|lucknow|tamil|hyderabad|pul bangash|tytler|nhrc|supreme court of india)\b/gi],
];

/** What filing a story looks at. */
export interface Filing {
  kicker: string;
  headline: string;
  /** The summary and opening. */
  text: string;
  /** Where the publishers' reports are tagged. */
  places: string[];
}

const hits = (re: RegExp, text: string) => new Set((text.match(re) ?? []).map((m) => m.toLowerCase())).size;
// The state across the border shares the name.
const plain = (s: string) => s.replace(/pakistan(['’]s)? punjab/gi, "Pakistan").replace(/punjab[- ]origin/gi, "").replace(/Punjab, Pakistan/gi, "Pakistan");

/** Where a story happened, or null when nothing in it says. */
export function placeOfStory({ headline, text, places }: Filing): Place | null {
  const head = plain(headline);
  const body = plain(text);
  let best: Place | null = null;
  let most = 0;
  for (const [place, re] of PLACES) {
    // "US" in capitals only, so the word "us" doesn't count.
    const us = (s: string) => (place === "us" && /\bUS\b/.test(s) ? 1 : 0);
    const score = (hits(re, head) + us(head)) * 4 + Math.min(3, hits(re, body) + us(body)) * 1.5 + (places.some((p) => hits(re, p)) ? 1 : 0);
    if (score > most) [best, most] = [place, score];
  }
  return best;
}

const TOPICS: [PunjabTopic, RegExp][] = [
  ["institutions", /\b(sgpc|akal takht|jathedar|takht|gurdwara|gurdwaras|chief khalsa diwan|panj pyare|hukamnama|darbar sahib|golden temple|sacrilege|nishan sahib)\b/gi],
  ["politics", /\b(akali|SAD|BJP|AAP|congress|BSP|elections?|polls|by-?election|assembly|vidhan sabha|MLAs?|MPs?|cabinet|chief minister|governor|alliance|front|waris punjab de|panthic|lok sabha|parliament|sukhbir|punar surjit)\b/gi],
  ["agriculture", /\b(farmers?|farming|farm|fish farming|crops?|paddy|wheat|sugarcane|seeds?|stubble|msp|mandis?|kisan|SKM|KMM|agricultur\w*|groundwater|tubewell|irrigation|water dispute)\b/gi],
  ["economy", /\b(economy|economic|unemployment|industry|industrial|investment|budget|debt|exports?|imports?|inflation|wages?|startups?|registries)\b/gi],
  ["education", /\b(schools?|schooling|universit\w*|colleges?|students?|education\w*|exams?|teachers?|scholarships?|youth|sports?|athlete|karate|T20|quiz|agniveer)\b/gi],
  ["culture", /\b(heritage|cultur\w*|music|film|biopic|cinema|literature|poets?|books?|festival|museum|language|gurmukhi|magazine|kabaddi|prakash purab|maharaja ranjit singh|mosques?)\b/gi],
  ["society", /\b(drugs?|addiction|health|hospital|migration|police|DGP|courts?|arrest\w*|jail|blast|terror\w*|grenades?|shot|murder|1984|disappearances|NHRC|human rights|caste|dalit|crime|attack|injured|survivor|compensation)\b/gi],
];

/** What a Punjab story is about: the headline first, then its opening. */
export function topicOfStory({ kicker, headline, text }: Filing): PunjabTopic {
  const k = kicker.toLowerCase();
  let best: PunjabTopic = "regional";
  let most = 0;
  for (const [topic, re] of TOPICS) {
    const hint =
      (topic === "culture" && /heritage|history|culture|art|music|literature/.test(k)) ||
      (topic === "education" && /education|youth/.test(k)) ||
      (topic === "society" && /justice|rights/.test(k)) ||
      (topic === "institutions" && /akal takht/.test(k));
    const score = hits(re, headline) * 3 + Math.min(3, hits(re, text)) + (hint ? 1.5 : 0);
    if (score > most) [best, most] = [topic, score];
  }
  return best;
}

/** The page and category a story belongs in, or null for one that can't be placed. */
export function fileStory(story: Filing): { page: "diaspora"; filter: DiasporaRegion } | { page: "punjab"; filter: PunjabTopic } | null {
  const place = placeOfStory(story);
  if (!place) return null;
  if (place === "india") return { page: "punjab", filter: "india" };
  if (place === "punjab") return { page: "punjab", filter: topicOfStory(story) };
  return { page: "diaspora", filter: place };
}

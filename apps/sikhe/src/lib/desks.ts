/**
 * Sorting the paper's stories for the Punjab and Diaspora pages: where a
 * diaspora story happened, and what a Punjab story is about. Read from the
 * places the publishers gave and the headline, never from guesses about the
 * people involved.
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
  ["canada", /\b(canada|canadian|ontario|toronto|brampton|mississauga|caledon|surrey|delta|abbotsford|vancouver|british columbia|b\.c\.|alberta|calgary|edmonton|winnipeg|manitoba|saskatchewan|regina|windsor|ottawa|montreal|quebec|nova scotia|halifax|carney|rcmp)\b/i],
  ["us", /\b(united states|u\.s\.|usa|america|american|california|new york|new jersey|washington|texas|indiana|indianapolis|connecticut|yuba city|fresno|sacramento|stockton|bakersfield|seattle|michigan|ohio|illinois|chicago|virginia|maryland|massachusetts|wisconsin|oak creek|pennsylvania|florida|miami|georgia|arizona|nevada|oregon|colorado|trump|white house|fbi|cdl)\b/i],
  ["uk", /\b(united kingdom|uk|britain|british|england|english|london|westminster|birmingham|leicester|wolverhampton|slough|southall|hayes|hounslow|ilford|gravesend|coventry|bedworth|leeds|bradford|manchester|derby|nottingham|warwickshire|scotland|glasgow|edinburgh|wales|cardiff|northern ireland)\b/i],
  ["anz", /\b(australia|australian|melbourne|sydney|brisbane|perth|adelaide|victoria|queensland|new south wales|new zealand|auckland|wellington|christchurch)\b/i],
  ["europe", /\b(europe|european|italy|italian|germany|german|france|french|belgium|netherlands|dutch|norway|sweden|denmark|austria|switzerland|swiss|spain|portugal|ireland|greece|poland)\b/i],
  ["asia", /\b(malaysia|singapore|hong kong|thailand|bangkok|philippines|manila|indonesia|japan|china|dubai|uae|qatar|saudi|kuwait|oman|afghanistan|afghan|kabul|pakistan|lahore|nankana|kartarpur|peshawar)\b/i],
  ["world", /\b(kenya|nairobi|uganda|tanzania|south africa|africa|fiji|argentina|brazil|mexico|caribbean|trinidad)\b/i],
];

/** Where a diaspora story happened, or null for a story in India. */
export function diasporaRegionOf(text: string): DiasporaRegion | null {
  // "US" in capitals only, so the word "us" doesn't count.
  for (const [region, re] of REGION_PATTERNS) if (re.test(text) || (region === "us" && /\bUS\b/.test(text))) return region;
  return null;
}

export const PUNJAB_TOPICS = [
  { key: "politics", label: "Politics & governance" },
  { key: "agriculture", label: "Agriculture" },
  { key: "economy", label: "Economy" },
  { key: "education", label: "Education" },
  { key: "society", label: "Society" },
  { key: "institutions", label: "Sikh institutions" },
  { key: "culture", label: "Culture & heritage" },
  { key: "regional", label: "Regional" },
] as const;
export type PunjabTopic = (typeof PUNJAB_TOPICS)[number]["key"];

const TOPIC_PATTERNS: [PunjabTopic, RegExp][] = [
  ["institutions", /\b(sgpc|akal takht|jathedar|takht|dsgmc|gurdwara committee|gurdwara management|panth|panthic|hukamnama|darbar sahib|golden temple|gurdwara)\b/i],
  ["agriculture", /\b(farmers?|farming|farm|crops?|paddy|wheat|stubble|msp|mandis?|kisan|agricultur\w*|groundwater|canal|irrigation|sutlej|beas|ravi|water dispute|syl)\b/i],
  ["politics", /\b(akali|shiromani akali dal|sad|bjp|aap|congress|bsp|elections?|polls?|by-?election|assembly|vidhan sabha|mlas?|mps?|cabinet|chief minister|governor|minister|morcha|alliance|government|governance|lok sabha|parliament)\b/i],
  ["economy", /\b(econom\w*|jobs?|unemployment|industry|industrial|investment|budget|debt|loans?|trade|business|exports?|imports?|prices?|inflation|wages?|startups?)\b/i],
  ["education", /\b(schools?|universit\w*|college|students?|education|exams?|teachers?|scholarships?|literacy|punjabi university)\b/i],
  ["culture", /\b(heritage|cultur\w*|music|film|cinema|literature|poet\w*|books?|festival|history|historic|museum|arts?|language|gurmukhi|punjabi language|magazine|sport\w*|kabaddi|hockey)\b/i],
  ["society", /\b(drugs?|addiction|health|hospital|women|youth|migration|emigration|police|courts?|rights|caste|dalit|crime|protest|villages?|panchayat)\b/i],
];

/** What a Punjab story is about. */
export function punjabTopicOf(kicker: string, text: string): PunjabTopic {
  const k = kicker.toLowerCase();
  if (/heritage|history|culture|arts?|music|literature|celebration/.test(k)) return "culture";
  if (/education|youth/.test(k)) return "education";
  for (const [topic, re] of TOPIC_PATTERNS) if (re.test(text)) return topic;
  return "regional";
}

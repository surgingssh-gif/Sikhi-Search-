/**
 * History events that the SGPC calendar also marks as a day. The two dates
 * often differ: the event has one date in history, while the day the Panth
 * remembers it is set by the Jantri. Sikhe goes by the SGPC's day everywhere
 * and gives the other as the historical date.
 */
import { JANTRI_YEARS } from "./jantri-data";

/** History event id → the Jantri observance that remembers it. */
export const OBSERVED_AS: Record<string, string> = {
  "guru-nanak-born": "parkash-guru-nanak",
  "guru-nanak-jyoti-jot": "joti-jot-guru-nanak",
  "guru-angad-born": "parkash-guru-angad",
  "guru-amar-das-born": "parkash-guru-amardas",
  "guru-ram-das-born": "parkash-guru-ramdas",
  "guru-arjan-born": "parkash-guru-arjan",
  "guru-arjan-shaheedi": "shaheedi-guru-arjan",
  "adi-granth-installed": "pehla-parkash-guru-granth-sahib",
  "guru-hargobind-born": "parkash-guru-hargobind",
  "guru-har-rai-born": "parkash-guru-har-rai",
  "guru-har-krishan-born": "parkash-guru-harkrishan",
  "guru-har-krishan-jyoti-jot": "joti-jot-guru-harkrishan",
  "guru-tegh-bahadur-born": "parkash-guru-tegh-bahadur",
  "guru-tegh-bahadur-shaheedi": "shaheedi-guru-tegh-bahadur",
  "guru-gobind-singh-born": "parkash-guru-gobind-singh",
  "guru-gobind-singh-jyoti-jot": "joti-jot-guru-gobind-singh",
  "khalsa-1699": "khalsa-sajna-divas",
  "battle-of-chamkaur": "shaheedi-vadde-sahibzade",
  "chhote-sahibzade": "shaheedi-chhote-sahibzade",
  "chappar-chiri": "sirhind-fatih",
  "banda-singh-shaheedi": "shaheedi-banda-singh-bahadur",
  "baba-deep-singh": "shaheedi-baba-deep-singh",
  "vadda-ghallughara": "vadda-ghallughara",
  "saka-nankana-sahib": "saka-nankana-sahib",
  "delhi-fateh-1783": "baghel-singh-dilli-fatih",
  "ranjit-singh-death": "barsi-maharaja-ranjit-singh",
  "akal-takht-1984": "shaheedi-jarnail-singh-amrik-singh",
  "sgpc-founded": "sthapna-gurdwara-prabandhak-committee",
  "akali-dal-founded": "sthapna-akali-dal",
  "punjab-reorganised": "punjabi-suba-divas",
  "bhagat-singh": "shaheedi-bhagat-singh",
  "udham-singh": "shaheedi-udham-singh",
  "kartar-singh-sarabha": "shaheedi-kartar-singh-sarabha",
  "longowal-killed": "shaheedi-longowal",
};

const DAY = 86_400_000;
const utc = (d: string) => Date.parse(`${d}T00:00:00Z`);

/**
 * The day the SGPC calendar marks an event in the year of `anniversary`
 * (its historical month and day in some year), or null if it doesn't mark it
 * or that year isn't printed. Lunar days wander, some across New Year, so it
 * is the first printed day from two months before the anniversary.
 */
export function observedOn(eventId: string, anniversary: string): string | null {
  const id = OBSERVED_AS[eventId];
  if (!id) return null;
  const from = utc(anniversary) - 60 * DAY;
  const days = JANTRI_YEARS.flatMap((y) => (y.events[id] ? [y.events[id].date] : [])).sort();
  return days.find((d) => utc(d) >= from && utc(d) < from + 365 * DAY) ?? null;
}

/** The history event an observance remembers, by event id. */
export const eventOf = (observanceId: string): string | null => Object.keys(OBSERVED_AS).find((id) => OBSERVED_AS[id] === observanceId) ?? null;

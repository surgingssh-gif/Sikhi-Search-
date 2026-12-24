/**
 * Classical Sikh paintings for the days in the Sikh calendar: miniatures,
 * murals and frescoes from Wikimedia Commons, matched by who or what the day
 * marks. Days with no painting of their own get Darbar Sahib.
 */
import type { CalendarEvent } from "./api";

const ART: [RegExp, string][] = [
  [/chhote sahibzade|mata gujri/i, "Painting of Mata Gujri, Sahibzada Zorawar Singh, and Sahibzada Fateh Singh, after the Anandpur battle, reach Sirhind, where the princes, Zorawar Singh and Fateh Singh, were executed by immurement, circa 19th century.jpg"],
  [/vadde sahibzade|chamkaur/i, "Detail of Sahibzada Ajit Singh and Sahibzada Jujhar Singh from a mural depicting Guru Gobind Singh and his four sons (the Sahibzadas) located within Takht Hazur Sahib.jpg"],
  [/sahibzade/i, "Mural of Guru Gobind Singh with his four sons, the Sahibzadas.jpg"],
  [/tegh bahadur/i, "Contemporary painting of Guru Tegh Bahadur by Ahsan, ca.1667–68 (detail).jpg"],
  [/gobind singh/i, "Painting of Guru Gobind Singh, found within the Anandpuri Hazuri Bir codex of the Dasam Granth, ca.1690's–1700's (detail).jpg"],
  [/har ?krishan/i, "Raja Jai Singh paying homage to Guru Har Krishan (Mahal the Eighth) (cropped).jpg"],
  [/har ?rai/i, "Guru Har Rai, Guler-Basohli painting.jpg"],
  [/har ?gobind/i, "Contemporary painting of the sixth Sikh guru, Guru Hargobind. Provincial Mughal school, Deccan, mid-17th century.jpg"],
  [/arjan/i, "Guru Arjan.jpg"],
  [/guru ram ?das/i, "Guru Ram Das miniature painting.jpg"],
  [/amar ?das/i, "18th century painting of Guru Amar Das.jpg"],
  [/angad/i, "Guru Angad miniature painting.jpg"],
  [/nanak/i, "Mural painting of Guru Nanak from Gurdwara Baba Atal Rai.jpg"],
  [/banda singh/i, "Possible depiction of Banda Singh Bahadur from an illustrated folio of ‘Tawarikh-i Jahandar Shah’, Awadh or Lucknow, ca.1770.jpg"],
  [/deep singh/i, "Baba Deep Singh fresco from Gurdwara Baba Atal, Amritsar.jpg"],
];

export const DARBAR_SAHIB = "Painting of Maharaja Ranjit Singh at the Darbar Sahib, by August Schoefft, ca.1840's–1855 after a sketch made by Schoefft in Amritsar in 1841 (post-varnish removal).jpg";

/** The painting's file on Wikimedia Commons, served at about the given width. */
export function commonsUrl(file: string, width = 480): string {
  return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file.replace(/ /g, "_"))}?width=${width}`;
}

/** A classical painting for the day. */
export function calendarArt(event: CalendarEvent, width = 480): string {
  const file = ART.find(([re]) => re.test(event.en))?.[1] ?? DARBAR_SAHIB;
  return commonsUrl(file, width);
}

export const ALL_CALENDAR_ART = [...ART.map(([, f]) => f), DARBAR_SAHIB];

/** How far down each painting to crop, so the face stays clear of the box's edge and of the name over its foot. */
const FOCUS: [RegExp, number][] = [
  [/^Painting of Mata Gujri|^Detail of Sahibzada/, 20],
  [/Raja Jai Singh|Guru Angad/, 45],
  [/Guru Har Rai|Guru Hargobind|^Mural of Guru Gobind|Darbar Sahib/, 50],
  [/^Guru Arjan|Guru Amar Das/, 60],
  [/Guru Ram Das/, 40],
  [/Guru Nanak|Baba Deep Singh/, 30],
];

/** Where to crop the day's painting. */
export function calendarArtPosition(event: CalendarEvent) {
  const file = ART.find(([re]) => re.test(event.en))?.[1] ?? DARBAR_SAHIB;
  return { left: "50%", top: `${FOCUS.find(([re]) => re.test(file))?.[1] ?? 0}%` } as const;
}

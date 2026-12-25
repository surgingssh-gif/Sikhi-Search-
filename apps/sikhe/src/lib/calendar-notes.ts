/**
 * A few sentences on what a day in the Sikh calendar remembers, shown when a
 * reader hovers over its card on the Today page. The best-known days have
 * their own note; the rest get a plain line from the kind of day, so nothing
 * is said that the Jantri itself does not.
 */
import type { CalendarEvent } from "@ask-sikhi/core";

const NOTES: [RegExp, string][] = [
  [
    /sees saskar/i,
    "After Guru Tegh Bahadur Ji was executed in Delhi in 1675, Bhai Jaita carried his head to Anandpur Sahib, where Guru Gobind Singh Ji cremated it. Gurdwara Sis Ganj Sahib at Anandpur marks the place.",
  ],
  [
    /shaheedi divas sri guru tegh bahadur/i,
    "Guru Tegh Bahadur Ji, the ninth Guru, was executed in Delhi's Chandni Chowk in 1675 on Emperor Aurangzeb's orders, for standing up for the freedom of others to practise their faith. Gurdwara Sis Ganj Sahib stands on the spot.",
  ],
  [
    /shaheedi divas sri guru arjan/i,
    "Guru Arjan Dev Ji, the fifth Guru, who compiled the Adi Granth, was tortured and attained shaheedi in Lahore in 1606 under Emperor Jahangir: the first Guru to give his life. Sikhs serve chilled sweet water (chhabeel) in his memory.",
  ],
  [
    /vadde sahibzade|chamkaur/i,
    "Sahibzada Baba Ajit Singh Ji and Sahibzada Baba Jujhar Singh Ji, the elder sons of Guru Gobind Singh Ji, fell fighting at Chamkaur in December 1704, with the Singhs who stood beside them against a far larger Mughal force.",
  ],
  [
    /chhote sahibzade|mata gujri/i,
    "Sahibzada Baba Zorawar Singh Ji and Sahibzada Baba Fateh Singh Ji, aged nine and six, were bricked alive at Sirhind on the orders of its governor, Wazir Khan, after refusing to give up their faith. Their grandmother, Mata Gujri Ji, passed away in the cold tower where they were held.",
  ],
  [
    /parivar vichhora/i,
    "In December 1704, after leaving Anandpur Sahib, Guru Gobind Singh Ji's family was separated while crossing the flooded Sarsa river, never to be together again.",
  ],
  [
    /anandgarh/i,
    "After a long siege, Guru Gobind Singh Ji and the Sikhs left Anandpur Sahib on sworn promises of safe passage, which were broken as soon as they set out.",
  ],
  [
    /khalsa sajna|vaisakhi/i,
    "Vaisakhi 1699: at Anandpur Sahib, Guru Gobind Singh Ji created the Khalsa, initiating the Panj Pyare with Khande di Pahul and then receiving it from them.",
  ],
  [
    /bandi chhor/i,
    "Remembers Guru Hargobind Ji's release from Gwalior Fort, with the 52 imprisoned rajas he asked to be freed alongside him. Darbar Sahib is lit up for the night.",
  ],
  [
    /hola mahalla/i,
    "Started by Guru Gobind Singh Ji at Anandpur Sahib: a day of mock battles, horsemanship, gatka and kirtan, the day after Holi.",
  ],
  [
    /maghi|muktsar/i,
    "Remembers the Chali Mukte, the forty Singhs who fell at Khidrana, now Sri Muktsar Sahib, in 1705, and whom Guru Gobind Singh Ji forgave and blessed.",
  ],
  [
    /gurgaddi divas sri guru granth/i,
    "At Nanded in 1708, Guru Gobind Singh Ji passed the Guruship to Sri Guru Granth Sahib Ji, the eternal Guru of the Sikhs.",
  ],
  [
    /pehla parkash/i,
    "The Adi Granth, compiled by Guru Arjan Dev Ji, was first installed at Sri Harimandar Sahib in 1604, with Baba Buddha Ji as its first granthi.",
  ],
  [
    /miri.piri/i,
    "Guru Hargobind Ji wore two swords, of miri and piri, temporal and spiritual authority, and built the Akal Takht facing Sri Harimandar Sahib.",
  ],
  [
    /baba deep singh/i,
    "Baba Deep Singh Ji, a scholar and warrior of the Shaheedan Misl, fell in 1757 fighting to free Sri Harimandar Sahib after it had been desecrated.",
  ],
  [
    /shaheedi dihada baba banda singh/i,
    "Baba Banda Singh Bahadur, who led the Khalsa after Guru Gobind Singh Ji, was captured and executed in Delhi in 1716 with hundreds of his companions.",
  ],
  [
    /bhai mati das|bhai sati das|bhai dyala/i,
    "Bhai Mati Das, Bhai Sati Das and Bhai Dyala Ji were put to death in Delhi in 1675 for refusing to give up their faith, days before Guru Tegh Bahadur Ji.",
  ],
  [
    /saka nankana/i,
    "In February 1921, many Sikhs who came to free Gurdwara Janam Asthan at Nankana Sahib from the control of its mahant were killed by his men.",
  ],
  [
    /nanakshahi new year/i,
    "The first day of Chet, the start of the Nanakshahi year.",
  ],
];

function person(text: string, prefix: RegExp): string {
  return text.replace(prefix, "").replace(/\s*\(.*\)\s*$/, "").trim();
}

/** A short note on what the day remembers. */
export function calendarNote(event: CalendarEvent): string {
  const name = event.en;
  for (const [match, note] of NOTES) if (match.test(name)) return note;
  if (event.category === "sangrand") return `Sangrand: the first day of the month in the Nanakshahi calendar. Gurdwaras read that month's verses of Barah Maha.`;
  if (/^parkash gurpurab/i.test(name)) return `The prakash purab, birth anniversary, of ${person(name, /^parkash gurpurab\s*/i)}. Gurdwaras hold Akhand Paths, kirtan and langar.`;
  if (/^gurgaddi divas/i.test(name)) return `The day ${person(name, /^gurgaddi divas\s*/i)} became Guru.`;
  if (/^joti.jot divas/i.test(name)) return `The day ${person(name, /^joti.jot divas\s*/i)} merged with the Divine Light: the Guru's passing.`;
  if (/^janam dihada/i.test(name)) return `The birth anniversary of ${person(name, /^janam dihada\s*/i)}.`;
  if (/^shaheedi dihada/i.test(name)) return `Remembers the shaheedi of ${person(name, /^shaheedi dihada\s*/i)}, as marked in the SGPC's Nanakshahi Jantri.`;
  if (/jor.mela/i.test(name)) return "A jor-mela: a yearly gathering of the sangat at the gurdwara, as listed in the SGPC's Nanakshahi Jantri.";
  return "A day marked in the SGPC's Nanakshahi Jantri.";
}

const SHORTER: [RegExp, string][] = [
  [/^Shaheedi (Dihada|Divas) (Sri )?/, "Shaheedi of "],
  [/^Janam Dihada /, "Birth of "],
  [/^Parkash Gurpurab (Sri )?/, "Parkash of "],
  [/^Pehla Parkash Gurpurab (Sri )?/, "First Parkash of "],
  [/^Gurgaddi Divas (Sri )?/, "Gurgaddi of "],
  [/^Joti-Jot Divas (Sri )?/, "Joti-Jot of "],
  [/^Sees Saskar Divas (Sri )?/, "Sees Saskar of "],
  [/^Sthapna Divas /, "Founding of "],
  [/^Akal Chalana /, "Passing of "],
];

/** A day's name, short enough to read in full inside a box on the calendar. */
export function shortName(event: CalendarEvent): string {
  if (event.category === "sangrand") return `Sangrand · ${event.ns}`;
  let name = event.en;
  for (const [from, to] of SHORTER) if (from.test(name)) { name = name.replace(from, to); break; }
  return name.replace(/ Dev Sahib Ji/g, " Dev Ji").replace(/^(.*\bGuru (?!Granth).*) Sahib Ji/, "$1 Ji").replace(/ \((?!1984|Vaisakhi|Diwali)[^)]*\)$/, "").replace(/ Ji\b/g, "\u00a0Ji");
}

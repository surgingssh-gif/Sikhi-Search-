import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";

/** SAMPLE topics for the mock-up, written from Sikhe's own articles. Each entry links to the article that says it. */
export interface Topic {
  id: string;
  name: string;
  /** Where it stands now. */
  now: string;
  next: string | null;
  updates: { day: string; text: string; article: { date: string; slug: string } }[];
  /** The last real development, YYYY-MM-DD. */
  updated: string;
}

export const TOPICS: Topic[] = [
  {
    id: "nijjar",
    name: "The killing of Bhai Hardeep Singh Nijjar",
    now: "Four men are charged with his killing and are yet to face trial.",
    next: "The trial. We haven't seen a date reported.",
    updated: "2026-12-09",
    updates: [
      { day: "December 2026", text: "Gurdwara committees in three provinces oppose Modi's visit to Canada, asking for accountability first.", article: { date: "2026-12-09", slug: "as-modi-lands-in-canada-sikhs-answer-with-a-vision-of-their-" } },
      { day: "October 2026", text: "India's ambassador to Canada rejects the claims, asking: “Where is the evidence?”", article: { date: "2026-12-09", slug: "as-modi-lands-in-canada-sikhs-answer-with-a-vision-of-their-" } },
      { day: "2024", text: "A former Canadian deputy foreign minister testifies that Amit Shah authorized operations inside Canada.", article: { date: "2026-12-09", slug: "as-modi-lands-in-canada-sikhs-answer-with-a-vision-of-their-" } },
      { day: "September 2023", text: "Prime Minister Trudeau tells Parliament of credible allegations linking Indian government agents to the killing. India denies it.", article: { date: "2026-11-24", slug: "nikhil-gupta-sentenced-to-19-years-in-plot-to-kill-gurpatwan" } },
      { day: "June 18, 2023", text: "Bhai Hardeep Singh Nijjar is shot dead outside a gurdwara in Surrey, British Columbia.", article: { date: "2026-12-04", slug: "fbi-names-vikash-yadav-as-indian-cabinet-secretariat-employe" } },
    ],
  },
  {
    id: "pannun",
    name: "The plot to kill Gurpatwant Singh Pannun",
    now: "Nikhil Gupta is serving 235 months. Vikash Yadav, accused of directing the plot, has not been arrested in the US case.",
    next: "Yadav's arrest. No trial date is reported.",
    updated: "2026-12-02",
    updates: [
      { day: "December 2, 2026", text: "The FBI says Yadav worked for the Indian government's Cabinet Secretariat.", article: { date: "2026-12-04", slug: "fbi-names-vikash-yadav-as-indian-cabinet-secretariat-employe" } },
      { day: "November 20, 2026", text: "A New York judge sentences Nikhil Gupta to 235 months.", article: { date: "2026-12-04", slug: "fbi-names-vikash-yadav-as-indian-cabinet-secretariat-employe" } },
      { day: "June 2024", text: "Gupta is extradited to the US.", article: { date: "2026-12-04", slug: "fbi-names-vikash-yadav-as-indian-cabinet-secretariat-employe" } },
    ],
  },
  {
    id: "1984",
    name: "Justice for 1984",
    now: "Congress leader Jagdish Tytler is on trial in Delhi over the killings at Gurdwara Pul Bangash. He denies being there.",
    next: "Back in court January 14.",
    updated: "2026-12-23",
    updates: [
      { day: "December 2026", text: "The Tytler trial is adjourned as a San Francisco witness asks to testify by video, citing security.", article: { date: "2026-12-23", slug: "tytler-1984-trial-adjourned-to-january-14-as-witness-seeks-v" } },
      { day: "July 12, 2025", text: "Eyewitness Harpal Kaur Bedi identifies Tytler in court as the man she saw near the gurdwara.", article: { date: "2026-12-23", slug: "tytler-1984-trial-adjourned-to-january-14-as-witness-seeks-v" } },
      { day: "May 20, 2023", text: "The CBI files its charge sheet, almost 39 years after the killings.", article: { date: "2026-12-23", slug: "tytler-1984-trial-adjourned-to-january-14-as-witness-seeks-v" } },
    ],
  },
  {
    id: "bill-21",
    name: "Bill 21 and the dastaar in Quebec",
    now: "The law stands. Teachers in Quebec's public schools and certain other public workers can't wear a dastaar.",
    next: "The World Sikh Organization says it will keep fighting it.",
    updated: "2026-11-28",
    updates: [
      { day: "November 2026", text: "Canada's Supreme Court upholds the law, reportedly by a single vote.", article: { date: "2026-12-02", slug: "after-canada-s-supreme-court-upholds-bill-21-sikhs-prepare-f" } },
      { day: "2019", text: "Quebec passes Bill 21. Amrit Kaur finishes her teacher training the day it is adopted.", article: { date: "2026-12-02", slug: "after-canada-s-supreme-court-upholds-bill-21-sikhs-prepare-f" } },
    ],
  },
];

const KEY = "sikhe.topics.v1";
/** Which topics are followed, and the day each was last opened. Kept only on this device. */
type Followed = Record<string, string>;

export function useFollowed() {
  const [followed, setFollowed] = useState<Followed | null>(null);
  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => setFollowed(raw ? (JSON.parse(raw) as Followed) : {}))
      .catch(() => setFollowed({}));
  }, []);
  const save = (next: Followed) => {
    setFollowed(next);
    AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
  };
  const today = new Date().toISOString().slice(0, 10);
  return {
    followed,
    toggle: (id: string) => {
      const next = { ...followed };
      if (next[id]) delete next[id];
      else next[id] = today;
      save(next);
    },
    opened: (id: string) => {
      if (followed?.[id] && followed[id] !== today) save({ ...followed, [id]: today });
    },
  };
}

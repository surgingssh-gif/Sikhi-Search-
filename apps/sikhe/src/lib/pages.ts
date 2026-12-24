import { useQuery } from "@tanstack/react-query";
import type { Href } from "expo-router";
import { supabase } from "./supabase";

/**
 * A page people can save and discuss. `key` is what the database knows it by:
 * "2026-12-23/slug" for a story, "shabad/722" for a shabad, "history/<id>"
 * for a dated event, "article/<Title>" for a history article.
 */
export interface PageRef {
  key: string;
  title: string;
  kicker?: string | null;
  /** A picture of ours, for stories that have one. */
  image?: string | null;
  published?: string;
}

export type PageKind = "story" | "shabad" | "history";
export const pageKind = (key: string): PageKind => (key.startsWith("shabad/") ? "shabad" : /^(history|article)\//.test(key) ? "history" : "story");

export const storyKey = (date: string, slug: string) => `${date}/${slug}`.slice(0, 91);
export const shabadKey = (id: number) => `shabad/${id}`;
export const eventKey = (id: string) => `history/${id}`;
export const articleKey = (title: string) => `article/${title.trim().replace(/\s+/g, "_").slice(0, 150)}`;

/** Where a page is. Worked out here, never read from what someone sent. */
export function pageHref(key: string): Href {
  const rest = key.slice(key.indexOf("/") + 1);
  if (key.startsWith("shabad/")) return `/shabad/${rest}` as Href;
  if (key.startsWith("history/")) return `/calendar/history/${rest}` as Href;
  if (key.startsWith("article/")) return { pathname: "/article", params: { title: rest.replace(/_/g, " ") } } as Href;
  return `/issue/${key}` as Href;
}

export const KIND_WORDS: Record<PageKind, { read: string; none: string; group: string }> = {
  story: { read: "Read the story", none: "Nobody has started a discussion on this story yet.", group: "News" },
  shabad: { read: "Read the shabad", none: "Nobody has started a discussion on this shabad yet.", group: "Gurbani" },
  history: { read: "Read the history", none: "Nobody has started a discussion on this yet.", group: "History" },
};

export interface SavedPage {
  page_key: string;
  title: string;
  created_at: string;
}

/** Everything this reader has saved, newest first. Private to them. */
export function useSavedPages(uid: string | null) {
  return useQuery({
    queryKey: ["saved-pages", uid],
    enabled: !!uid,
    queryFn: async () => {
      const { data, error } = await supabase()!.from("saved_pages").select("page_key, title, created_at").order("created_at", { ascending: false }).limit(1000);
      if (error) throw error;
      return data as SavedPage[];
    },
  });
}

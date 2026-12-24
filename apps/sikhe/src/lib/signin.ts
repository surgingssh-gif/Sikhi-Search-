import type { Href } from "expo-router";
import { Platform } from "react-native";

/** Only pages of ours that people join in from: never an outside address. */
export const safeNext = (next: string | undefined): string | null => (next && /^\/(discussions|issue)([/?]|$)/.test(next) && !/\/\/|\\/.test(next) ? next : null);

/** The page someone is on, without the site's base path. */
function here(): string | undefined {
  if (Platform.OS !== "web" || typeof window === "undefined") return undefined;
  const base = process.env.EXPO_PUBLIC_BASE_URL ?? "";
  const { pathname, search } = window.location;
  return (pathname.startsWith(base) ? pathname.slice(base.length) : pathname) + search;
}

/**
 * Where a signed-out reader goes when they try to join in: the account page,
 * which brings them back to where they were. Reading never needs an account.
 */
export function joinHref(next: string | undefined = here(), start: "up" | "in" = "up"): Href {
  const back = safeNext(next);
  return { pathname: "/account", params: { ...(back ? { next: back } : {}), ...(start === "up" ? { join: "1" } : {}) } } as Href;
}

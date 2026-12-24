import type { Href } from "expo-router";
import { Platform } from "react-native";

/** Only pages of ours that people join in from: never an outside address. */
export const safeNext = (next: string | undefined): string | null => (next && /^\/(discussions|issue|week|punjab|diaspora|history|gurbani|hukamnama|calendar|shabad|article)([/?]|$)/.test(next) && !/\/\/|\\/.test(next) ? next : null);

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

export interface LinkNotice {
  title: string;
  body: string;
  start: "in" | "reset";
}

/**
 * What to say when someone arrives from one of our emails but isn't signed in.
 * Mail apps often open links in their own browser, which can't finish the
 * sign-in started elsewhere. The address has still been confirmed by then:
 * Supabase only sends people on with a code after checking the link.
 */
export function linkNotice(p: { code?: string; error_code?: string; error?: string; reset?: string }): LinkNotice | null {
  const reset = p.reset === "1";
  if (p.error_code || p.error) {
    return reset
      ? { title: "This link was already used or has expired.", body: "Enter your email to get a new one.", start: "reset" }
      : { title: "This link was already used or has expired.", body: "If you've confirmed your email, just sign in.", start: "in" };
  }
  if (!p.code) return null;
  return reset
    ? { title: "Open this link where you asked for it.", body: "A reset link only works in the browser you requested it from. You can also ask for a new one here.", start: "reset" }
    : { title: "Your email is confirmed.", body: "Sign in with the password you just made.", start: "in" };
}

/**
 * The Supabase client for Discussions and accounts.
 *
 * The app only ever holds the project's URL and its public "anon" key, which
 * Supabase designs to be public: what anyone can read or do is decided by the
 * database's row-level security and its functions, never by the app. The
 * service-role key is used only by the server-side edge functions and must
 * never be put in an EXPO_PUBLIC_ variable.
 *
 * Discussions stay hidden unless EXPO_PUBLIC_DISCUSSIONS is "beta" (shown,
 * labelled as a private beta) or "on", and the Supabase settings are present.
 * Even then, who may post is decided by the database's posting mode.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { Platform } from "react-native";

const URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? "";
const ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "";
const MODE = (process.env.EXPO_PUBLIC_DISCUSSIONS ?? "off").toLowerCase();

/** Whether the Supabase project is set up for this build. */
export const supabaseConfigured = /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(URL) && ANON_KEY.length > 20;

/** off: no Discussions anywhere; beta: shown as a private beta; on: shown. */
export const discussionsMode: "off" | "beta" | "on" = !supabaseConfigured ? "off" : MODE === "on" ? "on" : MODE === "beta" ? "beta" : "off";
export const discussionsEnabled = discussionsMode !== "off";

/** Whether to offer Google sign-in: only once it has been set up in Supabase. */
export const googleSignIn = process.env.EXPO_PUBLIC_GOOGLE_SIGNIN === "on";

let client: SupabaseClient | null = null;

/** The shared client, or null when Discussions are not set up. Sessions are kept on the device and refreshed automatically. */
export function supabase(): SupabaseClient | null {
  if (!supabaseConfigured) return null;
  client ??= createClient(URL, ANON_KEY, {
    auth: {
      storage: Platform.OS === "web" ? undefined : AsyncStorage,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: Platform.OS === "web",
      flowType: "pkce",
    },
  });
  return client;
}

/** Where the sign-in emails (verification, password reset) and Google send people back to. */
export function authRedirect(path = "/account"): string {
  if (Platform.OS === "web" && typeof window !== "undefined") {
    const base = process.env.EXPO_PUBLIC_BASE_URL ?? "";
    return `${window.location.origin}${base}${path}`;
  }
  return `sikhe://${path.replace(/^\//, "")}`;
}

/**
 * Deletes the signed-in user's account. It checks who is asking from their
 * own session, anonymises their profile through the database function (posts
 * stay as "[deleted]" so threads still read), then removes the sign-in itself,
 * which only the service role may do. Nothing else can be deleted through it.
 */
import { createClient } from "npm:@supabase/supabase-js@2.120.1";

const cors = {
  "Access-Control-Allow-Origin": Deno.env.get("SITE_ORIGIN") ?? "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return new Response("POST only", { status: 405, headers: cors });
  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return new Response("Sign in first", { status: 401, headers: cors });
  const url = Deno.env.get("SUPABASE_URL")!;
  const asUser = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
  const { data: user, error } = await asUser.auth.getUser();
  if (error || !user.user) return new Response("Sign in first", { status: 401, headers: cors });
  const { error: e1 } = await asUser.rpc("delete_my_profile");
  if (e1) return new Response(e1.message, { status: 400, headers: cors });
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  // Removes the sign-in and email for good; the anonymised profile goes with it, and posts keep no author.
  const { error: e2 } = await admin.auth.admin.deleteUser(user.user.id, false);
  if (e2) return new Response(e2.message, { status: 500, headers: cors });
  return Response.json({ deleted: true }, { headers: cors });
});

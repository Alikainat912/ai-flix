import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Sign-in is required." }, 401);

    const url = Deno.env.get("SUPABASE_URL")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const userClient = createClient(url, anon, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: { user }, error: userError } = await userClient.auth.getUser();
    if (userError || !user) return json({ error: "Your session is invalid. Please sign in again." }, 401);

    const body = await req.json();
    const action = typeof body.action === "string" ? body.action : "";
    const sessionId = typeof body.sessionId === "string" ? body.sessionId.trim() : "";
    if (!/^[A-Za-z0-9-]{16,80}$/.test(sessionId)) {
      return json({ error: "A valid playback session is required." }, 400);
    }

    const admin = createClient(url, service, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    if (action === "heartbeat") {
      const expiresAt = new Date(Date.now() + 90000).toISOString();
      const { data, error } = await admin
        .from("playback_sessions")
        .update({ expires_at: expiresAt, updated_at: new Date().toISOString() })
        .eq("user_id", user.id)
        .eq("session_id", sessionId)
        .select("user_id")
        .maybeSingle();

      if (error) {
        console.error("Playback heartbeat failed:", error.message);
        return json({ error: "Could not renew your playback session." }, 500);
      }
      return json({ active: Boolean(data) });
    }

    if (action === "release") {
      const { error } = await admin
        .from("playback_sessions")
        .delete()
        .eq("user_id", user.id)
        .eq("session_id", sessionId);
      if (error) {
        console.error("Playback session release failed:", error.message);
        return json({ error: "Could not release your playback session." }, 500);
      }
      return json({ released: true });
    }

    return json({ error: "Unsupported playback session action." }, 400);
  } catch (error) {
    console.error("Playback session error:", error);
    return json({ error: "Playback session service is temporarily unavailable." }, 500);
  }
});

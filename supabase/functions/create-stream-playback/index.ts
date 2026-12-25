import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { ...corsHeaders, "Content-Type": "application/json" },
});

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const cfToken = Deno.env.get("CLOUDFLARE_API_TOKEN");
    const account = Deno.env.get("CLOUDFLARE_ACCOUNT_ID");
    if (!cfToken || !account) return json({ error: "Secure playback is not configured." }, 500);

    const body = await req.json();
    const videoUid = typeof body.videoUid === "string" ? body.videoUid.trim() : "";
    const sessionId = typeof body.sessionId === "string" ? body.sessionId.trim() : "";
    if (!/^[a-f0-9]{32}$/i.test(videoUid)) return json({ error: "A valid video is required." }, 400);
    if (!/^[A-Za-z0-9-]{16,80}$/.test(sessionId)) return json({ error: "A valid playback session is required. Please update AI FLIX and try again." }, 400);

    const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: video, error: videoError } = await admin.from("stream_videos")
      .select("cloudflare_uid,title,status").eq("cloudflare_uid", videoUid).eq("status", "ready").maybeSingle();
    if (videoError || !video) return json({ error: "This video is not available." }, 404);
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Sign-in is required." }, 401);
    const userClient = createClient(url, anon, { global: { headers: { Authorization: authHeader } }, auth: { persistSession: false, autoRefreshToken: false } });
    const { data: { user }, error: userError } = await userClient.auth.getUser();
    if (userError || !user) return json({ error: "Your session is invalid. Please sign in again." }, 401);

    const { data: entitlement, error: subError } = await admin.from("play_subscriptions")
      .select("id").eq("user_id", user.id)
      .in("status", ["SUBSCRIPTION_STATE_ACTIVE", "SUBSCRIPTION_STATE_IN_GRACE_PERIOD"])
      .gt("expiry_time", new Date().toISOString()).order("expiry_time", { ascending: false }).limit(1).maybeSingle();
    if (subError) {
      console.error("Premium entitlement check failed:", subError.message);
      return json({ error: "Could not verify your Premium subscription." }, 500);
    }
    if (!entitlement) return json({ error: "An active AI FLIX Premium subscription is required." }, 403);

    const { data: sessionAcquired, error: sessionError } = await admin.rpc("acquire_playback_session", {
      p_user_id: user.id,
      p_session_id: sessionId,
      p_video_uid: videoUid,
      p_expires_at: new Date(Date.now() + 90000).toISOString(),
    });
    if (sessionError) {
      console.error("Playback session reservation failed:", sessionError.message);
      return json({ error: "Could not reserve your playback screen. Please try again." }, 500);
    }
    if (!sessionAcquired) {
      return json({ error: "Your AI FLIX account is already playing on another screen. Close playback on that device and try again." }, 409);
    }

    // Reassert privacy for legacy videos imported before signed playback was enabled.
    const privacyResponse = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/stream/${video.cloudflare_uid}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ uid: video.cloudflare_uid, requireSignedURLs: true }),
    });
    const privacyResult = await privacyResponse.json();
    if (!privacyResponse.ok || !privacyResult.success || privacyResult.result?.requireSignedURLs !== true) {
      console.error("Could not enforce signed URLs for playback:", privacyResponse.status);
      return json({ error: "This title is not yet secured for subscriber playback." }, 502);
    }

    const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/stream/${video.cloudflare_uid}/token`, {
      method: "POST", headers: { Authorization: `Bearer ${cfToken}` },
    });
    const result = await response.json();
    if (!response.ok || !result.success || !result.result?.token) {
      console.error("Cloudflare signed token request failed:", response.status);
      return json({ error: "Could not start secure playback. Please try again." }, 502);
    }
    return json({ token: result.result.token, expiresIn: 3600 });
  } catch (e) {
    console.error("Secure playback error:", e);
    return json({ error: "Secure playback is temporarily unavailable." }, 500);
  }
});

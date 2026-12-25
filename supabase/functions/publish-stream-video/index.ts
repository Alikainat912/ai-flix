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
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Sign-in is required." }, 401);
    const url = Deno.env.get("SUPABASE_URL")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const adminId = Deno.env.get("AI_FLIX_ADMIN_USER_ID");
    const cfToken = Deno.env.get("CLOUDFLARE_API_TOKEN");
    const account = Deno.env.get("CLOUDFLARE_ACCOUNT_ID");
    if (!adminId || !cfToken || !account) return json({ error: "Video catalogue is not configured." }, 500);

    const userClient = createClient(url, anon, { global: { headers: { Authorization: authHeader } }, auth: { persistSession: false, autoRefreshToken: false } });
    const { data: { user }, error } = await userClient.auth.getUser();
    if (error || !user) return json({ error: "Your session is invalid. Please sign in again." }, 401);
    if (user.id !== adminId) return json({ error: "Only the AI FLIX administrator can publish videos." }, 403);

    const body = await req.json();
    const uid = typeof body.videoUid === "string" ? body.videoUid.trim() : "";
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const description = typeof body.description === "string" ? body.description.trim() : "";
    const genre = typeof body.genre === "string" ? body.genre.trim() : "Original Cinema";
    const year = Number(body.year || new Date().getFullYear());
    const posterUrl = typeof body.posterUrl === "string" ? body.posterUrl.trim() : "";
    if (!/^[a-f0-9]{32}$/i.test(uid) || !title || title.length > 180 || description.length > 3000 || genre.length > 80 || !Number.isInteger(year) || year < 1888 || year > 2200) {
      return json({ error: "Please provide a valid video ID and film details." }, 400);
    }

    const check = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/stream/${uid}`, {
      headers: { Authorization: `Bearer ${cfToken}` },
    });
    const cf = await check.json();
    if (!check.ok || !cf.success || !cf.result) return json({ error: "Cloudflare could not find this uploaded video." }, 400);
    if (!cf.result.readyToStream) return json({ error: "The video is still processing. Try publishing it again later." }, 409);

    // All full-length catalogue titles must require signed playback URLs.
    const secureResponse = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/stream/${uid}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ uid, requireSignedURLs: true }),
    });
    const secureResult = await secureResponse.json();
    if (!secureResponse.ok || !secureResult.success || secureResult.result?.requireSignedURLs !== true) {
      console.error("Could not enable signed URLs for published video:", secureResponse.status);
      return json({ error: "The video is ready, but AI FLIX could not secure its playback. It was not added to the catalogue." }, 502);
    }

    const duration = Number(cf.result.duration || 0);
    const runtime = duration > 0 ? `${Math.floor(duration / 60)} min` : "";

    const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: saved, error: saveError } = await admin.from("stream_videos").upsert({
      title, description, genre, year, duration: runtime, poster_url: posterUrl,
      cloudflare_uid: uid, status: "ready", created_by: user.id,
    }, { onConflict: "cloudflare_uid" }).select("id,title,description,year,duration,genre,poster_url,cloudflare_uid,status").single();
    if (saveError) {
      console.error("Catalogue save failed:", saveError.message);
      return json({ error: "The video uploaded, but could not be added to the catalogue." }, 500);
    }
    return json({ video: saved });
  } catch (e) {
    console.error("Stream publish error:", e);
    return json({ error: "Could not publish this video." }, 500);
  }
});

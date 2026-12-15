import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function base64(value: string) {
  return btoa(unescape(encodeURIComponent(value)));
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Sign-in is required." }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const adminUserId = Deno.env.get("AI_FLIX_ADMIN_USER_ID");
    const cloudflareToken = Deno.env.get("CLOUDFLARE_API_TOKEN");
    const accountId = Deno.env.get("CLOUDFLARE_ACCOUNT_ID");

    if (!supabaseUrl || !anonKey || !adminUserId || !cloudflareToken || !accountId) {
      return json({ error: "Video upload service is not fully configured." }, 500);
    }

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: { user }, error: userError } = await userClient.auth.getUser();
    if (userError || !user) return json({ error: "Your session is invalid. Please sign in again." }, 401);
    if (user.id !== adminUserId) return json({ error: "Only the AI FLIX administrator can upload videos." }, 403);

    const body = await req.json();
    const fileSize = Number(body.fileSize);
    const fileName = typeof body.fileName === "string" ? body.fileName.trim() : "";
    const maxDurationSeconds = Number(body.maxDurationSeconds ?? 14400);

    if (!Number.isSafeInteger(fileSize) || fileSize <= 0) {
      return json({ error: "A valid video file size is required." }, 400);
    }
    if (!fileName || fileName.length > 180) {
      return json({ error: "A valid video filename is required." }, 400);
    }
    if (!Number.isInteger(maxDurationSeconds) || maxDurationSeconds < 1 || maxDurationSeconds > 14400) {
      return json({ error: "Maximum duration must be between 1 second and 4 hours." }, 400);
    }

    const expiry = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    const metadata = [
      `name ${base64(fileName)}`,
      `maxDurationSeconds ${base64(String(maxDurationSeconds))}`,
      `expiry ${base64(expiry)}`,
      "requiresignedurls",
    ].join(",");

    const endpoint = `https://api.cloudflare.com/client/v4/accounts/${accountId}/stream?direct_user=true`;
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cloudflareToken}`,
        "Tus-Resumable": "1.0.0",
        "Upload-Length": String(fileSize),
        "Upload-Metadata": metadata,
      },
    });

    const location = response.headers.get("Location");
    if (!response.ok || !location) {
      const details = await response.text();
      console.error("Cloudflare could not create a TUS upload:", response.status, details);
      return json({ error: "Cloudflare could not prepare the upload. Please try again." }, 502);
    }

    return json({
      uploadUrl: location,
      videoUid: response.headers.get("stream-media-id"),
      fileName,
      expiresAt: expiry,
    });
  } catch (error) {
    console.error("Video upload initialization error:", error);
    return json({ error: "Could not prepare the video upload." }, 500);
  }
});

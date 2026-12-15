// Deployment workflow trigger: non-interactive confirmation enabled.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.0";
import { importPKCS8, SignJWT } from "https://deno.land/x/jose@v5.9.6/index.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const PACKAGE_NAME = "com.aiflix.streaming";
const SUBSCRIPTION_PRODUCT_ID = "aiflix_premium";
const GOOGLE_SCOPE = "https://www.googleapis.com/auth/androidpublisher";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function googleAccessToken(serviceAccount: {
  client_email: string;
  private_key: string;
}) {
  const key = await importPKCS8(serviceAccount.private_key, "RS256");
  const now = Math.floor(Date.now() / 1000);
  const assertion = await new SignJWT({ scope: GOOGLE_SCOPE })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(serviceAccount.client_email)
    .setSubject(serviceAccount.client_email)
    .setAudience(GOOGLE_TOKEN_URL)
    .setIssuedAt(now)
    .setExpirationTime(now + 3600)
    .sign(key);

  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  const result = await response.json();
  if (!response.ok || !result.access_token) {
    throw new Error("Google authentication failed.");
  }
  return result.access_token as string;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Sign-in is required." }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const serviceAccountJson = Deno.env.get("GOOGLE_PLAY_SERVICE_ACCOUNT_JSON");

    if (!serviceAccountJson) {
      return json({ error: "Billing verification is not configured." }, 500);
    }

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: { user }, error: userError } = await userClient.auth.getUser();
    if (userError || !user) return json({ error: "Your session is invalid. Please sign in again." }, 401);

    const body = await req.json();
    const purchaseToken = typeof body.purchaseToken === "string" ? body.purchaseToken.trim() : "";
    const productId = typeof body.productId === "string" ? body.productId.trim() : "";

    if (!purchaseToken || purchaseToken.length > 4096) {
      return json({ error: "A valid Google Play purchase token is required." }, 400);
    }
    if (productId !== SUBSCRIPTION_PRODUCT_ID) {
      return json({ error: "This subscription product is not recognized." }, 400);
    }

    const serviceAccount = JSON.parse(serviceAccountJson);
    const accessToken = await googleAccessToken(serviceAccount);
    const verifyUrl =
      `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PACKAGE_NAME}/purchases/subscriptionsv2/tokens/${encodeURIComponent(purchaseToken)}`;
    const googleResponse = await fetch(verifyUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const purchase = await googleResponse.json();

    if (!googleResponse.ok) {
      console.error("Google purchase verification rejected the token:", googleResponse.status);
      return json({ error: "Google Play could not verify this purchase." }, 402);
    }

    const lineItems = Array.isArray(purchase.lineItems) ? purchase.lineItems : [];
    const matchingItem = lineItems.find((item: any) => item.productId === SUBSCRIPTION_PRODUCT_ID);
    const accountId = purchase.externalAccountIdentifiers?.obfuscatedExternalAccountId;
    const allowedStates = ["SUBSCRIPTION_STATE_ACTIVE", "SUBSCRIPTION_STATE_IN_GRACE_PERIOD"];

    if (!matchingItem || !allowedStates.includes(purchase.subscriptionState)) {
      return json({ error: "This subscription is not currently active." }, 402);
    }
    // Purchases made before account linking was added may not contain an
    // obfuscatedExternalAccountId. Google Play's verified purchase token is
    // still authoritative, so allow the signed-in user to claim that legacy
    // purchase when Google provides no account ID. If Google does provide an
    // ID, it must match the signed-in user.
    if (accountId && accountId !== user.id) {
      return json({ error: "This purchase is linked to a different AI FLIX account." }, 403);
    }

    const expiryTime = matchingItem.expiryTime;
    if (!expiryTime || new Date(expiryTime).getTime() <= Date.now()) {
      return json({ error: "This subscription has expired." }, 402);
    }

    const basePlanId = matchingItem.offerDetails?.basePlanId ?? null;
    if (basePlanId !== "premium-monthly" && basePlanId !== "premium-annual") {
      return json({ error: "The subscription base plan is not recognized." }, 400);
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error: saveError } = await admin.from("play_subscriptions").upsert({
      user_id: user.id,
      product_id: SUBSCRIPTION_PRODUCT_ID,
      base_plan_id: basePlanId,
      purchase_token: purchaseToken,
      status: purchase.subscriptionState,
      expiry_time: expiryTime,
      updated_at: new Date().toISOString(),
    }, { onConflict: "purchase_token" });

    if (saveError) {
      console.error("Could not save verified subscription:", saveError.message);
      return json({ error: `Google Play verified the purchase, but the database save failed (${saveError.code || "DB_ERROR"}): ${saveError.message}` }, 500);
    }

    return json({
      verified: true,
      productId: SUBSCRIPTION_PRODUCT_ID,
      basePlanId,
      expiryTime,
      status: purchase.subscriptionState,
    });
  } catch (error) {
    console.error("Subscription verification error:", error);
    return json({ error: "Subscription verification is temporarily unavailable." }, 500);
  }
});

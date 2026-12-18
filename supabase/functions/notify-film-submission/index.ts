import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const statusCopy: Record<string, { subject: string; heading: string; body: string }> = {
  new: {
    subject: "We received your film submission | AI FLIX",
    heading: "Your submission has been received",
    body: "Thank you for submitting your film to AI FLIX Independent Cinema. Our team will carry out an initial check and contact you if any further information is needed.",
  },
  awaiting_documents: {
    subject: "Further documents required | AI FLIX",
    heading: "We need a little more information",
    body: "Your submission is awaiting additional documents or rights information. Please reply to this email with the requested material so we can continue the review.",
  },
  under_review: {
    subject: "Your film is under review | AI FLIX",
    heading: "Your film is now under review",
    body: "Thank you for your patience. Your submission has moved to the founder's editorial review. We will contact you when there is an update.",
  },
  accepted: {
    subject: "Your film has been accepted | AI FLIX",
    heading: "Your film has been accepted",
    body: "We are pleased to let you know that your film has been accepted for the next stage of AI FLIX Independent Cinema. Distribution is not active yet. We will send the proposed distribution agreement and next steps separately. No rights transfer takes place unless a written agreement is signed.",
  },
  on_hold: {
    subject: "An update on your film submission | AI FLIX",
    heading: "Your submission is on hold",
    body: "Your submission has been placed on hold while we clarify or review some details. We will contact you if we need anything further.",
  },
  declined: {
    subject: "An update on your film submission | AI FLIX",
    heading: "Thank you for submitting your film",
    body: "Thank you for giving AI FLIX the opportunity to consider your work. After review, we are unable to take this submission forward at this time. We appreciate your interest and wish you every success with your film.",
  },
  ready_to_publish: {
    subject: "Your film is preparing for publication | AI FLIX",
    heading: "Your film is moving towards publication",
    body: "Your film has reached the publication preparation stage. We will contact you if any final technical assets or confirmations are needed. The film will go live only after all required agreements and checks are complete.",
  },
  published: {
    subject: "Your film is now live on AI FLIX",
    heading: "Your film is now live",
    body: "Good news — your film has been published on AI FLIX. Thank you for being part of our Independent Cinema catalogue.",
  },
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405, headers: corsHeaders });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const resendKey = Deno.env.get("RESEND_API_KEY");
    if (!resendKey) throw new Error("RESEND_API_KEY is not configured.");

    const adminClient = createClient(supabaseUrl, serviceKey);
    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.replace(/^Bearer\s+/i, "");
    const { action, submissionId, status, referenceCode, filmmakerEmail } = await req.json();

    // Public status lookup: requires both the reference and submitter email.
    // Only non-sensitive tracking fields are returned.
    if (action === "track") {
      const reference = String(referenceCode || "").trim().toUpperCase();
      const email = String(filmmakerEmail || "").trim().toLowerCase();
      if (!/^AIF-[A-F0-9]{10}$/.test(reference) || !email || email.length > 254) {
        return new Response(JSON.stringify({ error: "Enter a valid reference number and email address." }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" }
        });
      }
      const { data: tracked, error: trackError } = await adminClient
        .from("film_submissions")
        .select("reference_code,film_title,title,status,created_at")
        .eq("reference_code", reference)
        .eq("filmmaker_email", email)
        .maybeSingle();
      if (trackError) throw trackError;
      if (!tracked) {
        return new Response(JSON.stringify({ error: "We couldn't find a submission matching those details. Check your reference and email." }), {
          status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" }
        });
      }
      return new Response(JSON.stringify({
        reference: tracked.reference_code,
        filmTitle: tracked.film_title || tracked.title || "Untitled film",
        status: tracked.status,
        submittedAt: tracked.created_at
      }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    if (!submissionId || !status || !statusCopy[status]) {
      return new Response(JSON.stringify({ error: "Invalid submission or notification status." }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    if (status === "new") {
      const { data: row, error } = await adminClient.from("film_submissions").select("created_at,status").eq("id", submissionId).maybeSingle();
      if (error || !row || row.status !== "new" || Date.now() - new Date(row.created_at).getTime() > 15 * 60 * 1000) {
        return new Response(JSON.stringify({ error: "New-submission confirmation is not authorised." }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
    } else {
      if (!token || token === anonKey) {
        return new Response(JSON.stringify({ error: "Administrator sign-in required." }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      const userClient = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: `Bearer ${token}` } } });
      const { data: userData, error: userError } = await userClient.auth.getUser();
      if (userError || !userData.user || userData.user.email?.trim().toLowerCase() !== "alikainat912@gmail.com") {
        return new Response(JSON.stringify({ error: "Administrator access denied." }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      const { data: adminRow } = await adminClient.from("admins").select("user_id").eq("user_id", userData.user.id).maybeSingle();
      if (!adminRow) {
        return new Response(JSON.stringify({ error: "Administrator access denied." }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
    }

    const { data: submission, error: submissionError } = await adminClient
      .from("film_submissions")
      .select("id,reference_code,film_title,title,filmmaker_name,filmmaker_email,status")
      .eq("id", submissionId)
      .maybeSingle();
    if (submissionError || !submission) throw new Error("Submission not found.");
    if (submission.status !== status) throw new Error("The requested notification does not match the saved submission status.");
    const recipient = String(submission.filmmaker_email || "").trim();
    if (!recipient) throw new Error("This submission has no filmmaker email address.");

    const { error: logError } = await adminClient.from("film_submission_email_log").insert({
      submission_id: submissionId,
      event_type: status,
      recipient,
      delivery_status: "pending",
    });
    if (logError) {
      if (logError.code === "23505") {
        return new Response(JSON.stringify({ ok: true, duplicate: true, message: "This status email was already processed." }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      throw logError;
    }

    const copy = statusCopy[status];
    const filmTitle = submission.film_title || submission.title || "your film";
    const reference = submission.reference_code || "Not assigned";
    const html = `<div style="background:#0b0b0e;color:#f5f5f5;padding:32px;font-family:Arial,sans-serif"><div style="max-width:620px;margin:auto;border:1px solid #303039;border-radius:12px;padding:28px"><p style="color:#e50920;font-weight:bold;letter-spacing:3px">AI FLIX · INDEPENDENT CINEMA</p><h1 style="font-size:25px">${copy.heading}</h1><p style="line-height:1.7;color:#d1d1d5">${copy.body}</p><div style="background:#17171d;padding:16px;border-radius:8px;margin:22px 0"><p style="margin:0 0 8px"><strong>Film:</strong> ${escapeHtml(filmTitle)}</p><p style="margin:0"><strong>Reference:</strong> ${escapeHtml(reference)}</p></div><p style="color:#aaa;font-size:13px;line-height:1.6">Please keep your reference number for future correspondence.</p><p style="margin-top:28px">Regards,<br/><strong>AI FLIX Independent Cinema</strong><br/><a style="color:#ff5365" href="https://aiflixmovies.com">aiflixmovies.com</a></p></div></div>`;
    const sendResponse = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: "AI FLIX <submissions@auth.aiflixmovies.com>", to: [recipient], subject: copy.subject, html }),
    });
    const sendData = await sendResponse.json();
    if (!sendResponse.ok) {
      await adminClient.from("film_submission_email_log").update({
        delivery_status: "failed",
        error_message: String(sendData.message || sendData.name || "Resend rejected the email").slice(0, 1000),
      }).eq("submission_id", submissionId).eq("event_type", status);
      throw new Error(sendData.message || "Resend could not send the email.");
    }

    await adminClient.from("film_submission_email_log").update({
      delivery_status: "sent",
      provider_message_id: sendData.id || null,
      sent_at: new Date().toISOString(),
    }).eq("submission_id", submissionId).eq("event_type", status);

    return new Response(JSON.stringify({ ok: true, messageId: sendData.id }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (error) {
    return new Response(JSON.stringify({ error: error?.message || "Unexpected email notification error." }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char] || char));
}

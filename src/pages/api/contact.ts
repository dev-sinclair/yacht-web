import type { APIRoute } from "astro";
import { Resend } from "resend";
import { canReceiveMail } from "../../lib/email-domain";
import { junkReasons } from "../../lib/enquiry-filter";

export const prerender = false;

// Private enquiry delivery inbox; the public-facing address remains info@.
const TO_ADDRESS = "claire@sinclairyachting.com";

// HubSpot form "Website enquiries". Submissions create or update a
// non-marketing contact, who then appears in the "Enquiries" segment.
const HUBSPOT_FORM_URL =
  "https://api.hsforms.com/submissions/v3/integration/submit/6994007/ce654623-bbac-4f7b-bec8-217544bacd6f";

// Same validation envelope the client form already enforces — duplicated
// here so a curl-by-hand request can't bypass it.
const LIMITS = { name: 80, email: 254, message: 2000 } as const;
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{1,63}$/;

interface ContactPayload {
  name?: unknown;
  email?: unknown;
  message?: unknown;
  subject?: unknown;
  elapsedMs?: unknown;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function json(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

// Best effort: the enquiry email has already been sent, so a HubSpot problem is
// logged but never shown to the visitor.
async function addToHubSpot(name: string, email: string): Promise<void> {
  const [firstname, ...rest] = name.split(/\s+/);
  const fields = [
    { objectTypeId: "0-1", name: "email", value: email },
    { objectTypeId: "0-1", name: "firstname", value: firstname },
  ];
  if (rest.length) {
    fields.push({ objectTypeId: "0-1", name: "lastname", value: rest.join(" ") });
  }
  try {
    const res = await fetch(HUBSPOT_FORM_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fields,
        context: { pageName: "Website enquiry form" },
      }),
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) {
      console.error("[api/contact] HubSpot error:", res.status, await res.text());
    }
  } catch (err) {
    console.error("[api/contact] HubSpot unreachable:", err);
  }
}

export const POST: APIRoute = async ({ request }) => {
  const apiKey = import.meta.env.RESEND_API_KEY;
  if (!apiKey) {
    console.error("[api/contact] RESEND_API_KEY is not set");
    return json(500, { ok: false, error: "Email service not configured" });
  }

  let payload: ContactPayload;
  try {
    payload = (await request.json()) as ContactPayload;
  } catch {
    return json(400, { ok: false, error: "Invalid JSON" });
  }

  const name = typeof payload.name === "string" ? payload.name.trim() : "";
  const email = typeof payload.email === "string" ? payload.email.trim() : "";
  const message =
    typeof payload.message === "string" ? payload.message.trim() : "";

  if (!name || name.length > LIMITS.name) {
    return json(400, { ok: false, error: "Invalid name" });
  }
  if (!email || email.length > LIMITS.email || !EMAIL_RE.test(email)) {
    return json(400, { ok: false, error: "Invalid email" });
  }
  if (!message || message.length > LIMITS.message) {
    return json(400, { ok: false, error: "Invalid message" });
  }

  const reasons = junkReasons({
    name,
    email,
    message,
    trap: payload.subject,
    elapsedMs: payload.elapsedMs,
  });
  if (!(await canReceiveMail(email))) {
    reasons.push("the email address can't receive mail");
  }
  const isJunk = reasons.length > 0;
  const junkNote = `Marked as possible junk because ${reasons.join("; ")}.`;

  // Resend requires the from-address domain to be verified in their dashboard.
  // Falls back to onboarding@resend.dev so the route still works pre-verification —
  // production deployments should set RESEND_FROM to a verified address.
  const from =
    import.meta.env.RESEND_FROM || "Sinclair Yachts <onboarding@resend.dev>";

  const resend = new Resend(apiKey);

  try {
    const { data, error } = await resend.emails.send({
      from,
      to: TO_ADDRESS,
      replyTo: email,
      subject: isJunk
        ? `Possible junk website enquiry from ${name}`
        : `Yacht inquiry from ${name}`,
      text: [
        `Name: ${name}`,
        `Email: ${email}`,
        "",
        "Message:",
        message,
        ...(isJunk ? ["", junkNote] : []),
      ].join("\n"),
      html: [
        `<p><strong>Name:</strong> ${escapeHtml(name)}</p>`,
        `<p><strong>Email:</strong> ${escapeHtml(email)}</p>`,
        `<p><strong>Message:</strong></p>`,
        `<p>${escapeHtml(message).replace(/\n/g, "<br>")}</p>`,
        ...(isJunk ? [`<p><em>${escapeHtml(junkNote)}</em></p>`] : []),
      ].join(""),
    });

    if (error) {
      console.error("[api/contact] Resend error:", error);
      return json(502, { ok: false, error: "Failed to send email" });
    }

    if (!isJunk) await addToHubSpot(name, email);

    return json(200, { ok: true, id: data?.id });
  } catch (err) {
    console.error("[api/contact] Unexpected error:", err);
    return json(500, { ok: false, error: "Failed to send email" });
  }
};

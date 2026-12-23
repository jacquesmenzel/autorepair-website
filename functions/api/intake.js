// Website leads: the contact form and the message panel both post here, and each one goes into the
// mechanic app (ForgeFlow) as a website lead for "autorepair". Nowhere else.
//
// ForgeFlow picks the branch (services/car_repair/lead_routing.py) from what is sent here: the number shown
// to the visitor first, then the city they chose, their town, the page, and their own area code.
//
// PUBLISH ORDER: the Tampa and Fort Lauderdale branches must exist in ForgeFlow first. With no branch it files
// these leads under its default business, and its reply looks the same.
//
// A visitor is told "sent" only after ForgeFlow returned the saved lead's id. LEADS_OFF=1 (Pages variable)
// turns the form and message panel off and leaves only the phone numbers.

const LINES = {
  tampa: { city: "Tampa", label: "Tampa Bay", phone: "(813) 308-0288" },
  ftl: { city: "Fort Lauderdale", label: "Fort Lauderdale / Broward", phone: "(954) 204-0658" },
};
const FORGEFLOW_API = "https://get-forge-flow-api.fly.dev/api/v1/public/website/lead";
const TIMEOUT_MS = 12000;

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

const text = (value, max) => String(value == null ? "" : value).trim().slice(0, max);
const leadsOn = (env) => text(env && env.LEADS_OFF, 10) !== "1";

async function sendForgeFlow(env, lead) {
  const line = LINES[lead.metro];
  const res = await fetch(env.LEAD_FORGEFLOW_URL || FORGEFLOW_API, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      context: {
        website: "autorepair",
        session_key: lead.id,
        page_path: lead.page || "/",
        page_url: `https://autorepairmobilemechanic.com${lead.page || "/"}`,
        referrer_url: lead.referrer || null,
      },
      lead_channel: lead.source === "chat" ? "chat" : "form",
      full_name: lead.name,
      phone: lead.phone,
      email: lead.email || null,
      service_requested: lead.service || null,
      city: lead.city,
      address: lead.address || null,
      message: [lead.vehicle && `Vehicle: ${lead.vehicle}`, lead.issue, lead.when && `Best time: ${lead.when}`]
        .filter(Boolean).join("\n"),
      // "branch" and "branch_phone" are what ForgeFlow routes on (services/car_repair/lead_routing.py).
      details: { branch: line.city, branch_phone: line.phone, town: lead.city, vehicle: lead.vehicle || null },
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const out = await res.json().catch(() => ({}));
  return res.ok && out.ok === true && Boolean(out.website_lead_id);
}

// The page asks this before it offers a form.
export function onRequestGet({ env }) {
  return json({ ready: leadsOn(env) });
}

export async function onRequestPost({ request, env }) {
  const origin = request.headers.get("Origin");
  if (origin && origin !== new URL(request.url).origin) return json({ ok: false, error: "forbidden" }, 403);

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return json({ ok: false, error: "bad_request" }, 400);

  const metro = body.metro === "tampa" || body.metro === "ftl" ? body.metro : null;
  const call = metro ? LINES[metro].phone : null;
  const lead = {
    id: crypto.randomUUID(),
    metro,
    name: text(body.name, 120),
    phone: text(body.phone, 40),
    email: text(body.email, 200),
    vehicle: text(body.vehicle, 160),
    service: text(body.service, 80),
    city: text(body.city, 120),
    address: text(body.address, 300),
    when: text(body.when, 120),
    issue: text(body.issue, 3000),
    page: /^\/[\w\-/.]*$/.test(text(body.page, 200)) ? text(body.page, 200) : "",
    referrer: text(body.referrer, 500),
    source: body.source === "chat" ? "chat" : "form",
  };
  const missing = [];
  if (!metro) missing.push("metro");
  if (!lead.name) missing.push("name");
  if (lead.phone.replace(/\D/g, "").length < 10) missing.push("phone");
  if (!lead.city) missing.push("city");
  if (!lead.issue && !lead.service) missing.push("issue");
  if (missing.length) return json({ ok: false, error: "missing", missing, call }, 400);

  // Hidden field only bots fill in.
  if (text(body.company_website, 200)) return json({ ok: false, error: "not_sent", call }, 400);

  if (!leadsOn(env)) return json({ ok: false, error: "not_available", call }, 503);

  let sent = false;
  try {
    sent = await sendForgeFlow(env, lead);
  } catch (err) {
    console.log("lead_delivery_failed", String((err && err.name) || err));
  }
  if (!sent) return json({ ok: false, error: "not_sent", call }, 502);
  return json({ ok: true, reference: lead.id.slice(0, 8), call });
}

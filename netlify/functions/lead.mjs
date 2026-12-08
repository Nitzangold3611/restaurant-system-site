// פניות מטופס "בואו נראה איך זה ייראה אצלכם" – שליחת התראה במייל דרך Resend.
// משתני סביבה ב-Netlify:
//   RESEND_API_KEY  – חובה. מפתח API מ-resend.com (סוד)
//   NOTIFY_TO       – לאן לשלוח (ברירת מחדל nitzan@ngqa.info)
//   NOTIFY_FROM     – השולח; הדומיין חייב להיות מאומת ב-Resend (ברירת מחדל "אתר תפריטון <site@ngqa.net>")

const MAX = 2000;
const FIELDS = { name: "שם", phone: "טלפון", email: "מייל", business: "שם העסק", type: "סוג העסק", message: "הודעה" };

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const env = (k) => (globalThis.Netlify?.env?.get?.(k) ?? process.env[k] ?? "").trim();

export function parseLead(body) {
  const f = {};
  for (const k of Object.keys(FIELDS)) {
    const v = body?.[k];
    if (typeof v === "string" && v.trim()) f[k] = v.trim().slice(0, MAX);
  }
  if (!f.name) return { error: "חסר שם" };
  if (!f.business) return { error: "חסר שם העסק" };
  if (!/^[0-9+\-\s]{9,15}$/.test(f.phone || "")) return { error: "מספר טלפון לא תקין" };
  if (f.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)) return { error: "כתובת מייל לא תקינה" };
  return { lead: f };
}

export function buildEmail(f, { to, from }) {
  const rows = Object.entries(FIELDS)
    .filter(([k]) => f[k])
    .map(([k, label]) => `<tr><td style="padding:6px 10px;color:#6B6158;white-space:nowrap">${label}</td><td style="padding:6px 10px">${esc(f[k]).replace(/\n/g, "<br>")}</td></tr>`)
    .join("");
  const tel = f.phone.replace(/[^\d+]/g, "");
  const wa = tel.startsWith("0") ? "972" + tel.slice(1) : tel.replace(/^\+/, "");
  return {
    from,
    to: [to],
    ...(f.email ? { reply_to: f.email } : {}),
    subject: `[אתר תפריטון] פנייה חדשה: ${f.business} – ${f.name}`,
    html: `<div dir="rtl" style="font-family:Arial,sans-serif;font-size:15px;color:#1E1A16">
<div style="background:#E8452C;color:#fff;padding:10px 14px;border-radius:8px;font-weight:bold;margin-bottom:12px">📍 מקור הפנייה: אתר תפריטון – www.tafritonline.co.il</div>
<h2 style="color:#1E1A16;margin:0 0 12px">פנייה חדשה מאתר תפריטון</h2>
<table style="border-collapse:collapse">${rows}</table>
<p style="margin-top:16px"><a href="tel:${esc(tel)}">📞 להתקשר</a> · <a href="https://wa.me/${esc(wa)}">💬 וואטסאפ</a></p>
<p style="color:#6B6158;font-size:13px">נשלח מ-www.tafritonline.co.il</p></div>`,
    text: "מקור הפנייה: אתר תפריטון – www.tafritonline.co.il\n\n" + Object.entries(FIELDS).filter(([k]) => f[k]).map(([k, l]) => `${l}: ${f[k]}`).join("\n"),
  };
}

export default async (req) => {
  if (req.method !== "POST") return Response.json({ error: "method" }, { status: 405 });
  let body;
  try { body = await req.json(); } catch { return Response.json({ error: "בקשה לא תקינה" }, { status: 400 }); }
  if (body?.["bot-field"]) return Response.json({ ok: true }); // מלכודת בוטים
  const { lead, error } = parseLead(body);
  if (error) return Response.json({ error }, { status: 400 });

  const key = env("RESEND_API_KEY");
  if (!key) { console.error("RESEND_API_KEY missing"); return Response.json({ error: "השליחה לא זמינה כרגע" }, { status: 503 }); }
  const msg = buildEmail(lead, { to: env("NOTIFY_TO") || "nitzan@ngqa.info", from: env("NOTIFY_FROM") || "אתר תפריטון <site@ngqa.net>" });
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify(msg),
  });
  if (!r.ok) { console.error("resend", r.status, await r.text()); return Response.json({ error: "השליחה נכשלה" }, { status: 502 }); }
  return Response.json({ ok: true });
};

export const config = {
  path: "/api/lead",
  method: ["POST"],
  rateLimit: { windowLimit: 5, windowSize: 60, aggregateBy: ["ip", "domain"] },
};

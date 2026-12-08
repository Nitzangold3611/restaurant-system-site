import { test } from "node:test";
import assert from "node:assert/strict";
import { parseLead, buildEmail } from "../netlify/functions/lead.mjs";

const ok = { name: "דנה", phone: "052-1234567", business: "פיצה דנה", type: "פיצרייה", message: "<b>שלום</b>" };

test("valid lead passes", () => assert.ok(parseLead(ok).lead));
test("missing name / business / bad phone / bad email rejected", () => {
  assert.ok(parseLead({ ...ok, name: "" }).error);
  assert.ok(parseLead({ ...ok, business: " " }).error);
  assert.ok(parseLead({ ...ok, phone: "abc" }).error);
  assert.ok(parseLead({ ...ok, email: "nope" }).error);
});
test("email escapes HTML, sets reply_to only with email, links WhatsApp", () => {
  const m = buildEmail(parseLead(ok).lead, { to: "x@y.z", from: "a <b@c.d>" });
  assert.ok(!m.html.includes("<b>שלום</b>") && m.html.includes("&lt;b&gt;"));
  assert.equal(m.reply_to, undefined);
  assert.ok(m.html.includes("wa.me/972521234567"));
  const m2 = buildEmail(parseLead({ ...ok, email: "d@e.co" }).lead, { to: "x@y.z", from: "a <b@c.d>" });
  assert.equal(m2.reply_to, "d@e.co");
  assert.match(m2.subject, /^\[אתר תפריטון\]/);
  assert.match(m2.subject, /פיצה דנה/);
  assert.ok(m2.html.includes("מקור הפנייה: אתר תפריטון") && m2.text.startsWith("מקור הפנייה: אתר תפריטון"));
});

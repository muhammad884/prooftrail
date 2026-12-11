"use strict";
// Transaction confirmation tests: mocked wallet and chain. No network, no real transactions.
const fs = require("fs"), path = require("path");
const src = fs.readFileSync(path.join(__dirname, "../web/app.js"), "utf8");
const s = src.indexOf("let txBusy = false;"), e = src.indexOf("window.tx = tx;");
if (s < 0 || e < 0) { console.error("FAIL could not locate the transaction code in web/app.js"); process.exit(1); }
const esc = (x) => String(x == null ? "" : x).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function build({ audit, auditFails, statsEvents = 10, adena, address = "g1me" }) {
  const hist = [], routes = [], calls = { adena: 0 };
  const out = { set innerHTML(v) { hist.push(v); }, get innerHTML() { return hist[hist.length - 1]; } };
  const q = async (p) => {
    if (p === "stats") { if (statsEvents === null) throw new Error("rpc down"); return { events: statsEvents }; }
    if (p === "audit") { if (auditFails) throw new Error("rpc down"); return audit; }
    throw new Error("unexpected " + p);
  };
  const win = { adena: { DoContract: async (m) => { calls.adena++; return adena(m); } } };
  const mk = new Function("window", "$", "esc", "q", "sleep", "wallet", "connect", "C", "DEPLOYED", "cmd", "route", "confirmTx", "setTimeout",
    src.slice(s, e) + "\nreturn { tx, matchesCall };");
  const api = mk(win, () => out, esc, q, async () => {}, { address }, async () => {}, { REALM: "gno.land/r/x/y" }, true, () => "gnokey ...", () => routes.push(1), async () => null, (f) => f());
  return { ...api, hist, routes, calls };
}
const reject = async () => ({ status: "failure", message: "The transaction has been rejected by the user." });
let fail = 0; const t = (ok, name) => { console.log((ok ? "PASS " : "FAIL ") + name); if (!ok) fail++; };
(async () => {
  const ARGS = ["My community", "A description"];
  // 1. wallet says rejected, chain recorded exactly this action -> confirmed, no rejection shown while checking
  let h = build({ audit: [{ seq: 11, kind: "community_created", actor: "g1me", subject: 20, detail: "My community" }], adena: reject });
  await h.tx("#o", "CreateCommunity", ARGS);
  t(/Confirming your transaction on Onyx Testnet/.test(h.hist.join("|")), "shows a neutral confirming message");
  t(!h.hist.slice(0, -1).some((x) => /rejected/.test(x)), "does not show the wallet rejection while checking the chain");
  t(/Confirmed on Onyx Testnet: audit event #11/.test(h.hist[h.hist.length - 1]) && h.routes.length === 1, "wallet rejection + matching chain event = confirmed success");
  // 2. same kind, same signer, different detail -> not confirmation
  h = build({ audit: [{ seq: 11, kind: "community_created", actor: "g1me", subject: 20, detail: "Another community" }], adena: reject });
  await h.tx("#o", "CreateCommunity", ARGS);
  t(/Not recorded on-chain/.test(h.hist[h.hist.length - 1]) && !/Confirmed on Onyx/.test(h.hist.join("")), "unrelated event of the same kind is not confirmation");
  // 3. matching event but from another signer, or before the click
  h = build({ audit: [{ seq: 11, kind: "community_created", actor: "g1other", subject: 20, detail: "My community" }, { seq: 9, kind: "community_created", actor: "g1me", subject: 19, detail: "My community" }], adena: reject });
  await h.tx("#o", "CreateCommunity", ARGS);
  t(/Not recorded on-chain/.test(h.hist[h.hist.length - 1]), "other signer or older event is not confirmation");
  // 4. genuine rejection: nothing on chain -> honest message, no success
  h = build({ audit: [], adena: reject });
  await h.tx("#o", "CreateCommunity", ARGS);
  const last = h.hist[h.hist.length - 1];
  t(/Not recorded on-chain/.test(last) && /rejected by the user/.test(last) && /nothing was sent/.test(last) && h.routes.length === 0, "genuine rejection is reported, never as success");
  // 5. audit log unreadable -> outcome unknown, not a failure claim and not a success
  h = build({ audit: [], auditFails: true, adena: reject });
  await h.tx("#o", "CreateCommunity", ARGS);
  t(/Outcome unknown/.test(h.hist[h.hist.length - 1]), "RPC failure while confirming = outcome unknown");
  // 6. could not read stats before sending -> outcome unknown
  h = build({ audit: [], statsEvents: null, adena: reject });
  await h.tx("#o", "CreateCommunity", ARGS);
  t(/Outcome unknown/.test(h.hist[h.hist.length - 1]), "cannot cross-check before sending = outcome unknown");
  // 7. second click while one is in progress -> blocked, wallet called once
  let release; const gate = new Promise((r) => (release = r));
  h = build({ audit: [], adena: async () => { await gate; return { status: "failure", message: "x" }; } });
  const first = h.tx("#o", "CreateCommunity", ARGS);
  await new Promise((r) => setImmediate(r));
  await h.tx("#o", "CreateCommunity", ARGS);
  t(/already being confirmed/.test(h.hist[h.hist.length - 1]) && h.calls.adena === 1, "double click does not send a second transaction");
  release(); await first;
  await h.tx("#o", "CreateCommunity", ARGS);
  t(h.calls.adena === 2, "a new attempt is allowed after the first one finished");
  // 8. matching rules per action
  const m = h.matchesCall;
  const ev = (kind, subject, detail) => ({ kind, actor: "g1me", subject, detail });
  t(m(ev("submitted", 5, "ab".repeat(32)), "g1me", "SubmitContribution", [1, "https://x", "ab".repeat(32), ""]), "submitted matches by evidence hash");
  t(!m(ev("submitted", 5, "cd".repeat(32)), "g1me", "SubmitContribution", [1, "https://x", "ab".repeat(32), ""]), "submitted with another hash does not match");
  t(m(ev("reviewer_added", 3, "g1rev"), "g1me", "AddReviewer", [3, "g1rev"]), "reviewer_added matches community and address");
  t(!m(ev("reviewer_added", 4, "g1rev"), "g1me", "AddReviewer", [3, "g1rev"]), "reviewer_added for another community does not match");
  t(m(ev("task_closed", 7, ""), "g1me", "CloseTask", [7]) && !m(ev("task_closed", 8, ""), "g1me", "CloseTask", [7]), "task_closed matches only the task that was sent");
  t(m(ev("review_rejected", 2, "Not enough"), "g1me", "RejectSubmission", [2, "Not enough"]) && !m(ev("review_accepted", 2, "Not enough"), "g1me", "RejectSubmission", [2, "Not enough"]), "review decision kind must match");
  t(m(ev("review_accepted", 2, "Looks good"), "g1me", "AcceptSubmission", [2, "Looks good"]) && !m(ev("review_rejected", 2, "Looks good"), "g1me", "AcceptSubmission", [2, "Looks good"]), "review_accepted matches AcceptSubmission and a rejection does not");
  t(!m(ev("community_created", 1, "x"), "g1me", "NoSuchFunction", ["x"]), "unknown action never matches");
  console.log(fail ? fail + " FAILED" : "ALL PASSED");
  process.exit(fail ? 1 : 0);
})();

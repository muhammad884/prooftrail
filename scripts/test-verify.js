// Run: node scripts/test-verify.js [path/to/app.js]
// Runs the real web/app.js against a MOCKED RPC. The records below are test fixtures only; the app never contains them.
const fs = require("fs"), vm = require("vm"), path = require("path"), nodeCrypto = require("crypto");
const file = process.argv[2] || path.join(__dirname, "../web/app.js");
const code = fs.readFileSync(file, "utf8");
const ADMIN = "g1admin000000000000000000000000000000000", BOB = "g1bob00000000000000000000000000000000000", CAROL = "g1carol0000000000000000000000000000000000";
const H1 = "a".repeat(64), REALM = "gno.land/r/g1x/prooftrail";
let fails = 0, n = 0;
const base = () => ({
  communities: [{ id: 1, name: "Gno Guild", description: "d", admin: ADMIN, reviewers: [ADMIN], createdAt: 1 }],
  tasks: [{ id: 1, communityId: 1, title: "Write docs", description: "", requirements: "", status: "open", createdBy: ADMIN, createdAt: 2 }],
  submissions: [{ id: 1, taskId: 1, communityId: 1, contributor: BOB, evidenceUrl: "https://github.com/x/y/pull/1", evidenceHash: H1, notes: "done", status: "pending", reviewer: "", reviewReason: "", submittedAt: 3, reviewedAt: 0 }],
  audit: [{ seq: 1, kind: "community_created", actor: ADMIN, subject: 1, detail: "Gno Guild", at: 1 }, { seq: 2, kind: "task_created", actor: ADMIN, subject: 1, detail: "Write docs", at: 2 }, { seq: 3, kind: "submitted", actor: BOB, subject: 1, detail: H1, at: 3 }],
});
const decide = (d, status, reviewer, reason, seq = 4) => { Object.assign(d.submissions[0], { status, reviewer, reviewReason: reason, reviewedAt: 9 }); d.audit.push({ seq, kind: "review_" + status, actor: reviewer, subject: 1, detail: reason, at: 9 }); return d; };

function makeCtx(data, mode) {
  const els = {}, el = (k) => els[k] || (els[k] = { innerHTML: "", value: "", files: [], hidden: false, className: "", textContent: "" });
  const calls = { abci: 0 };
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64");
  const ctx = {
    console, JSON, Promise, Uint8Array, AbortController, TextEncoder, TextDecoder, URL, crypto: nodeCrypto.webcrypto,
    btoa: (s) => Buffer.from(s, "binary").toString("base64"), atob: (s) => Buffer.from(s, "base64").toString("binary"),
    setTimeout: (f) => { Promise.resolve().then(f); return 0; }, clearTimeout() {}, alert() {},
    document: { querySelector: el, getElementById: el }, location: { hash: "#/about", origin: "https://x.example", pathname: "/" }, addEventListener() {},
    fetch: async (_u, o) => {
      const b = JSON.parse(o.body), ok = (r) => ({ ok: true, status: 200, json: async () => r });
      if (b.method === "status") return ok({ result: { node_info: { network: "onyx-1" }, sync_info: { latest_block_height: "777" } } });
      calls.abci++;
      if (mode === "http500") return { ok: false, status: 500, json: async () => ({}) };
      if (mode === "rpcerror") return ok({ result: { response: { ResponseBase: { Error: { "@type": "/std.Err" } } } } });
      if (mode === "notarray") return ok({ result: { response: { ResponseBase: { Data: b64({ error: "unknown path" }) } } } });
      const p = Buffer.from(b.params.data, "base64").toString().split(":api/")[1].split("/")[0];
      const map = { submissions: data.submissions, tasks: data.tasks, communities: data.communities, audit: data.audit, stats: { events: data.audit.length } };
      return ok({ result: { response: { ResponseBase: { Data: b64(map[p] || []) } } } });
    },
  };
  ctx.window = ctx; ctx.window.scrollTo = () => {};
  ctx.window.PT = { REALM, CHAIN_ID: "onyx-1", RPC: "http://rpc", PROXY: "/api/rpc", EXPLORER: "https://onyx.example" };
  vm.createContext(ctx); vm.runInContext(code, ctx);
  return { ctx, els, calls };
}
async function t(name, data, mode, run) {
  n++;
  const { ctx, els, calls } = makeCtx(data, mode);
  await new Promise((r) => setImmediate(r));
  let msg = "";
  const check = (cond, why) => { if (!cond && !msg) msg = why; };
  try { await run(ctx, els, calls, check); } catch (e) { msg = "threw: " + e.message; }
  if (msg) fails++;
  console.log((msg ? "FAIL " : "PASS ") + name + (msg ? "\n   " + msg : ""));
}
const has = (h, s) => h.includes(s), no = (h, s) => !h.includes(s);
const noVerifiedClaim = (h) => !/\bVerified\b|✓|✔/.test(h);

(async () => {
  await t("valid pending submission shows record, 4 separate checks, Not checked", base(), "", async (c, e, k, ok) => {
    const h = await c.verifyPage("1");
    ["Contribution record #1", BOB, "Gno Guild", "Write docs", "github.com", H1, ">found<", "No decision yet", "not checked", "Independent verification", "gnokey query", REALM, "not proof of real-world identity", "It cannot show authorship"].forEach((s) => ok(has(h, s), "missing: " + s));
    ok(noVerifiedClaim(h), "page must not contain a Verified claim"); ok(k.abci === 4, "expected 4 realm reads, got " + k.abci);
  });
  await t("accepted submission: reviewer, reason, authorization derived from audit", decide(base(), "accepted", ADMIN, "looks good"), "", async (c, e, k, ok) => {
    const h = await c.verifyPage("1");
    ["Accepted", ADMIN, "looks good", "was an authorized reviewer", "review_accepted"].forEach((s) => ok(has(h, s), "missing: " + s));
    ok(has(h, 'class="tag accepted"'), "status tag"); ok(noVerifiedClaim(h), "no Verified claim");
  });
  await t("rejected submission keeps reason and shows rejected tag", decide(base(), "rejected", ADMIN, "evidence is not a PR"), "", async (c, e, k, ok) => {
    const h = await c.verifyPage("1");
    ok(has(h, 'class="tag rejected"') && has(h, "Rejected") && has(h, "evidence is not a PR") && has(h, "review_rejected"), "rejected details");
  });
  await t("reviewer removed before deciding -> audit-derived warning", (() => { const d = base(); d.audit.push({ seq: 4, kind: "reviewer_added", actor: ADMIN, subject: 1, detail: CAROL, at: 5 }, { seq: 5, kind: "reviewer_removed", actor: ADMIN, subject: 1, detail: CAROL, at: 6 }); return decide(d, "accepted", CAROL, "late", 6); })(), "", async (c, e, k, ok) => {
    const h = await c.verifyPage("1"); ok(has(h, "does NOT show this address as an authorized reviewer"), "must warn");
  });
  await t("reviewer added before deciding -> authorized", (() => { const d = base(); d.audit.push({ seq: 4, kind: "reviewer_added", actor: ADMIN, subject: 1, detail: CAROL, at: 5 }); return decide(d, "accepted", CAROL, "ok", 5); })(), "", async (c, e, k, ok) => {
    ok(has(await c.verifyPage("1"), "was an authorized reviewer"), "should be authorized");
  });
  await t("missing submission id -> clear 'No submission', not an error", base(), "", async (c, e, k, ok) => {
    const h = await c.verifyPage("99"); ok(has(h, "No submission with ID 99") && no(h, "Contribution record"), "not found text");
  });
  for (const bad of ["abc", "0", "-1", "1.5", "", "1e3", "99999999999999999999", "1 2", "<script>"]) {
    await t(`invalid ID ${JSON.stringify(bad)} -> rejected without any RPC call`, base(), "", async (c, e, k, ok) => {
      const h = await c.verifyPage(bad); ok(has(h, "Invalid submission ID"), "invalid text"); ok(k.abci === 0, "must not call the realm"); ok(no(h, "<script>"), "must escape input");
    });
  }
  for (const mode of ["http500", "rpcerror", "notarray"]) {
    await t(`RPC failure (${mode}) -> 'Could not read', never 'No submission'`, base(), mode, async (c, e, k, ok) => {
      const h = await c.verifyPage("1"); ok(has(h, "Could not read the chain") && has(h, "does not mean the record does not exist") && no(h, "No submission with ID"), "error text"); ok(has(h, "Try again"), "retry");
    });
  }
  await t("missing evidence (no URL, no hash) -> says so, integrity cannot be checked", (() => { const d = base(); Object.assign(d.submissions[0], { evidenceUrl: "", evidenceHash: "" }); return d; })(), "", async (c, e, k, ok) => {
    const h = await c.verifyPage("1");
    ["No evidence link recorded", "No hash recorded", "cannot be checked"].forEach((s) => ok(has(h, s), "missing: " + s)); ok(no(h, "Check hash"), "no checker without a hash");
  });
  await t("invalid recorded hash -> flagged, not checkable", (() => { const d = base(); d.submissions[0].evidenceHash = "XYZ"; return d; })(), "", async (c, e, k, ok) => {
    const h = await c.verifyPage("1"); ok(has(h, "not a valid SHA-256 value") && no(h, "Check hash"), "invalid hash handling");
  });
  await t("missing audit history -> record still shown, nothing invented", (() => { const d = base(); d.audit = []; return d; })(), "", async (c, e, k, ok) => {
    const h = await c.verifyPage("1"); ok(has(h, "No audit events were found") && has(h, "Contribution record #1"), "empty audit text");
    const a = decide(base(), "accepted", ADMIN, "ok"); a.audit = []; return c.verifyPage("1").then(() => makeCtx(a, "").ctx.verifyPage("1")).then((h2) => ok(has(h2, "could not be established") && no(h2, "was an authorized reviewer"), "must not claim authorization without a log"));
  });
  await t("hostile text is escaped; non-https link is not clickable", (() => { const d = base(); Object.assign(d.submissions[0], { notes: "<img src=x onerror=alert(1)>", evidenceUrl: "javascript:alert(1)", contributor: "g1<b>x" }); return d; })(), "", async (c, e, k, ok) => {
    const h = await c.verifyPage("1");
    ok(no(h, "<img src=x") && has(h, "&lt;img"), "notes escaped"); ok(no(h, 'href="javascript:'), "no javascript: link"); ok(has(h, "Not an https link"), "explains text-only"); ok(no(h, "g1<b>x"), "address escaped");
  });
  await t("integrity check: matching bytes -> match; different bytes -> no match", (() => { const d = base(); d.submissions[0].evidenceHash = nodeCrypto.createHash("sha256").update("hello").digest("hex"); return d; })(), "", async (c, e, k, ok) => {
    const want = nodeCrypto.createHash("sha256").update("hello").digest("hex");
    await c.verifyPage("1");
    const g = (id) => c.document.getElementById(id);
    g("vt1").value = "hello"; await c.checkIntegrity("1", want); ok(g("ci1").textContent === "match" && has(g("vo1").innerHTML, "integrity check only"), "match");
    g("vt1").value = "hellp"; await c.checkIntegrity("1", want); ok(g("ci1").textContent === "no match" && has(g("vo1").innerHTML, "No match"), "no match");
    g("vt1").value = ""; await c.checkIntegrity("1", want); ok(has(g("vo1").innerHTML, "Add the evidence first"), "empty input");
  });
  await t("route #/verify/1 renders through the real router; History links to it", decide(base(), "accepted", ADMIN, "ok"), "", async (c, e, k, ok) => {
    c.location.hash = "#/verify/1"; await c.route(); ok(has(e["#app"].innerHTML, "Contribution record #1"), "router wiring");
    c.location.hash = "#/verify/xyz"; await c.route(); ok(has(e["#app"].innerHTML, "Invalid submission ID"), "router invalid");
    c.location.hash = "#/verify"; await c.route(); ok(has(e["#app"].innerHTML, "Invalid submission ID"), "router no id");
    c.location.hash = "#/history"; await c.route(); ok(has(e["#app"].innerHTML, 'href="#/verify/1"'), "history links to proof page");
  });
  console.log(`${n - fails}/${n} passed` + (fails ? `, ${fails} FAILED` : ""));
  console.log(fails ? "SOME FAILED" : "ALL PASSED"); process.exit(fails ? 1 : 0);
})();

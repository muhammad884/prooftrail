// Run: node scripts/test-profile.js [path/to/app.js]
// Runs the real web/app.js against a MOCKED RPC. The records below are test fixtures only; the app never contains them.

const fs = require("fs"), vm = require("vm"), path = require("path"), nodeCrypto = require("crypto");
const file = process.argv[2] || path.join(__dirname, "../web/app.js");
const code = fs.readFileSync(file, "utf8");
const REALM = "gno.land/r/g1x/prooftrail";
let fails = 0, n = 0;
function makeCtx(data, mode, extra) {
  const els = {}, el = (k) => els[k] || (els[k] = { innerHTML: "", value: "", files: [], hidden: false, className: "", textContent: "" });
  const calls = { abci: 0, adena: [] }, b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64");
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
      const [, pth] = Buffer.from(b.params.data, "base64").toString().split(":api/"), parts = pth.split("/");
      let out = [];
      if (parts[0] === "tasks") out = data.tasks; else if (parts[0] === "communities") out = data.communities; else if (parts[0] === "audit") out = data.audit || [];
      else if (parts[0] === "stats") out = { communities: data.communities.length, tasks: data.tasks.length, submissions: data.submissions.length, events: (data.audit || []).length };
      else if (parts[0] === "submissions") out = parts[1] === "contributor" ? data.submissions.filter((s) => s.contributor === parts[2]) : data.submissions;
      return ok({ result: { response: { ResponseBase: { Data: b64(out) } } } });
    },
  };
  ctx.window = ctx; ctx.window.scrollTo = () => {};
  ctx.window.PT = { REALM, CHAIN_ID: "onyx-1", RPC: "http://rpc", PROXY: "/api/rpc", EXPLORER: "https://onyx.example" };
  ctx.window.adena = { AddEstablish: async () => ({ status: "success" }), SwitchNetwork: async () => ({}), GetAccount: async () => ({ status: "success", data: { address: ctx.window.__me || "", chainId: "onyx-1" } }), DoContract: async (x) => { calls.adena.push(x); return { status: "failure", message: "test stop" }; } };
  if (extra) extra(ctx);
  vm.createContext(ctx); vm.runInContext(code, ctx);
  return { ctx, els, calls };
}
async function t(name, data, mode, run, extra) {
  n++;
  const { ctx, els, calls } = makeCtx(data, mode, extra);
  await new Promise((r) => setImmediate(r));
  let msg = ""; const check = (c, why) => { if (!c && !msg) msg = why; };
  try { await run(ctx, els, calls, check); } catch (e) { msg = "threw: " + e.message; }
  if (msg) fails++;
  console.log((msg ? "FAIL " : "PASS ") + name + (msg ? "\n   " + msg : ""));
}
const has = (h, s) => h.includes(s), no = (h, s) => !h.includes(s);

const A = (c) => "g1" + c.repeat(38), ADMIN = A("a"), BOB = A("b"), CAROL = A("c");
const base = () => ({
  communities: [{ id: 1, name: "Gno Guild", description: "", admin: ADMIN, reviewers: [ADMIN], createdAt: 1 }, { id: 2, name: "Other Guild", description: "", admin: ADMIN, reviewers: [ADMIN], createdAt: 1 }],
  tasks: [{ id: 1, communityId: 1, title: "Write docs", status: "open" }, { id: 2, communityId: 1, title: "Fix bug", status: "open" }, { id: 3, communityId: 2, title: "Design logo", status: "open" }],
  submissions: [
    { id: 1, taskId: 1, communityId: 1, contributor: BOB, evidenceUrl: "https://github.com/x/y/pull/1", evidenceHash: "a".repeat(64), notes: "", status: "accepted", reviewer: ADMIN, reviewReason: "ok", submittedAt: 10, reviewedAt: 11 },
    { id: 2, taskId: 2, communityId: 1, contributor: BOB, evidenceUrl: "https://github.com/x/y/pull/2", evidenceHash: "b".repeat(64), notes: "", status: "rejected", reviewer: ADMIN, reviewReason: "no", submittedAt: 12, reviewedAt: 13 },
    { id: 3, taskId: 3, communityId: 2, contributor: BOB, evidenceUrl: "https://github.com/x/y/pull/3", evidenceHash: "c".repeat(64), notes: "", status: "pending", reviewer: "", reviewReason: "", submittedAt: 30, reviewedAt: 0 },
    { id: 4, taskId: 1, communityId: 1, contributor: CAROL, evidenceUrl: "https://github.com/x/y/pull/4", evidenceHash: "d".repeat(64), notes: "", status: "accepted", reviewer: ADMIN, reviewReason: "", submittedAt: 14, reviewedAt: 15 },
  ],
  audit: [],
});
const noBadWords = (h) => !/reputation|\bVerified\b|✓|✔/.test(h);
(async () => {
  await t("valid profile: counts, grouping, order, links, disclaimers", base(), "", async (c, e, k, ok) => {
    const h = await c.profilePage(BOB);
    ["Contributor profile", BOB, "not proof of real-world identity", "<b>1</b><span>accepted</span>", "<b>1</b><span>pending</span>", "<b>1</b><span>rejected</span>", "Gno Guild", "Other Guild", 'href="#/verify/1"', 'href="#/verify/3"', 'href="#/task/1"', "Write docs", "Timeline", "not a rating", "listed so the history is complete"].forEach((s) => ok(has(h, s), "missing: " + s));
    ok(h.indexOf("Other Guild") < h.indexOf("Gno Guild"), "community with the latest activity comes first");
    ok(no(h, "Submission #4"), "another contributor's record must not appear"); ok(noBadWords(h), "no rating/Verified wording");
    ok(h.indexOf("#2 rejected") < h.indexOf("#1 accepted") || has(h, "#2 rejected"), "timeline shows decisions");
  });
  await t("profile with no contributions -> empty state, no invented data", base(), "", async (c, e, k, ok) => {
    const h = await c.profilePage(A("d")); ok(has(h, "No contributions from this address") && no(h, 'class="stats"'), "empty state");
  });
  await t("only accepted records -> no rejected note", (() => { const d = base(); d.submissions = d.submissions.filter((s) => s.id === 4); return d; })(), "", async (c, e, k, ok) => {
    const h = await c.profilePage(CAROL); ok(no(h, "listed so the history is complete") && has(h, "<b>0</b><span>rejected</span>"), "no rejected note");
  });
  for (const bad of ["abc", "g1", "G1" + "a".repeat(38), "g1" + "a".repeat(39), "g1" + "a".repeat(37), "g1" + "a".repeat(37) + "/", "g1<script>alert(1)</script>", "x".repeat(40), "g1" + "A".repeat(38)]) {
    await t("invalid address " + JSON.stringify(bad.slice(0, 24)) + " -> rejected without any RPC call", base(), "", async (c, e, k, ok) => {
      const h = await c.profilePage(bad); ok(has(h, "Invalid address"), "invalid text"); ok(k.abci === 0, "must not call the realm"); ok(no(h, "<script>"), "escaped");
    });
  }
  await t("no address and no wallet -> asks to connect, no RPC call", base(), "", async (c, e, k, ok) => {
    const h = await c.profilePage(""); ok(has(h, "Connect a wallet") && k.abci === 0, "prompt");
  });
  await t("no address with a connected wallet -> shows own profile", base(), "", async (c, e, k, ok) => {
    c.window.__me = BOB; await c.connect(); const h = await c.profilePage("");
    ok(has(h, BOB) && has(h, "You are connected with this address") && has(h, "<b>1</b><span>accepted</span>"), "own profile");
  });
  await t("RPC failure -> 'Could not read', never 'no contributions'", base(), "http500", async (c, e, k, ok) => {
    const h = await c.profilePage(BOB); ok(has(h, "Could not read the chain") && has(h, "does not mean the address has no contributions") && no(h, "No contributions from"), "error text"); ok(has(h, "Try again"), "retry");
  });
  await t("hostile community/task names are escaped", (() => { const d = base(); d.communities[0].name = "<img src=x onerror=alert(1)>"; d.tasks[0].title = "<b>t</b>"; return d; })(), "", async (c, e, k, ok) => {
    const h = await c.profilePage(BOB); ok(no(h, "<img src=x") && has(h, "&lt;img") && no(h, "<b>t</b>"), "escaped");
  });
  await t("router: #/u/<addr> and the old #/builder/<addr> both work; nav has a profile link when connected", base(), "", async (c, e, k, ok) => {
    c.location.hash = "#/u/" + BOB; await c.route(); ok(has(e["#app"].innerHTML, "Contributor profile") && has(e["#app"].innerHTML, "Gno Guild"), "#/u");
    c.location.hash = "#/builder/" + BOB; await c.route(); ok(has(e["#app"].innerHTML, "Contributor profile"), "#/builder alias");
    c.location.hash = "#/u/nope"; await c.route(); ok(has(e["#app"].innerHTML, "Invalid address"), "router invalid");
    c.window.__me = BOB; await c.connect(); ok(has(e["#tabs"].innerHTML, "#/u/" + BOB), "profile link in the More menu");
  });
  await t("History and the proof page link contributors to #/u/", (() => { const d = base(); d.audit = [{ seq: 1, kind: "community_created", actor: ADMIN, subject: 1, detail: "Gno Guild", at: 1 }]; return d; })(), "", async (c, e, k, ok) => {
    c.location.hash = "#/history"; await c.route(); ok(has(e["#app"].innerHTML, 'href="#/u/' + BOB), "history card links to the profile");
    ok(has(await c.verifyPage("1"), 'href="#/u/' + BOB), "proof page links to the profile");
  });
  console.log(`${n - fails}/${n} passed` + (fails ? `, ${fails} FAILED` : "")); console.log(fails ? "SOME FAILED" : "ALL PASSED"); process.exit(fails ? 1 : 0);
})();

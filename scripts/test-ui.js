// Run: node scripts/test-ui.js [path/to/app.js]
// Navigation and confirmation tests against the real web/app.js with a MOCKED wallet and RPC.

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

const A = (c) => "g1" + c.repeat(38), ME = A("m");
const data = () => ({ communities: [], tasks: [], submissions: [], audit: [] });
const tabsOf = (h) => [...h.matchAll(/<a href="([^"]+)" class="tab ([^"]*)"/g)].map((m) => [m[1], m[2].trim()]);
(async () => {
  await t("tab bar: 4 tabs + More; top bar lists every page", data(), "", async (c, e, k, ok) => {
    c.location.hash = "#/"; c.nav(); const tb = e["#tabs"].innerHTML;
    ok(tabsOf(tb).length === 4 && has(tb, 'id="moreBtn"') && has(tb, ">More<"), "4 tabs and a More button");
    ["#/dashboard", "#/community", "#/about"].forEach((p) => ok(has(tb, 'href="' + p + '"'), "More menu has " + p));
    ok(no(tb, "My profile"), "no profile link before connecting"); ok(has(tb, 'id="more" hidden'), "More menu starts closed");
    const top = e["#nav"].innerHTML; ["Home", "Tasks", "Review", "History", "Dashboard", "Community", "About"].forEach((n) => ok(has(top, ">" + n + "<"), "top bar has " + n));
  });
  const cases = [["#/", "#/"], ["#/tasks", "#/tasks"], ["#/task/3", "#/tasks"], ["#/submit/3", "#/tasks"], ["#/review", "#/review"], ["#/history", "#/history"], ["#/verify/9", "#/history"]];
  for (const [hash, tab] of cases) await t("active tab for " + hash + " is " + tab, data(), "", async (c, e, k, ok) => {
    c.location.hash = hash; c.nav(); const on = tabsOf(e["#tabs"].innerHTML).filter(([, cls]) => cls.includes("on")).map(([h]) => h);
    ok(on.length === 1 && on[0] === tab, "active tabs: " + JSON.stringify(on));
  });
  await t("a page outside the tabs (#/about) highlights no tab", data(), "", async (c, e, k, ok) => { c.location.hash = "#/about"; c.nav(); ok(tabsOf(e["#tabs"].innerHTML).every(([, cls]) => !cls.includes("on")), "no tab active"); });
  await t("More menu toggles and the profile link appears after connecting", data(), "", async (c, e, k, ok) => {
    const g = (i) => c.document.getElementById(i); c.nav(); g("more").hidden = true; c.toggleMore(); ok(g("more").hidden === false, "opens"); c.toggleMore(); ok(g("more").hidden === true, "closes");
    c.window.__me = ME; await c.connect(); ok(has(e["#tabs"].innerHTML, 'href="#/u/' + ME + '"'), "profile link");
  });
  const fill = (c, vals) => Object.entries(vals).forEach(([k, v]) => { c.document.getElementById(k).value = v; });
  const reject = (c, id) => c.confirmAct("#o" + id, "RejectSubmission", ["i" + id, "r" + id], "Reject submission #{0}? This is recorded on-chain and cannot be undone.", () => (c.document.getElementById("r" + id).value.trim().length >= 3 ? "" : "A reason of at least 3 characters is required to reject."));
  await t("Reject without a reason: error shown, no dialog, wallet never called", data(), "", async (c, e, k, ok) => {
    fill(c, { i5: "5", r5: "" }); reject(c, 5); ok(has(e["#o5"].innerHTML, "at least 3 characters"), "error"); ok(c.document.getElementById("sheet").hidden !== false || c.document.getElementById("sheet").innerHTML === "", "no dialog"); ok(k.adena.length === 0, "wallet untouched");
  });
  await t("a stale 'reason required' message is cleared once the reason is filled", data(), "", async (c, e, k, ok) => {
    fill(c, { i5: "5", r5: "" }); reject(c, 5); ok(has(e["#o5"].innerHTML, "at least 3 characters"), "error shown first");
    fill(c, { r5: "because" }); reject(c, 5); ok(e["#o5"].innerHTML === "", "error must be cleared, got: " + e["#o5"].innerHTML); c.sheetNo();
  });
  await t("Reject with a reason: dialog first; Cancel sends nothing", data(), "", async (c, e, k, ok) => {
    fill(c, { i5: "5", r5: "not a PR" }); reject(c, 5); const sh = c.document.getElementById("sheet");
    ok(sh.hidden === false && has(sh.innerHTML, "Reject submission #5") && has(sh.innerHTML, "cannot be undone") && has(sh.innerHTML, 'role="dialog"'), "dialog content"); ok(k.adena.length === 0, "nothing sent before confirming");
    c.sheetNo(); ok(sh.hidden === true && sh.innerHTML === "", "dialog closed"); ok(k.adena.length === 0, "Cancel sends nothing");
  });
  await t("Reject confirmed: exactly one wallet request with the right function and arguments", data(), "", async (c, e, k, ok) => {
    c.window.__me = ME; fill(c, { i5: "5", r5: "not a PR" }); reject(c, 5); c.sheetYes(); await new Promise((r) => setImmediate(r)); await new Promise((r) => setImmediate(r));
    ok(k.adena.length === 1, "wallet calls: " + k.adena.length); const v = k.adena[0] && k.adena[0].messages[0].value;
    ok(v && v.func === "RejectSubmission" && JSON.stringify(v.args) === JSON.stringify(["5", "not a PR"]), "function/args: " + JSON.stringify(v));
  });
  const close = (c) => c.confirmAct("#o4", "CloseTask", ["xt"], "Close task #{0}? Contributors will no longer be able to submit to it.", () => (/^[1-9][0-9]*$/.test(c.document.getElementById("xt").value.trim()) ? "" : "Enter a valid task ID."));
  await t("Close task: invalid ID blocked; valid ID asks first, then sends once", data(), "", async (c, e, k, ok) => {
    fill(c, { xt: "abc" }); close(c); ok(has(e["#o4"].innerHTML, "valid task ID") && k.adena.length === 0, "invalid blocked");
    c.window.__me = ME; fill(c, { xt: "7" }); close(c); ok(has(c.document.getElementById("sheet").innerHTML, "Close task #7") && k.adena.length === 0, "asks first");
    c.sheetYes(); await new Promise((r) => setImmediate(r)); await new Promise((r) => setImmediate(r)); ok(k.adena.length === 1 && k.adena[0].messages[0].value.func === "CloseTask", "sent once after confirming");
  });
  await t("the real Review and Community views use the confirmation (no direct Reject/Close buttons left)", (() => { const d = data(); d.communities = [{ id: 1, name: "G", description: "", admin: ME, reviewers: [ME], createdAt: 1 }]; d.submissions = [{ id: 5, taskId: 1, communityId: 1, contributor: A("b"), evidenceUrl: "https://a.example.com/x", evidenceHash: "a".repeat(64), notes: "", status: "pending", reviewer: "", reviewReason: "", submittedAt: 1, reviewedAt: 0 }]; return d; })(), "", async (c, e, k, ok) => {
    c.location.hash = "#/review"; await c.route(); const r = e["#app"].innerHTML; ok(has(r, "confirmAct('#o5','RejectSubmission'") && no(r, "act('#o5','RejectSubmission'"), "review uses confirmAct");
    c.location.hash = "#/community"; await c.route(); const m = e["#app"].innerHTML; ok(has(m, "confirmAct('#o4','CloseTask'") && no(m, "act('#o4','CloseTask'"), "community uses confirmAct");
  });
  console.log(`${n - fails}/${n} passed` + (fails ? `, ${fails} FAILED` : "")); console.log(fails ? "SOME FAILED" : "ALL PASSED"); process.exit(fails ? 1 : 0);
})();

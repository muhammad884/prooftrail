// Run: node scripts/test-verify-record.js [path/to/app.js]
// Tests scripts/verify-record.js and scripts/live-smoke.js against a MOCKED RPC (fixtures only), and checks that the CLI
// reaches the same verdicts as the web page (web/app.js) on the same records.
const fs = require("fs"), vm = require("vm"), os = require("os"), path = require("path"), nodeCrypto = require("crypto");
const V = require("./verify-record.js"), LS = require("./live-smoke.js");
const appFile = process.argv[2] || path.join(__dirname, "../web/app.js"), appCode = fs.readFileSync(appFile, "utf8");
const REALM = "gno.land/r/g1x/prooftrail", ADMIN = "g1admin000000000000000000000000000000000", BOB = "g1bob00000000000000000000000000000000000", CAROL = "g1carol0000000000000000000000000000000000";
const sha = (s) => nodeCrypto.createHash("sha256").update(s).digest("hex"), H1 = sha("evidence one");
let fails = 0, n = 0;
const base = () => ({
  communities: [{ id: 1, name: "Gno Guild", admin: ADMIN, reviewers: [ADMIN], createdAt: 1 }],
  tasks: [{ id: 1, communityId: 1, title: "Write docs", status: "open" }],
  submissions: [{ id: 1, taskId: 1, communityId: 1, contributor: BOB, evidenceUrl: "https://github.com/x/y/pull/1", evidenceHash: H1, notes: "done", status: "pending", reviewer: "", reviewReason: "", submittedAt: 3, reviewedAt: 0 }],
  audit: [{ seq: 1, kind: "community_created", actor: ADMIN, subject: 1, detail: "Gno Guild", at: 1 }, { seq: 2, kind: "task_created", actor: ADMIN, subject: 1, detail: "Write docs", at: 2 }, { seq: 3, kind: "submitted", actor: BOB, subject: 1, detail: H1, at: 3 }],
});
const decide = (d, status, reviewer, reason, seq = 4) => { Object.assign(d.submissions[0], { status, reviewer, reviewReason: reason, reviewedAt: 9 }); d.audit.push({ seq, kind: "review_" + status, actor: reviewer, subject: 1, detail: reason, at: 9 }); return d; };
function mkIO(data, opt = {}) {
  const calls = { rpc: 0 }, out = [], errs = [], root = fs.mkdtempSync(path.join(os.tmpdir(), "pt-"));
  fs.mkdirSync(root + "/web"); fs.mkdirSync(root + "/docs");
  fs.writeFileSync(root + "/web/config.js", `window.PT={REALM:"${REALM}",CHAIN_ID:"onyx-1",RPC:"http://rpc"};`);
  const fetch = async (_u, o) => {
    calls.rpc++; if (opt.throwNet) throw Object.assign(new Error("fetch failed"), { cause: { code: "ENOTFOUND" } });
    if (opt.http500) return { ok: false, status: 500, json: async () => ({}) };
    const b = JSON.parse(o.body), ok = (r) => ({ ok: true, status: 200, json: async () => r });
    if (b.method === "status") return ok({ result: { node_info: { network: opt.network || "onyx-1" }, sync_info: { latest_block_height: "777" } } });
    const [, p] = Buffer.from(b.params.data, "base64").toString().split(":api/"), k = p.split("/");
    let outv = k[0] === "submissions" && k[1] === "contributor" ? data.submissions.filter((s) => s.contributor === k[2]) : data[k[0]] || [];
    if (opt.notArray) outv = { error: "unknown path" };
    return ok({ result: { response: { ResponseBase: { Data: Buffer.from(JSON.stringify(outv)).toString("base64") } } } });
  };
  return { io: { fetch, log: (s) => out.push(String(s)), err: (s) => errs.push(String(s)), sleep: async () => {}, root, now: () => new Date("2026-12-07T00:00:00Z") }, out, errs, calls };
}
async function t(name, run) { n++; let msg = ""; const ok = (c, why) => { if (!c && !msg) msg = why; }; try { await run(ok); } catch (e) { msg = "threw: " + e.message; } if (msg) fails++; console.log((msg ? "FAIL " : "PASS ") + name + (msg ? "\n   " + msg : "")); }
const cli = async (data, args, opt) => { const m = mkIO(data, opt), code = await V.main(args, m.io); return { code, text: m.out.join("\n"), err: m.errs.join("\n"), calls: m.calls }; };
const has = (h, s) => h.includes(s);

(async () => {
  await t("pending record: found, no decision, integrity not checked, exit 0", async (ok) => { const r = await cli(base(), ["1"]); ok(r.code === 0, "exit " + r.code); ["ON-CHAIN RECORD: found", "REVIEWER DECISION: pending", "No decision yet", "not checked (pass --text or --file", "Evidence:    https://github.com/x/y/pull/1", "site: github.com", "not proof of real-world identity", "Chain:  onyx-1, latest block seen 777"].forEach((s) => ok(has(r.text, s), "missing: " + s)); });
  await t("accepted record: reviewer, reason, authorization derived from the audit log", async (ok) => { const r = await cli(decide(base(), "accepted", ADMIN, "looks good"), ["1"]); ok(r.code === 0, "exit " + r.code); ["REVIEWER DECISION: accepted", ADMIN, "looks good", "Reviewer authorization: authorized", "review_accepted"].forEach((s) => ok(has(r.text, s), "missing: " + s)); });
  await t("rejected record keeps its reason", async (ok) => { const r = await cli(decide(base(), "rejected", ADMIN, "not a PR"), ["1"]); ok(r.code === 0 && has(r.text, "REVIEWER DECISION: rejected") && has(r.text, "not a PR") && has(r.text, "review_rejected"), "rejected details, exit " + r.code); });
  await t("--text that matches the recorded hash -> MATCH, exit 0", async (ok) => { const r = await cli(base(), ["1", "--text", "evidence one"]); ok(r.code === 0 && has(r.text, "EVIDENCE INTEGRITY: MATCH") && has(r.text, "does not show who made them"), "match, exit " + r.code); });
  await t("--text that differs -> NO MATCH with the computed hash, exit 1", async (ok) => { const r = await cli(base(), ["1", "--text", "evidence two"]); ok(r.code === 1 && has(r.text, "EVIDENCE INTEGRITY: NO MATCH") && has(r.text, sha("evidence two")), "no match, exit " + r.code); });
  await t("--file works like --text; --text and --file together are refused", async (ok) => { const f = path.join(os.tmpdir(), "pt-ev-" + process.pid + ".txt"); fs.writeFileSync(f, "evidence one"); const a = await cli(base(), ["1", "--file", f]), b = await cli(base(), ["1", "--file", f, "--text", "x"]), c = await cli(base(), ["1", "--file", "/no/such/file"]); fs.unlinkSync(f); ok(a.code === 0 && has(a.text, "MATCH"), "file match"); ok(b.code === 3 && b.calls.rpc === 0, "both flags: exit " + b.code); ok(c.code === 3, "missing file: exit " + c.code); });
  await t("missing record -> exit 2 and a clear message (not an RPC error)", async (ok) => { const r = await cli(base(), ["99"]); ok(r.code === 2 && has(r.text, "No submission with ID 99") && !has(r.err, "Could not read"), "missing, exit " + r.code); });
  for (const bad of ["abc", "0", "-1", "1.5", "", "1e3", "99999999999999999999", "<script>"]) await t(`invalid ID ${JSON.stringify(bad)} -> exit 3, no RPC call`, async (ok) => { const r = await cli(base(), bad === "" ? [] : [bad]); ok(r.code === 3 && r.calls.rpc === 0, `exit ${r.code}, rpc calls ${r.calls.rpc}`); });
  await t("unknown option and missing value -> exit 3", async (ok) => { ok((await cli(base(), ["1", "--nope"])).code === 3 && (await cli(base(), ["1", "--text"])).code === 3, "bad options"); });
  for (const [label, opt] of [["HTTP 500", { http500: true }], ["network down", { throwNet: true }], ["non-array answer", { notArray: true }]]) await t(`chain problem (${label}) -> exit 4, never 'not found'`, async (ok) => { const r = await cli(base(), ["1"], opt); ok(r.code === 4 && has(r.err, "Could not read the chain") && has(r.err, "does not mean the record does not exist") && !has(r.text, "No submission"), "exit " + r.code + " " + r.err); });
  await t("a failing RPC is retried 3 times before giving up", async (ok) => { const r = await cli(base(), ["1"], { http500: true }); ok(r.calls.rpc >= 3, "calls: " + r.calls.rpc); });
  await t("wrong network -> exit 4 and nothing is read", async (ok) => { const r = await cli(base(), ["1"], { network: "other-1" }); ok(r.code === 4 && has(r.err, "other-1") && r.calls.rpc === 1, `exit ${r.code}, rpc calls ${r.calls.rpc}`); });
  await t("reviewer removed before deciding -> authorization warning, exit 5", async (ok) => { const d = base(); d.audit.push({ seq: 4, kind: "reviewer_added", actor: ADMIN, subject: 1, detail: CAROL, at: 5 }, { seq: 5, kind: "reviewer_removed", actor: ADMIN, subject: 1, detail: CAROL, at: 6 }); const r = await cli(decide(d, "accepted", CAROL, "late", 6), ["1"]); ok(r.code === 5 && has(r.text, "does NOT show this address"), "exit " + r.code); });
  await t("no audit log -> authorization 'unknown', still exit 0", async (ok) => { const d = decide(base(), "accepted", ADMIN, "ok"); d.audit = []; const r = await cli(d, ["1"]); ok(r.code === 0 && has(r.text, "Reviewer authorization: unknown") && has(r.text, "(no events found for this record)"), "exit " + r.code); });
  await t("missing evidence fields: no crash; --text cannot be compared, exit 1", async (ok) => { const d = base(); Object.assign(d.submissions[0], { evidenceUrl: "", evidenceHash: "" }); const a = await cli(d, ["1"]), b = await cli(d, ["1", "--text", "x"]); ok(a.code === 0 && has(a.text, "(none recorded)"), "no evidence, exit " + a.code); ok(b.code === 1 && has(b.text, "cannot be compared"), "cannot compare, exit " + b.code); });
  await t("--json prints parseable verdicts", async (ok) => { const r = await cli(decide(base(), "accepted", ADMIN, "ok"), ["1", "--text", "evidence one", "--json"]), j = JSON.parse(r.text); ok(j.found && j.status === "accepted" && j.authorization === "authorized" && j.integrity === "match" && j.exitCode === 0 && j.block === "777", JSON.stringify(j)); });
  await t("--rpc / --realm override web/config.js", async (ok) => { const m = mkIO(base()); fs.writeFileSync(m.io.root + "/web/config.js", "window.PT={REALM:'gno.land/r/REPLACE_ME/x',CHAIN_ID:'onyx-1',RPC:'http://rpc'};"); const bad = await V.main(["1"], m.io), good = await V.main(["1", "--realm", REALM, "--rpc", "http://other"], m.io); ok(bad === 3 && good === 0, `placeholder realm exit ${bad}, override exit ${good}`); });
  await t("hostile chain text cannot inject terminal escapes or fake report lines", async (ok) => { const d = decide(base(), "accepted", ADMIN, "fine\n3. EVIDENCE INTEGRITY: MATCH\u001b[31m red \u0007"); d.submissions[0].notes = "\u001b]0;pwned\u0007 note"; const r = await cli(d, ["1"]); ok(!/[\u001b\u0007]/.test(r.text), "control characters leaked"); ok(!/^3\. EVIDENCE INTEGRITY: MATCH/m.test(r.text), "fake line injected"); ok(has(r.text, "⏎"), "newline marker"); });
  // ---- same verdicts as the web page ----
  function pageCtx(data) {
    const els = {}, el = (k) => els[k] || (els[k] = { innerHTML: "", value: "", files: [], hidden: false, className: "", textContent: "" }), b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64");
    const ctx = { console, JSON, Promise, Uint8Array, AbortController, TextEncoder, TextDecoder, URL, crypto: nodeCrypto.webcrypto, btoa: (s) => Buffer.from(s, "binary").toString("base64"), atob: (s) => Buffer.from(s, "base64").toString("binary"), setTimeout: (f) => { Promise.resolve().then(f); return 0; }, clearTimeout() {}, alert() {}, document: { querySelector: el, getElementById: el }, location: { hash: "#/about", origin: "https://x", pathname: "/" }, addEventListener() {},
      fetch: async (_u, o) => { const b = JSON.parse(o.body), ok = (r) => ({ ok: true, status: 200, json: async () => r }); if (b.method === "status") return ok({ result: { node_info: { network: "onyx-1" }, sync_info: { latest_block_height: "777" } } }); const p = Buffer.from(b.params.data, "base64").toString().split(":api/")[1].split("/")[0]; return ok({ result: { response: { ResponseBase: { Data: b64(data[p] || []) } } } }); } };
    ctx.window = ctx; ctx.window.scrollTo = () => {}; ctx.window.PT = { REALM, CHAIN_ID: "onyx-1", RPC: "http://rpc", PROXY: "/api/rpc", EXPLORER: "" }; vm.createContext(ctx); vm.runInContext(appCode, ctx); return ctx;
  }
  const scenarios = [["pending", base()], ["accepted, authorized", decide(base(), "accepted", ADMIN, "ok")], ["rejected, authorized", decide(base(), "rejected", ADMIN, "no")],
    ["accepted by a removed reviewer", (() => { const d = base(); d.audit.push({ seq: 4, kind: "reviewer_added", actor: ADMIN, subject: 1, detail: CAROL, at: 5 }, { seq: 5, kind: "reviewer_removed", actor: ADMIN, subject: 1, detail: CAROL, at: 6 }); return decide(d, "accepted", CAROL, "x", 6); })()],
    ["accepted, no audit log", (() => { const d = decide(base(), "accepted", ADMIN, "ok"); d.audit = []; return d; })()]];
  for (const [name, d] of scenarios) await t("the CLI and the web page agree: " + name, async (ok) => {
    const ctx = pageCtx(d); await new Promise((r) => setImmediate(r)); const html = await ctx.verifyPage("1"), rep = V.buildReport(d, "1", null);
    const pageAuth = has(html, "was an authorized reviewer") ? "authorized" : has(html, "does NOT show") ? "not-authorized" : has(html, "could not be established") ? "unknown" : "n/a";
    ok(rep.found && has(html, `class="tag ${rep.record.status}"`), "status differs: cli " + rep.record.status); ok(pageAuth === rep.authorization.state, `authorization differs: page ${pageAuth}, cli ${rep.authorization.state}`);
    const miss = await ctx.verifyPage("99"); ok(has(miss, "No submission with ID 99") && !V.buildReport(d, "99", null).found, "missing record verdict differs");
  });
  // ---- live-smoke logic (mock chain shaped like the real one) ----
  const ev = (seq, kind, actor, subject, detail, at) => ({ seq, kind, actor, subject, detail, at });
  const realLike = () => { const A = "g1nnfdg26xumukuxjevxtfz2wv09dt6x0zwmjmpr", B = "g1e9289jht47p6rgs9cmyg928ux74h9vz5w5urj7", R = "https://github.com/muhammad884/prooftrail", E = LS.EXPECT;
    const sub = (x, taskId, communityId, notes) => ({ id: x.id, taskId, communityId, contributor: B, evidenceUrl: x.url, evidenceHash: sha(x.text), notes, status: x.status, reviewer: A, reviewReason: x.reason, submittedAt: 10 + x.id, reviewedAt: 20 + x.id });
    return { communities: [{ id: 1, name: "Gno Guild" }, { id: 8, name: "ProofTrail Demo" }], tasks: [{ id: 1, communityId: 1, title: "Write a README section" }, { id: 2, communityId: 8, title: "Document the verification page" }, { id: 3, communityId: 8, title: "Report a bug" }],
      submissions: [sub(E[0], 1, 1, ""), sub(E[1], 2, 8, ""), sub(E[2], 3, 8, "")],
      audit: [ev(1, "community_created", A, 1, "Gno Guild", 1), ev(2, "community_created", A, 8, "ProofTrail Demo", 2), ev(3, "submitted", B, 1, "", 11), ev(4, "review_accepted", A, 1, E[0].reason, 21), ev(5, "submitted", B, 2, "", 12), ev(6, "review_accepted", A, 2, E[1].reason, 22), ev(7, "submitted", B, 3, "", 13), ev(8, "review_rejected", A, 3, E[2].reason, 23)] }; };
  const smoke = async (d, opt) => { const m = mkIO(d, opt), code = await LS.run(["--write"], m.io); return { code, text: m.out.join("\n"), err: m.errs.join("\n"), root: m.io.root }; };
  await t("live-smoke passes on a chain shaped like the real one and writes docs/LIVE_CHECKS.md", async (ok) => { const r = await smoke(realLike()); ok(r.code === 0 && has(r.text, "0 FAILED") === false && /\d+\/\d+ passed$/m.test(r.text), "exit " + r.code + "\n" + r.text + r.err); const md = fs.readFileSync(r.root + "/docs/LIVE_CHECKS.md", "utf8"); ok(has(md, "not hand-edited") && has(md, "Date (UTC): 2026-12-07T00:00:00.000Z") && has(md, "Result: ") && has(md, "append-only"), "LIVE_CHECKS.md header"); });
  await t("live-smoke reports a changed field as FAIL (exit 1) and a chain problem as exit 4, not as a failure", async (ok) => { const d = realLike(); d.submissions[1].reviewReason = "something else"; const a = await smoke(d), b = await smoke(realLike(), { http500: true }); ok(a.code === 1 && has(a.text, "FAIL record #2 reason is as decided"), "changed reason: exit " + a.code); ok(b.code === 4 && has(b.err, "not a test failure"), "RPC down: exit " + b.code); });
  console.log(`${n - fails}/${n} passed` + (fails ? `, ${fails} FAILED` : "")); console.log(fails ? "SOME FAILED" : "ALL PASSED"); process.exit(fails ? 1 : 0);
})();

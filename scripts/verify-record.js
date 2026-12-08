#!/usr/bin/env node
// Independent verifier for one ProofTrail record. Reads the realm over RPC: no website, no gnokey, no dependencies.
//   node scripts/verify-record.js <id> [--text "exact evidence" | --file path] [--json] [--rpc URL] [--realm gno.land/r/...] [--chain onyx-1]
// Exit codes: 0 ok | 1 evidence does not match or cannot be compared | 2 record not found | 3 invalid input | 4 chain or RPC problem | 5 reviewer not authorized per the audit log
"use strict";
const fs = require("fs"), vm = require("vm"), path = require("path"), crypto = require("crypto");
const VALID_ID = /^[1-9][0-9]{0,8}$/, HEX64 = /^[0-9a-f]{64}$/;
const sha256 = (buf) => crypto.createHash("sha256").update(buf).digest("hex");
// Chain text is untrusted: never let it carry terminal escape sequences or fake report lines.
const safe = (s) => String(s == null ? "" : s).replace(/\r?\n/g, " ⏎ ").replace(/[\u0000-\u001f\u007f-\u009f]/g, "?");
const when = (t) => (t ? new Date(t * 1000).toISOString().replace(".000Z", "Z") : "unknown");
const hostOf = (u) => { try { const x = new URL(u); return x.protocol === "https:" ? x.hostname : ""; } catch (_) { return ""; } };

function reviewerSetAt(audit, cid, seq) {
  const set = new Set(); let seen = false;
  for (const e of audit) {
    if (e.seq >= seq || e.subject !== cid) continue;
    if (e.kind === "community_created") { set.add(e.actor); seen = true; }
    else if (e.kind === "reviewer_added") set.add(e.detail);
    else if (e.kind === "reviewer_removed") set.delete(e.detail);
  }
  return seen ? set : null;
}
function authorization(s, audit) {
  if (s.status === "pending" || !s.reviewer) return { state: "n/a", why: "no decision recorded yet" };
  const ev = audit.find((e) => e.kind === "review_" + s.status && e.subject === s.id);
  if (!ev) return { state: "unknown", why: "the decision event was not found in the audit log" };
  const set = reviewerSetAt(audit, s.communityId, ev.seq);
  if (!set) return { state: "unknown", why: "the community creation event was not found in the audit log" };
  return set.has(s.reviewer) ? { state: "authorized", why: "this address was an authorized reviewer of the community when it decided (derived from the audit log)" } : { state: "not-authorized", why: "the audit log does NOT show this address as an authorized reviewer at decision time" };
}
// data = {submissions, tasks, communities, audit}; evidence = Buffer or null
function buildReport(data, id, evidence) {
  const s = data.submissions.find((x) => String(x.id) === String(id));
  if (!s) return { found: false, id: String(id) };
  const task = data.tasks.find((t) => t.id === s.taskId) || null, community = data.communities.find((c) => c.id === s.communityId) || null;
  const recorded = HEX64.test(s.evidenceHash || "") ? s.evidenceHash : "";
  let integrity = { state: "not-checked", recorded, computed: "" };
  if (evidence) {
    if (!recorded) integrity = { state: "unavailable", recorded: s.evidenceHash || "", computed: sha256(evidence) };
    else { const computed = sha256(evidence); integrity = { state: computed === recorded ? "match" : "no-match", recorded, computed }; }
  }
  return {
    found: true, id: String(s.id), record: s, task, community, authorization: authorization(s, data.audit), integrity,
    events: data.audit.filter((e) => e.subject === s.id && (e.kind === "submitted" || String(e.kind).indexOf("review_") === 0)),
    reviewerHistory: data.audit.filter((e) => e.subject === s.communityId && ["community_created", "reviewer_added", "reviewer_removed"].includes(e.kind)),
  };
}
function exitCodeFor(r) {
  if (!r.found) return 2;
  if (r.integrity.state === "no-match" || r.integrity.state === "unavailable") return 1;
  if (r.authorization.state === "not-authorized") return 5;
  return 0;
}
function render(r, ctx) {
  if (!r.found) return `No submission with ID ${r.id} exists in ${safe(ctx.realm)} (latest block seen: ${safe(ctx.height)}).`;
  const s = r.record, L = [];
  L.push(`Contribution record #${r.id}`, `Realm:  ${safe(ctx.realm)}`, `Chain:  ${safe(ctx.network)}, latest block seen ${safe(ctx.height)}`, "");
  L.push("1. ON-CHAIN RECORD: found");
  L.push(`   Contributor: ${safe(s.contributor)}  (a wallet address is not proof of real-world identity)`);
  L.push(`   Community:   ${r.community ? safe(r.community.name) + " (#" + safe(r.community.id) + ")" : "#" + safe(s.communityId) + " (not found in the list)"}`);
  L.push(`   Task:        ${r.task ? safe(r.task.title) + " (#" + safe(r.task.id) + ")" : "#" + safe(s.taskId) + " (not found in the list)"}`);
  L.push(`   Submitted:   ${when(s.submittedAt)}`, `   Evidence:    ${safe(s.evidenceUrl) || "(none recorded)"}${hostOf(s.evidenceUrl) ? "  [site: " + safe(hostOf(s.evidenceUrl)) + "; not fetched or checked]" : ""}`, `   Notes:       ${safe(s.notes) || "(none)"}`, "");
  L.push(`2. REVIEWER DECISION: ${safe(s.status)}`);
  if (s.status === "accepted" || s.status === "rejected") { L.push(`   By:        ${safe(s.reviewer)} on ${when(s.reviewedAt)}`, `   Reason:    ${safe(s.reviewReason) || "(none given)"}`, `   Reviewer authorization: ${r.authorization.state}; ${r.authorization.why}`); } else L.push("   No decision yet.");
  L.push("");
  const i = r.integrity;
  L.push(`3. EVIDENCE INTEGRITY: ${i.state === "not-checked" ? "not checked (pass --text or --file to compare)" : i.state === "match" ? "MATCH" : i.state === "no-match" ? "NO MATCH" : "cannot be compared (no valid SHA-256 is recorded)"}`);
  L.push(`   Recorded hash: ${safe(i.recorded) || "(none)"}`); if (i.computed) L.push(`   Computed hash: ${i.computed}`);
  L.push("   A matching hash shows only that these exact bytes are what was hashed. It does not show who made them, that the link shows them, or that the work is good.", "");
  L.push("4. AUDIT HISTORY (append-only)"); if (!r.events.length) L.push("   (no events found for this record)");
  for (const e of r.events) L.push(`   #${safe(e.seq)} ${safe(e.kind)} by ${safe(e.actor)} at ${when(e.at)}${e.detail ? " - " + safe(e.detail) : ""}`);
  L.push("", "This tool read the realm directly over RPC. It does not replace reading the chain yourself with gnokey (see the proof page).");
  return L.join("\n");
}
const sleepReal = (ms) => new Promise((r) => setTimeout(r, ms));
async function rpc(io, url, body) {
  let last;
  for (let i = 0; i < 3; i++) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 10000);
    try {
      const r = await io.fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: ctl.signal });
      if (!r.ok) throw new Error("HTTP " + r.status);
      return await r.json();
    } catch (e) { last = e; if (i < 2) await io.sleep(1500 * (i + 1)); } finally { clearTimeout(t); }
  }
  throw new Error("RPC unreachable after 3 tries (" + ((last && last.cause && last.cause.code) || (last && last.message) || "unknown") + ")");
}
async function qrender(io, rpcUrl, realm, p) {
  const r = await rpc(io, rpcUrl, { jsonrpc: "2.0", id: 1, method: "abci_query", params: { path: "vm/qrender", data: Buffer.from(realm + ":api/" + p).toString("base64") } });
  const rb = r.result && r.result.response && r.result.response.ResponseBase;
  if (!rb) throw new Error("unexpected RPC response");
  if (rb.Error) throw new Error("chain query failed: " + JSON.stringify(rb.Error));
  return JSON.parse(Buffer.from(rb.Data || "", "base64").toString("utf8"));
}
async function chainInfo(io, rpcUrl) {
  const r = await rpc(io, rpcUrl, { jsonrpc: "2.0", id: 1, method: "status", params: {} });
  if (!r.result || !r.result.node_info || !r.result.sync_info) throw new Error("node status unavailable");
  return { network: r.result.node_info.network, height: r.result.sync_info.latest_block_height };
}
async function fetchData(io, rpcUrl, realm) {
  const [submissions, tasks, communities, audit] = await Promise.all(["submissions", "tasks", "communities", "audit"].map((p) => qrender(io, rpcUrl, realm, p)));
  for (const a of [submissions, tasks, communities, audit]) if (!Array.isArray(a)) throw new Error("unexpected response from the realm");
  return { submissions, tasks, communities, audit };
}
function defaults(root) {
  try { const w = {}; new vm.Script(fs.readFileSync(path.join(root, "web/config.js"), "utf8")).runInNewContext({ window: w }); return w.PT || {}; } catch (_) { return {}; }
}
function parseArgs(argv) {
  const o = { id: "", text: null, file: null, json: false, rpc: "", realm: "", chain: "", help: false, bad: "" };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], need = () => (i + 1 < argv.length ? argv[++i] : (o.bad = "missing value for " + a, ""));
    if (a === "--text") o.text = need(); else if (a === "--file") o.file = need(); else if (a === "--rpc") o.rpc = need(); else if (a === "--realm") o.realm = need(); else if (a === "--chain") o.chain = need();
    else if (a === "--json") o.json = true; else if (a === "--help" || a === "-h") o.help = true; else if (a.startsWith("--")) o.bad = "unknown option " + a; else if (!o.id) o.id = a; else o.bad = "unexpected argument " + a;
  }
  return o;
}
const USAGE = 'Usage: node scripts/verify-record.js <submission-id> [--text "exact evidence" | --file path] [--json] [--rpc URL] [--realm path] [--chain id]\nExit codes: 0 ok, 1 evidence differs or cannot be compared, 2 record not found, 3 invalid input, 4 chain/RPC problem, 5 reviewer not authorized per the audit log.';
async function main(argv, io) {
  io = Object.assign({ fetch: globalThis.fetch, log: console.log, err: console.error, sleep: sleepReal, root: path.join(__dirname, "..") }, io || {});
  const o = parseArgs(argv);
  if (o.help) { io.log(USAGE); return 0; }
  if (o.bad) { io.err(o.bad + "\n" + USAGE); return 3; }
  if (!VALID_ID.test(o.id)) { io.err('Invalid submission ID "' + safe(o.id) + '". Use a positive whole number.\n' + USAGE); return 3; }
  if (o.text !== null && o.file !== null) { io.err("Use either --text or --file, not both."); return 3; }
  const cfg = defaults(io.root), rpcUrl = o.rpc || cfg.RPC, realm = o.realm || cfg.REALM, chain = o.chain || cfg.CHAIN_ID || "onyx-1";
  if (!rpcUrl || !realm || String(realm).includes("REPLACE")) { io.err("No RPC or realm configured. Pass --rpc and --realm, or fix web/config.js."); return 3; }
  let evidence = null;
  try { if (o.file !== null) evidence = fs.readFileSync(o.file); else if (o.text !== null) evidence = Buffer.from(o.text, "utf8"); } catch (e) { io.err("Cannot read the evidence file: " + e.message); return 3; }
  if (evidence && evidence.length === 0) { io.err("The evidence is empty."); return 3; }
  let info, data;
  try {
    info = await chainInfo(io, rpcUrl);
    if (info.network !== chain) throw new Error('the node reports network "' + safe(info.network) + '", expected "' + safe(chain) + '"; nothing was read');
    data = await fetchData(io, rpcUrl, realm);
  } catch (e) { io.err("Could not read the chain: " + e.message + ". This does not mean the record does not exist."); return 4; }
  const report = buildReport(data, o.id, evidence), code = exitCodeFor(report), ctx = { realm, network: info.network, height: info.height };
  if (o.json) io.log(JSON.stringify({ found: report.found, id: report.id, block: info.height, network: info.network, realm, status: report.found ? report.record.status : null, reviewer: report.found ? report.record.reviewer : null, authorization: report.found ? report.authorization.state : null, integrity: report.found ? report.integrity.state : null, recordedHash: report.found ? report.integrity.recorded : null, computedHash: report.found ? report.integrity.computed : null, exitCode: code }, null, 2));
  else io.log(render(report, ctx));
  return code;
}
module.exports = { buildReport, render, exitCodeFor, authorization, fetchData, chainInfo, qrender, main, safe, sha256, parseArgs };
if (require.main === module) main(process.argv.slice(2)).then((c) => process.exit(c));

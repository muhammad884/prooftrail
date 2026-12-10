"use strict";
const C = window.PT, $ = (s) => document.querySelector(s);
const DEPLOYED = !C.REALM.includes("REPLACE_WITH");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const short = (a) => (a ? a.slice(0, 8) + "…" + a.slice(-4) : "—");
const when = (t) => (t ? new Date(t * 1000).toLocaleString() : "—");
const tag = (s) => `<span class="tag ${esc(s)}">${esc(s)}</span>`;
const link = (u) => (/^https:\/\/[^\s"'<>`\\]+$/.test(u) ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer nofollow">${esc(u)}</a>` : esc(u));
let wallet = { address: "" };

// ---------- chain reads (real data only) ----------
const chain = { height: "", network: "", via: "" };
async function rpc(body) {
  const send = async (url, via) => {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 10000);
    try {
      const resp = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: ctl.signal });
      if (!resp.ok) throw new Error("RPC HTTP " + resp.status);
      const j = await resp.json(); chain.via = via; return j;
    } finally { clearTimeout(t); }
  };
  // read-only calls only: try direct RPC then the proxy, and repeat once after a short pause
  let lastErr;
  for (let i = 0; i < 2; i++) {
    if (i) await new Promise((r) => setTimeout(r, 700));
    try { return await send(C.RPC, "direct RPC"); } catch (_) { /* fall back to proxy */ }
    try { return await send(C.PROXY, "proxy /api/rpc"); } catch (e) { lastErr = e; }
  }
  throw lastErr;
}
async function checkChain() {
  const r = await rpc({ jsonrpc: "2.0", id: 1, method: "status", params: {} });
  const si = r.result && r.result.sync_info, ni = r.result && r.result.node_info;
  if (!si || !ni) throw new Error("Node status unavailable. Try again.");
  chain.height = si.latest_block_height; chain.network = ni.network;
  if (ni.network !== C.CHAIN_ID) throw new Error(`Wrong network: node reports "${ni.network}", expected "${C.CHAIN_ID}". Nothing was loaded.`);
}
async function q(path) {
  if (!DEPLOYED) throw new Error("Realm not deployed yet. Set REALM in config.js (see README).");
  const r = await rpc({ jsonrpc: "2.0", id: 1, method: "abci_query", params: { path: "vm/qrender", data: btoa(C.REALM + ":api/" + path) } });
  const rb = r.result && r.result.response && r.result.response.ResponseBase;
  if (!rb) throw new Error("Unexpected RPC response");
  if (rb.Error) throw new Error("Chain query failed: " + JSON.stringify(rb.Error));
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(rb.Data || ""), (c) => c.charCodeAt(0))));
}

// ---------- wallet + transactions ----------
// Adena API per docs.adena.app: AddEstablish, GetAccount (data.address, data.chainId), SwitchNetwork(chainId),
// DoContract -> {status:"success", type:"TRANSACTION_SENT", data:{hash,height}} means ONLY "accepted into mempool".
// Observed on one Android phone: signing worked while Adena reported "rejected by the user"; other browsers untested.
async function connect() {
  if (!window.adena) throw new Error("Adena wallet not detected in this browser (it is a browser extension). Use the gnokey command shown under each action.");
  await window.adena.AddEstablish("ProofTrail");
  let a = await window.adena.GetAccount();
  if (a && a.data && a.data.chainId !== C.CHAIN_ID) {
    await window.adena.SwitchNetwork(C.CHAIN_ID);
    a = await window.adena.GetAccount();
  }
  if (!a || a.status !== "success" || !a.data || !a.data.address) throw new Error("Could not read the account from Adena.");
  if (a.data.chainId !== C.CHAIN_ID) throw new Error(`Adena is on "${a.data.chainId}". Switch it to ${C.CHAIN_ID} and retry.`);
  wallet.address = a.data.address; nav(); return wallet.address;
}
const cmd = (fn, args) => `gnokey maketx call -pkgpath "${C.REALM}" -func "${fn}" ${args.map((a) => `-args '${String(a).replace(/'/g, "'\\''")}'`).join(" ")} -gas-fee 40000ugnot -gas-wanted 35000000 -chainid ${C.CHAIN_ID} -remote ${C.RPC} YOUR_KEY_NAME`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const toB64 = (h) => (/^[0-9a-fA-F]{64}$/.test(h) ? btoa(String.fromCharCode(...h.match(/../g).map((x) => parseInt(x, 16)))) : h);
// Poll the chain for the transaction itself. Returns {ok,height,msg} or null if still unknown.
async function confirmTx(hash) {
  const b64 = toB64(hash);
  for (let i = 0; i < 15; i++) {
    await sleep(3000);
    try {
      const r = await rpc({ jsonrpc: "2.0", id: 1, method: "tx", params: { hash: b64 } });
      const tr = r.result && r.result.tx_result;
      if (tr) {
        const err = (tr.ResponseBase && tr.ResponseBase.Error) || tr.error || null;
        return err ? { ok: false, height: r.result.height, msg: JSON.stringify(err) } : { ok: true, height: r.result.height };
      }
    } catch (_) { /* not found yet: keep polling */ }
  }
  return null;
}
// An action is confirmed on-chain only by an audit event of the expected kind, from this signer, after the click,
// whose subject/detail match what was sent. An unrelated event of the same kind never counts.
let txBusy = false;
const EXPECT = {
  CreateCommunity: (a) => ({ kind: "community_created", detail: a[0] }),
  AddReviewer: (a) => ({ kind: "reviewer_added", subject: a[0], detail: a[1] }),
  RemoveReviewer: (a) => ({ kind: "reviewer_removed", subject: a[0], detail: a[1] }),
  CreateTask: (a) => ({ kind: "task_created", detail: a[1] }),
  UpdateTask: (a) => ({ kind: "task_updated", subject: a[0] }),
  CloseTask: (a) => ({ kind: "task_closed", subject: a[0] }),
  SubmitContribution: (a) => ({ kind: "submitted", detail: a[2] }),
  AcceptSubmission: (a) => ({ kind: "review_accepted", detail: a[1] }),
  RejectSubmission: (a) => ({ kind: "review_rejected", detail: a[1] }),
};
function matchesCall(e, who, fn, args) {
  const make = EXPECT[fn];
  if (!make || !e || !who || e.actor !== who) return false;
  const w = make(args.map(String));
  const same = (x, y) => String(x == null ? "" : x).trim() === String(y == null ? "" : y).trim();
  return e.kind === w.kind && (w.subject === undefined || same(e.subject, w.subject)) && (w.detail === undefined || same(e.detail, w.detail));
}
// Returns { ev, checked }: checked is false when the chain could not be read at all (outcome unknown).
async function findMyEvent(before, fn, args) {
  if (before === null) return { ev: null, checked: false };
  let reads = 0;
  for (let i = 0; i < 5; i++) {
    await sleep(4000);
    try {
      const ev = (await q("audit")).filter((e) => e.seq > before && matchesCall(e, wallet.address, fn, args));
      reads++;
      if (ev.length) return { ev: ev[ev.length - 1], checked: true };
    } catch (_) { /* keep trying */ }
  }
  return { ev: null, checked: reads > 0 };
}
async function tx(box, fn, args) {
  const out = $(box), show = (cls, html) => (out.innerHTML = `<div class="msg ${cls}">${html}</div>`);
  const fallback = `<p class="mut">Or run in a terminal with gnokey, then refresh this page after it prints OK!:</p><pre>${esc(cmd(fn, args))}</pre>`;
  if (txBusy) return show("wait", "A transaction is already being confirmed. Please wait for it to finish.");
  txBusy = true;
  try {
    if (!DEPLOYED) throw new Error("Realm not deployed yet.");
    if (fn === "SubmitContribution" && !/^[0-9a-f]{64}$/.test(args[2] || "")) throw new Error("Press “Compute SHA-256” first. The hash must come from your evidence.");
    if (!wallet.address) await connect();
    let before = null;
    try { before = (await q("stats")).events; } catch (_) { /* cannot cross-check */ }
    show("wait", "Waiting for your approval in the wallet…");
    const res = await window.adena.DoContract({ messages: [{ type: "/vm.m_call", value: { caller: wallet.address, send: "", pkg_path: C.REALM, func: fn, args: args.map(String) } }], gasFee: 10000, gasWanted: 10000000 });
    if (!res || res.status !== "success") {
      const why = String((res && res.message) || "the wallet did not confirm").replace(/[.\s]+$/, "");
      show("wait", "Confirming your transaction on Onyx Testnet…");
      const { ev, checked } = await findMyEvent(before, fn, args);
      if (ev) { show("ok", `Confirmed on Onyx Testnet: audit event #${esc(ev.seq)} (${esc(ev.kind)}). It went through.<br><span class="mut">The wallet extension reported “${esc(why)}”, but the chain is the source of truth.</span>`); setTimeout(route, 2500); return; }
      if (!checked) throw new Error("Outcome unknown: the chain could not be read, so this action could not be confirmed. The wallet reported: " + why + ". Check History before trying again.");
      throw new Error("Not recorded on-chain after 20 seconds, so it is not confirmed. The wallet reported: " + why + ". If you cancelled it in the wallet, nothing was sent. If you approved it, it may still appear: refresh and check History before trying again.");
    }
    const hash = res.data && res.data.hash;
    if (!hash) return show("wait", "Broadcast, but the wallet returned no hash, so it cannot be confirmed here. Refresh later to check.");
    show("wait", `Broadcast. <b>Not confirmed yet.</b> Hash: <span class="mono">${esc(hash)}</span>`);
    const c = await confirmTx(hash);
    if (!c) show("wait", `Still unconfirmed after 45 seconds. Status unknown, not a success. Hash: <span class="mono">${esc(hash)}</span>. Refresh later.`);
    else if (!c.ok) show("err", `Failed on-chain (block ${esc(c.height)}): ${esc(c.msg)}. No state changed.`);
    else { show("ok", `Confirmed in block ${esc(c.height)}.`); setTimeout(route, 2500); }
  } catch (e) { out.innerHTML = `<div class="msg err">${esc(e.message)}</div>` + fallback; } finally { txBusy = false; }
}
window.tx = tx;
const val = (id) => document.getElementById(id).value;
window.act = (box, fn, ids) => tx(box, fn, ids.map(val));

// ---------- views ----------
// ---------- navigation: top bar on wide screens, tab bar on phones ----------
const icon = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${d}</svg>`;
const ICONS = {
  home: '<path d="M3 11l9-8 9 8M5 10v10h14V10"/>',
  tasks: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>',
  review: '<path d="M5 12l4 4 10-10"/>',
  history: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  more: '<path d="M4 7h16M4 12h16M4 17h16"/>',
};
const TAB_LINKS = [["#/", "Home", "home"], ["#/tasks", "Tasks", "tasks"], ["#/review", "Review", "review"], ["#/history", "History", "history"]];
const ALIASES = { "#/tasks": ["#/task/", "#/submit/"], "#/history": ["#/verify/"] };
function nav() {
  const h = location.hash || "#/";
  const isOn = (p) => (p === "#/" ? h === "#/" || h === "" : h === p || h.startsWith(p + "/") || (ALIASES[p] || []).some((a) => h.startsWith(a)));
  const more = [["#/dashboard", "Dashboard"], ["#/community", "Community"]];
  if (wallet.address) more.push(["#/u/" + wallet.address, "My profile"]);
  more.push(["#/about", "About"]);
  const cur = (p) => (isOn(p) ? ' aria-current="page"' : "");
  const link = (p, n, cls) => `<a href="${esc(p)}" class="${cls} ${isOn(p) ? "on" : ""}"${cur(p)}>${esc(n)}</a>`;
  $("#nav").innerHTML = `<a class="brand" href="#/">ProofTrail</a><span class="links">${TAB_LINKS.concat(more).map(([p, n]) => link(p, n, "lnk")).join("")}</span>`;
  $("#tabs").innerHTML = TAB_LINKS.map(([p, n, i]) => `<a href="${p}" class="tab ${isOn(p) ? "on" : ""}"${cur(p)}>${icon(ICONS[i])}<span>${n}</span></a>`).join("") + `<button class="tab" id="moreBtn" aria-expanded="false" aria-controls="more" onclick="toggleMore()">${icon(ICONS.more)}<span>More</span></button><div class="more" id="more" hidden>${more.map(([p, n]) => link(p, n, "mlink")).join("")}</div>`;
}
window.toggleMore = () => {
  const m = document.getElementById("more"), b = document.getElementById("moreBtn");
  m.hidden = !m.hidden; if (b.setAttribute) b.setAttribute("aria-expanded", String(!m.hidden));
};

// ---------- confirmation before irreversible actions (Reject, Close task) ----------
let pendingAct = null;
window.confirmAct = (box, fn, ids, msg, check) => {
  const err = check && check();
  $(box).innerHTML = err ? `<div class="msg err">${esc(err)}</div>` : "";
  if (err) return;
  pendingAct = { box, fn, ids };
  const sh = document.getElementById("sheet");
  sh.innerHTML = `<div class="panel" role="dialog" aria-modal="true" aria-labelledby="sheetMsg"><p id="sheetMsg">${esc(msg.replace("{0}", ids.length ? val(ids[0]).trim() : ""))}</p><div class="row"><button id="sheetyes" class="bad" onclick="sheetYes()">Confirm</button><button class="alt" onclick="sheetNo()">Cancel</button></div></div>`;
  sh.hidden = false;
  const b = document.getElementById("sheetyes"); if (b && b.focus) b.focus();
};
window.sheetNo = () => { pendingAct = null; const sh = document.getElementById("sheet"); sh.hidden = true; sh.innerHTML = ""; };
window.sheetYes = () => { const p = pendingAct; window.sheetNo(); if (p) window.act(p.box, p.fn, p.ids); };
if (document.addEventListener) document.addEventListener("keydown", (e) => { if (e.key === "Escape") window.sheetNo(); });

const banner = () => `<div class="net"><span>${esc(C.CHAIN_ID)}${chain.height ? " · block " + esc(chain.height) : ""} · ${DEPLOYED ? "live on-chain data" : "<b>not deployed — no data</b>"}</span>${wallet.address ? `<span class="mono">${esc(short(wallet.address))}</span> <button class="alt" onclick="disconnect()">Disconnect</button>` : `<button class="alt" onclick="connect().then(route).catch(e=>alert(e.message))">Connect wallet</button>`}</div>`;
window.connect = connect;
window.disconnect = () => { wallet.address = ""; route(); };
const empty = (t, l, h) => `<div class="empty">${esc(t)}${l ? `<p><a class="btn" href="${h}">${esc(l)}</a></p>` : ""}</div>`;
const sub = (s) => `<div class="card"><div class="row sp"><a href="#/verify/${s.id}"><b>Submission #${s.id}</b></a>${tag(s.status)}</div><div class="mut">Task <a href="#/task/${s.taskId}">#${s.taskId}</a> · by <a href="#/u/${esc(s.contributor)}" class="mono">${esc(short(s.contributor))}</a> · ${when(s.submittedAt)}</div><p>${link(s.evidenceUrl)}</p><div class="mono">SHA-256 ${esc(s.evidenceHash)}</div>${s.notes ? `<p>${esc(s.notes)}</p>` : ""}${s.status !== "pending" ? `<div class="trail mut">Reviewed by <span class="mono">${esc(short(s.reviewer))}</span> on ${when(s.reviewedAt)}${s.reviewReason ? ": " + esc(s.reviewReason) : ""}</div>` : ""}<details><summary class="mut">Verify evidence on this device</summary><p class="mut">Paste the exact evidence or choose the file. A match shows these bytes equal what was hashed at submission. It does not prove who made them, that the link shows them, or that the work is good.</p><textarea id="vt${s.id}"></textarea><input id="vf${s.id}" type="file"><p><button class="alt" onclick="verifyEv(${s.id},'${esc(s.evidenceHash)}')">Check hash</button></p><div id="vo${s.id}"></div></details></div>`;
const taskCard = (t) => `<a class="card lk" href="#/task/${t.id}"><div class="row sp"><b>${esc(t.title)}</b>${tag(t.status)}</div><div class="mut">Community #${t.communityId} · ${when(t.createdAt)}</div></a>`;

// ---------- public verification page: #/verify/<submission-id> ----------
// The realm has no single-submission endpoint, so this reads api/submissions, tasks, communities and audit
// and selects the record by ID in the browser. Nothing here is invented: every field comes from the realm.
const VALID_ID = /^[1-9][0-9]{0,8}$/;
const hexOk = (h) => /^[0-9a-f]{64}$/.test(h || "");
function evidenceHost(u) { try { const x = new URL(u); return x.protocol === "https:" ? x.hostname : ""; } catch (_) { return ""; } }
// Reviewer set of a community just before audit event `seq`, rebuilt from the append-only log (null if the log cannot show it).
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
function authorizationNote(s, audit) {
  if (s.status === "pending" || !s.reviewer) return "";
  const ev = audit.find((e) => e.kind === "review_" + s.status && e.subject === s.id);
  const set = ev ? reviewerSetAt(audit, s.communityId, ev.seq) : null;
  if (!ev) return `<p class="mut">Reviewer authorization could not be established: the decision event was not found in the audit log.</p>`;
  if (!set) return `<p class="mut">Reviewer authorization could not be established: the community's creation event was not found in the audit log.</p>`;
  return set.has(s.reviewer)
    ? `<p class="mut">Derived from the audit log: this address was an authorized reviewer of the community when it decided.</p>`
    : `<p class="msg err">The audit log does NOT show this address as an authorized reviewer at decision time. Inspect the log below.</p>`;
}
const claim = (label, chip, body) => `<div class="claim"><div class="row sp"><span class="k">${label}</span>${chip}</div>${body}</div>`;
const evRow = (e) => `<div class="trail mut">#${esc(e.seq)} ${esc(e.kind)} · <span class="mono">${esc(e.actor)}</span> · ${when(e.at)}${e.detail ? "<br>" + esc(e.detail) : ""}</div>`;

async function verifyPage(raw) {
  const id = String(raw == null ? "" : raw).trim();
  if (!VALID_ID.test(id)) return `<h2>Invalid submission ID</h2><div class="msg err">“${esc(id)}” is not a valid submission ID. Use a positive whole number, for example <span class="mono">#/verify/1</span>.</div><p><a class="btn alt" href="#/history">Public history</a></p>`;
  let subs, tasks, comms, audit;
  try {
    [subs, tasks, comms, audit] = await Promise.all([q("submissions"), q("tasks"), q("communities"), q("audit")]);
    for (const a of [subs, tasks, comms, audit]) if (!Array.isArray(a)) throw new Error("Unexpected response from the realm");
  } catch (e) {
    return `<h2>Record #${id}</h2><div class="msg err">Could not read the chain: ${esc(e.message)}. This does not mean the record does not exist.</div><p><button class="alt" onclick="route()">Try again</button></p>`;
  }
  const blockTxt = chain.height ? "block " + esc(chain.height) : "an unknown block";
  const s = subs.find((x) => String(x.id) === id);
  if (!s) return `<h2>Record #${id}</h2><div class="msg err">No submission with ID ${id} exists in this realm (latest block seen: ${esc(chain.height || "unknown")}). If it was only just submitted, wait for confirmation and try again.</div><p><a class="btn alt" href="#/history">Public history</a></p>`;

  const task = tasks.find((t) => t.id === s.taskId), comm = comms.find((c) => c.id === s.communityId);
  const host = evidenceHost(s.evidenceUrl), canCheck = hexOk(s.evidenceHash);
  const mine = audit.filter((e) => e.subject === s.id && (e.kind === "submitted" || String(e.kind).indexOf("review_") === 0));
  const ctx = audit.filter((e) => e.subject === s.communityId && ["community_created", "reviewer_added", "reviewer_removed"].includes(e.kind));
  const decided = s.status === "accepted" || s.status === "rejected";

  const decision = s.status === "pending"
    ? "<p>No decision yet. An authorized reviewer has not accepted or rejected this submission.</p>"
    : decided
      ? `<p>${esc(s.status === "accepted" ? "Accepted" : "Rejected")} by <span class="mono">${esc(s.reviewer)}</span> on ${when(s.reviewedAt)}.</p><p>Reason: ${s.reviewReason ? esc(s.reviewReason) : '<span class="mut">none given</span>'}</p>${authorizationNote(s, audit)}`
      : `<p class="mut">Unrecognized status “${esc(s.status)}”.</p>`;

  const integrity = canCheck
    ? `<p class="mut">Paste the exact evidence or choose the file to compare it with the recorded hash on this device. Nothing is compared until you press Check hash.</p><textarea id="vt${id}" aria-label="Evidence text"></textarea><input id="vf${id}" type="file" aria-label="Evidence file"><p><button class="alt" onclick="checkIntegrity('${id}','${esc(s.evidenceHash)}')">Check hash</button></p><div id="vo${id}"></div>`
    : `<p class="mut">${s.evidenceHash ? "The recorded hash is not a valid SHA-256 value, so evidence cannot be compared." : "No hash is recorded, so evidence cannot be compared."}</p>`;
  const integrityChip = canCheck ? `<span class="tag na" id="ci${id}">not checked</span>` : `<span class="tag na">cannot be checked</span>`;

  const q1 = `gnokey query vm/qrender -data "${C.REALM}:api/submissions/task/${s.taskId}" -remote ${C.RPC}`;
  const q2 = `gnokey query vm/qrender -data "${C.REALM}:api/audit" -remote ${C.RPC}`;
  const explorer = C.EXPLORER ? C.EXPLORER + C.REALM.replace("gno.land", "") : "";
  const independent = `<p class="mut">Do not rely on this page alone. Read the realm yourself and compare:</p><pre>${esc(q1)}</pre><pre>${esc(q2)}</pre><p class="mut">Find submission ${id} in the first output and its events in the second. To hash evidence yourself: <span class="mono">printf '%s' 'EXACT TEXT' | sha256sum</span> or <span class="mono">sha256sum FILE</span>, then compare with the recorded hash.</p>${explorer ? `<p><a href="${esc(explorer)}" target="_blank" rel="noopener noreferrer">Realm source on Gno.land</a></p>` : ""}`;

  return `<h2>Contribution record #${id}</h2>
<p class="mut">This page shows what is recorded on-chain and lets you check it yourself. It is not a certificate. A recorded approval is a reviewer's judgement, not independent verification.</p>
<div class="row"><button class="alt" onclick="copyProofLink('${id}')">Copy link</button><span id="cp${id}" class="mut"></span></div>
<div class="card">
${claim("On-chain record", '<span class="tag open">found</span>', `<p class="mut">Read from the realm via ${esc(chain.via || "RPC")}; latest block seen when this page loaded: ${blockTxt}.</p>`)}
${claim("Reviewer decision", tag(s.status), decision)}
${claim("Evidence integrity", integrityChip, integrity)}
${claim("Independent verification", '<span class="tag na">your own check</span>', independent)}
</div>
<h3>Record</h3>
<div class="card">
<div class="k">Contributor</div><p><a class="mono" href="#/u/${esc(s.contributor)}">${esc(s.contributor)}</a></p><p class="mut">A wallet address is not proof of real-world identity.</p>
<div class="k">Community</div><p>${comm ? esc(comm.name) + " (#" + esc(comm.id) + ")" : "Community #" + esc(s.communityId) + " (not found in the community list)"}</p>
<div class="k">Task</div><p>${task ? `<a href="#/task/${esc(task.id)}">${esc(task.title)}</a>` : "Task #" + esc(s.taskId) + " (not found in the task list)"}</p>
<div class="k">Submitted</div><p>${when(s.submittedAt)}</p>
<div class="k">Evidence link</div>${s.evidenceUrl ? `<p>${link(s.evidenceUrl)}</p><p class="mut">${host ? "Site: <b>" + esc(host) + "</b>. " : "Not an https link, so it is shown as text only. "}ProofTrail does not fetch or check what this link shows, and the page it points to can change.</p>` : '<p class="mut">No evidence link recorded.</p>'}
<div class="k">Recorded evidence hash (SHA-256)</div>${s.evidenceHash ? `<p class="mono">${esc(s.evidenceHash)}</p><p class="mut">Supplied by the contributor. The realm checks only its format. It cannot show authorship, authenticity, quality, or that the work was done.</p>` : '<p class="mut">No hash recorded.</p>'}
${s.notes ? `<div class="k">Notes from the contributor</div><p>${esc(s.notes)}</p>` : ""}
</div>
<h3>Audit history (append-only)</h3>
${mine.length ? mine.map(evRow).join("") : '<div class="empty">No audit events were found for this submission.</div>'}
${ctx.length ? `<details><summary class="mut">Community reviewer history used for the authorization check</summary>${ctx.map(evRow).join("")}</details>` : ""}
<h3>Realm reference</h3>
<p class="mono">${esc(C.CHAIN_ID)} · ${esc(C.REALM)}</p>`;
}
window.verifyPage = verifyPage;
window.checkIntegrity = async (id, want) => {
  const f = document.getElementById("vf" + id).files[0], o = document.getElementById("vo" + id), chip = document.getElementById("ci" + id);
  const buf = f ? await f.arrayBuffer() : new TextEncoder().encode(document.getElementById("vt" + id).value);
  if (!buf.byteLength) { o.innerHTML = '<div class="msg err">Add the evidence first.</div>'; return; }
  const got = await sha256hex(buf);
  if (got === want) { chip.className = "tag open"; chip.textContent = "match"; o.innerHTML = '<div class="msg ok">These exact bytes produce the recorded hash. This is an integrity check only: it does not show who made the evidence, that the link shows it, or that the work is good.</div>'; }
  else { chip.className = "tag rejected"; chip.textContent = "no match"; o.innerHTML = `<div class="msg err">No match. This content differs from what was hashed.<br><span class="mono">${esc(got)}</span></div>`; }
};
window.copyProofLink = async (id) => {
  const url = location.origin + location.pathname + "#/verify/" + id, o = document.getElementById("cp" + id);
  try { await navigator.clipboard.writeText(url); o.textContent = "Link copied"; } catch (_) { o.textContent = url; }
};

// ---------- contributor profile: #/u/<address> (#/builder/<address> still works) ----------
const ADDR = /^g1[0-9a-z]{38}$/;
async function profilePage(raw) {
  const addr = String(raw == null ? "" : raw).trim() || wallet.address;
  if (!addr) return `<h2>Contributor profile</h2><div class="empty">Connect a wallet, or open <span class="mono">#/u/&lt;address&gt;</span>.</div>`;
  if (!ADDR.test(addr)) return `<h2>Invalid address</h2><div class="msg err">“${esc(addr)}” is not a valid Gno address. It should start with g1 and have 40 characters.</div>`;
  let subs, tasks, comms;
  try {
    [subs, tasks, comms] = await Promise.all([q("submissions/contributor/" + addr), q("tasks"), q("communities")]);
    for (const a of [subs, tasks, comms]) if (!Array.isArray(a)) throw new Error("Unexpected response from the realm");
  } catch (e) {
    return `<h2>Contributor profile</h2><div class="mono">${esc(addr)}</div><div class="msg err">Could not read the chain: ${esc(e.message)}. This does not mean the address has no contributions.</div><p><button class="alt" onclick="route()">Try again</button></p>`;
  }
  const head = `<h2>Contributor profile</h2><div class="mono">${esc(addr)}</div>${wallet.address === addr ? '<p class="mut">You are connected with this address.</p>' : ""}<p class="mut">A wallet address is not proof of real-world identity. Everything on this page is public on-chain data.</p>`;
  if (!subs.length) return head + `<div class="empty">No contributions from this address in this realm.</div>`;
  const cnt = (st) => subs.filter((s) => s.status === st).length;
  const cname = (id) => (comms.find((c) => c.id === id) || {}).name || "Community #" + id;
  const tname = (id) => (tasks.find((t) => t.id === id) || {}).title || "Task #" + id;
  const groups = new Map();
  for (const s of subs) { if (!groups.has(s.communityId)) groups.set(s.communityId, []); groups.get(s.communityId).push(s); }
  const latest = (list) => Math.max(...list.map((s) => s.submittedAt));
  const order = [...groups.entries()].sort((a, b) => latest(b[1]) - latest(a[1]));
  const row = (s) => `<div class="card"><div class="row sp"><a href="#/verify/${s.id}"><b>Submission #${s.id}</b></a>${tag(s.status)}</div><div class="mut"><a href="#/task/${s.taskId}">${esc(tname(s.taskId))}</a> · ${when(s.submittedAt)}</div></div>`;
  const events = [];
  for (const s of subs) { events.push({ t: s.submittedAt, text: `Submitted #${s.id}` }); if (s.status !== "pending" && s.reviewedAt) events.push({ t: s.reviewedAt, text: `#${s.id} ${esc(s.status)}` }); }
  events.sort((a, b) => b.t - a.t);
  return head + `<div class="stats"><div class="stat"><b>${cnt("accepted")}</b><span>accepted</span></div><div class="stat"><b>${cnt("pending")}</b><span>pending</span></div><div class="stat"><b>${cnt("rejected")}</b><span>rejected</span></div></div>
<p class="mut">These are counts of records, not a rating. “Accepted” means a reviewer of that community accepted the submission; it does not independently verify the work.${cnt("rejected") ? " Rejected records are also public on-chain and are listed so the history is complete." : ""}</p>
${order.map(([id, list]) => `<h3>${esc(cname(id))}</h3>${list.sort((a, b) => b.submittedAt - a.submittedAt).map(row).join("")}`).join("")}
<h3>Timeline</h3>${events.slice(0, 15).map((e) => `<div class="trail mut">${when(e.t)} · ${e.text}</div>`).join("")}`;
}
window.profilePage = profilePage;

// ---------- Submit form helpers: warnings only; nothing here changes what the realm accepts ----------
const URL_MAX = 2000;
function urlProblem(u) {
  if (!u) return "";
  if (/\s/.test(u)) return "The link must not contain spaces.";
  if (u.length > URL_MAX) return "The link is longer than " + URL_MAX + " characters.";
  let x; try { x = new URL(u); } catch (_) { return "This is not a valid link."; }
  if (x.protocol !== "https:") return "Only https links are accepted.";
  if (x.username || x.password) return "Remove the username or password from the link.";
  return "";
}
function normUrl(u) {
  try { const x = new URL(u); return x.protocol + "//" + x.host.toLowerCase() + x.pathname.replace(/\/+$/, "") + x.search; } catch (_) { return ""; }
}
function dupWarn(subs, u, h) {
  const nu = u && !urlProblem(u) ? normUrl(u) : "";
  if (!nu && !h) return "";
  if (!Array.isArray(subs)) return '<p class="mut">Duplicate check unavailable: existing records could not be read.</p>';
  const hits = subs.filter((s) => (h && s.evidenceHash === h) || (nu && normUrl(s.evidenceUrl) === nu));
  if (!hits.length) return `<p class="mut">No identical link or hash among the ${subs.length} records read when this page opened.</p>`;
  const why = (s) => [h && s.evidenceHash === h ? "same hash" : "", nu && normUrl(s.evidenceUrl) === nu ? "same link" : ""].filter(Boolean).join(" and ");
  return `<div class="msg wait"><b>Possible duplicate.</b> This evidence matches existing records: ${hits.slice(0, 5).map((s) => `<a href="#/verify/${esc(s.id)}">#${esc(s.id)}</a> (task #${esc(s.taskId)}, ${esc(why(s))})`).join("; ")}${hits.length > 5 ? " and " + (hits.length - 5) + " more" : ""}. This is a warning, not a finding: one piece of work can legitimately cover several tasks. You can still submit, and reviewers can see both records.</div>`;
}
let knownSubs = null, hashSeq = 0;
window.evChange = async () => {
  const seq = ++hashSeq, pv = $("#pv");
  if (!pv) return;
  const u = val("u").trim(), f = $("#f").files[0], text = val("tx"), uerr = urlProblem(u);
  let h = "", bytes = 0;
  try {
    const buf = f ? await f.arrayBuffer() : new TextEncoder().encode(text);
    bytes = buf.byteLength; if (bytes) h = await sha256hex(buf);
  } catch (_) { h = ""; }
  if (seq !== hashSeq) return;
  $("#h").value = h;
  if (!u && !bytes) { pv.innerHTML = ""; return; }
  pv.innerHTML = `<div class="card"><div class="k">Before you submit</div>` +
    (!u ? '<p class="mut">No link entered.</p>' : uerr ? `<div class="msg err">${esc(uerr)}</div>` : `<p>Link site: <b>${esc(evidenceHost(u))}</b></p>`) +
    (bytes ? `<p>Evidence: ${bytes} bytes (${f ? esc(f.name) : "pasted text"})</p>` : '<p class="mut">No evidence added yet, so there is no hash.</p>') +
    (h ? `<p class="mono">SHA-256 ${esc(h)}</p>` : "") + dupWarn(knownSubs, u, h) +
    `<p class="mut">ProofTrail does not fetch or check the link. A matching hash only shows that these exact bytes match what is recorded; it says nothing about authorship, authenticity or quality.</p></div>`;
};
window.submitEv = () => {
  const u = val("u").trim(), err = urlProblem(u);
  if (err) { $("#o").innerHTML = `<div class="msg err">${esc(err)}</div>`; return; }
  $("#u").value = u;
  window.act("#o", "SubmitContribution", ["t", "u", "h", "n"]);
};

// ---------- community page: #/community/<id> (real records only) ----------
async function communityPage(id) {
  const back = '<p><a class="btn alt" href="#/community">All communities</a></p>';
  if (!VALID_ID.test(id)) return `<h2>Invalid community ID</h2><div class="msg err">“${esc(id)}” is not a valid community ID.</div>${back}`;
  const c = (await q("communities")).find((x) => String(x.id) === id);
  if (!c) return `<h2>Community not found</h2>${empty("No community has this ID.")}${back}`;
  const tasks = (await q("tasks")).filter((t) => String(t.communityId) === id);
  let subs = null;
  try { const ids = new Set(tasks.map((t) => t.id)); subs = (await q("submissions")).filter((s) => ids.has(s.taskId)); } catch (_) { subs = null; }
  const cnt = (st) => subs.filter((s) => s.status === st).length;
  const addr = (a) => `<a class="mono" href="#/u/${esc(a)}">${esc(short(a))}</a>`;
  return `<p><a href="#/community">← All communities</a></p><h2>#${c.id} ${esc(c.name)}</h2><p>${esc(c.description)}</p>` +
    `<div class="card"><div class="k">Admin</div><p>${addr(c.admin)}</p><div class="k">Reviewers (${c.reviewers.length})</div><p>${c.reviewers.length ? c.reviewers.map((r) => addr(r)).join("<br>") : '<span class="mut">None yet.</span>'}</p><p class="mut">A wallet address is not proof of real-world identity.</p></div>` +
    (subs ? `<div class="stats"><div class="stat"><b>${tasks.length}</b><span>tasks</span></div><div class="stat"><b>${cnt("accepted")}</b><span>accepted</span></div><div class="stat"><b>${cnt("pending")}</b><span>pending</span></div></div><p class="mut">Counts of records, not a rating. Rejected: ${cnt("rejected")}.</p>` : '<p class="mut">Submission counts are unavailable right now.</p>') +
    `<h3>Tasks</h3>${tasks.length ? tasks.map(taskCard).join("") : empty("No tasks in this community yet.")}` +
    `<h3>Recent records</h3>${subs && subs.length ? subs.slice().sort((x, y) => y.submittedAt - x.submittedAt).slice(0, 5).map(sub).join("") : empty(subs ? "No submissions yet." : "Records are unavailable right now.")}`;
}

const V = {
  async "/verify"(id) { return verifyPage(id); },
  async "/"() {
    const [st, acc] = await Promise.all([q("stats"), q("submissions/accepted")]);
    return `<section class="hero"><h1>Verifiable contributions. Transparent history.</h1><p>Communities post tasks. Builders submit evidence. Reviewers accept or reject with a reason. Every step is a public on-chain record.</p><p class="row"><a class="btn" href="#/tasks">Find a task</a><a class="btn alt" href="#/community">Start a community</a></p></section>
    <div class="stats"><div class="stat"><b>${st.communities}</b><span>communities</span></div><div class="stat"><b>${st.tasks}</b><span>tasks</span></div><div class="stat"><b>${st.submissions}</b><span>submissions</span></div></div><h2>Latest accepted</h2>${acc.length ? acc.slice(-3).reverse().map(sub).join("") : empty("No accepted contributions yet.")}`;
  },
  async "/dashboard"() {
    const st = await q("stats"), t = await q("tasks");
    const mine = wallet.address ? await q("submissions/contributor/" + wallet.address) : [];
    return `<h2>Dashboard</h2><div class="card">${st.events} audit events on-chain.</div><h3>Your submissions</h3>${wallet.address ? (mine.length ? mine.map(sub).join("") : empty("You have not submitted anything yet.", "Explore tasks", "#/tasks")) : empty("Connect a wallet to see your work.")}<h3>Open tasks</h3>${t.filter((x) => x.status === "open").map(taskCard).join("") || empty("No open tasks.")}`;
  },
  async "/tasks"() { const t = await q("tasks"); return `<h2>Explore tasks</h2>${t.length ? t.slice().reverse().map(taskCard).join("") : empty("No tasks yet.", "Create a community", "#/community")}`; },
  async "/task"(id) {
    const t = (await q("tasks")).find((x) => String(x.id) === id); if (!t) return empty("Task not found.");
    const s = await q("submissions/task/" + id);
    return `<div class="row sp"><h2>${esc(t.title)}</h2>${tag(t.status)}</div><div class="card"><div class="k">Description</div><p>${esc(t.description) || "<span class=mut>No description.</span>"}</p><div class="k">Requirements</div><p>${esc(t.requirements) || "<span class=mut>None listed.</span>"}</p></div>${t.status === "open" ? `<a class="btn" href="#/submit/${t.id}">Submit contribution</a>` : ""}<h3>Public record</h3>${s.length ? s.map(sub).join("") : empty("No submissions yet.")}`;
  },
  async "/submit"(id) {
    knownSubs = null; try { const all = await q("submissions"); if (Array.isArray(all)) knownSubs = all; } catch (_) { /* warning only */ }
    return `<h2>Submit contribution to task #${esc(id)}</h2><p class="mut">The hash lets anyone who holds this exact evidence check it matches what you submitted. It does not prove the link shows it, who made it, or that the work is good. Reviewers decide that.</p>
    <label for="u">Evidence link (https only)</label><input id="u" inputmode="url" autocomplete="off" maxlength="2000" oninput="evChange()" placeholder="https://github.com/owner/repo/pull/1">
    <label for="tx">Evidence text or file (hashed automatically on this device)</label><textarea id="tx" oninput="evChange()" placeholder="Paste the exact evidence text"></textarea><input id="f" type="file" onchange="evChange()">
    <button class="alt" onclick="doHash()">Compute SHA-256</button>
    <label for="h">SHA-256 (hex)</label><input id="h" class="mono" readonly placeholder="Filled automatically when you add evidence"><div id="pv" aria-live="polite"></div><label for="n">Notes (optional)</label><textarea id="n"></textarea>
    <p><button onclick="submitEv()">Submit on-chain</button></p><input id="t" type="hidden" value="${esc(id)}"><div id="o"></div>`;
  },
  async "/review"() {
    const all = await q("submissions"); const p = all.filter((s) => s.status === "pending");
    return `<h2>Review submissions</h2><p class="mut">Only reviewers added by the community admin can accept or reject. The chain rejects everyone else.</p>${p.length ? p.map((s) => sub(s) + `<div class="card"><label for="r${s.id}">Reason</label><input id="r${s.id}" placeholder="Required when rejecting"><input id="i${s.id}" type="hidden" value="${s.id}"><p class="row"><button onclick="act('#o${s.id}','AcceptSubmission',['i${s.id}','r${s.id}'])">Accept</button><button class="bad" onclick="confirmAct('#o${s.id}','RejectSubmission',['i${s.id}','r${s.id}'],'Reject submission #{0}? This is recorded on-chain and cannot be undone.',()=>val('r${s.id}').trim().length>=3?'':'A reason of at least 3 characters is required to reject.')">Reject</button></p><div id="o${s.id}"></div></div>`).join("") : empty("Nothing waiting for review.")}`;
  },
  async "/builder"(a) { return profilePage(a); },
  async "/u"(a) { return profilePage(a); },
  async "/history"() {
    const [a, log] = await Promise.all([q("submissions/accepted"), q("audit")]);
    return `<h2>Public contribution history</h2><h3>Accepted records</h3>${a.length ? a.slice().reverse().map(sub).join("") : empty("No accepted records yet.")}<h3>Audit log (append-only)</h3>${log.length ? log.slice().reverse().map((e) => `<div class="trail mut">#${e.seq} ${esc(e.kind)} · <span class="mono">${esc(short(e.actor))}</span> · ${when(e.at)}</div>`).join("") : empty("No events yet.")}`;
  },
  async "/community"(id) {
    if (id) return communityPage(id);
    const cs = await q("communities");
    return `<h2>Communities</h2>${cs.map((c) => `<a class="card lk" href="#/community/${c.id}"><b>#${c.id} ${esc(c.name)}</b><p>${esc(c.description)}</p><div class="mut">Admin <span class="mono">${esc(short(c.admin))}</span> · ${c.reviewers.length} reviewer(s) · View tasks and records →</div></a>`).join("") || empty("No communities yet.")}
    <h2>Manage</h2><p class="mut">Each form sends a transaction from your wallet. Only a community's admin can add tasks or reviewers and close tasks; the realm checks this on-chain.</p><div class="card"><h3>Create community</h3><label for="cn">Name</label><input id="cn"><label for="cd">Description</label><textarea id="cd"></textarea><p><button onclick="act('#o1','CreateCommunity',['cn','cd'])">Create</button></p><div id="o1"></div></div>
    <div class="card"><h3>Add task (admin)</h3><label for="ci">Community ID</label><input id="ci" inputmode="numeric"><label for="tt">Title</label><input id="tt"><label for="td">Description</label><textarea id="td"></textarea><label for="tr">Requirements</label><textarea id="tr"></textarea><p><button onclick="act('#o2','CreateTask',['ci','tt','td','tr'])">Create task</button></p><div id="o2"></div></div>
    <div class="card"><h3>Add reviewer (admin)</h3><label for="rc">Community ID</label><input id="rc" inputmode="numeric"><label for="ra">Reviewer address (g1…)</label><input id="ra" class="mono"><p><button onclick="act('#o3','AddReviewer',['rc','ra'])">Add reviewer</button></p><div id="o3"></div></div>
    <div class="card"><h3>Close task (admin)</h3><label for="xt">Task ID</label><input id="xt" inputmode="numeric"><p><button class="alt" onclick="confirmAct('#o4','CloseTask',['xt'],'Close task #{0}? Contributors will no longer be able to submit to it.',()=>/^[1-9][0-9]*$/.test(val('xt').trim())?'':'Enter a valid task ID.')">Close task</button></p><div id="o4"></div></div>`;
  },
  async "/about"() {
    return `<h2>About ProofTrail</h2><p>ProofTrail keeps contribution records on Gno.land so anyone can check who submitted what, who reviewed it, and the outcome.</p><h3>What is enforced on-chain</h3><p>Only the community admin creates tasks. Only listed reviewers decide. A decision can't be made twice or edited. Rejected work stays on record. Reviewers can't review themselves.</p><h3>What it does not prove</h3><p>A hash lets anyone holding the exact evidence check it matches what was submitted (integrity only). It does not prove authenticity, authorship, or that the work is good or true. Reviewers' judgement does.</p><h3>Evidence limits</h3><p>The chain stores the hash the contributor supplied. It cannot fetch or inspect the link, so it does not prove the evidence is authentic or who made it. Anyone holding the evidence can check it with “Verify evidence”.</p><h3>Where this data comes from</h3><p class="mono">Network: ${esc(chain.network)} (expected ${esc(C.CHAIN_ID)})<br>Latest block: ${esc(chain.height)}<br>Read via: ${esc(chain.via)}<br>Realm: ${esc(C.REALM)}</p><h3>Wallet</h3><p>Signing uses the Adena extension API. On the developer's Android phone it worked, but Adena reported “rejected by the user” even when the chain had recorded the action, so this page checks the chain before it says anything. Other browsers and wallets are untested. Each action also shows a gnokey command.</p>${DEPLOYED ? `<a href="${esc(C.EXPLORER + C.REALM.replace("gno.land", ""))}" target="_blank" rel="noopener">View realm source on Gno.land</a>` : ""}`;
  }
};

const sha256hex = async (buf) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", buf))].map((b) => b.toString(16).padStart(2, "0")).join("");
window.doHash = async () => {
  const f = $("#f").files[0];
  const buf = f ? await f.arrayBuffer() : new TextEncoder().encode(val("tx"));
  if (!buf.byteLength) return alert("Add evidence text or choose a file first.");
  $("#h").value = await sha256hex(buf);
};
window.verifyEv = async (id, want) => {
  const f = document.getElementById("vf" + id).files[0], o = document.getElementById("vo" + id);
  const buf = f ? await f.arrayBuffer() : new TextEncoder().encode(document.getElementById("vt" + id).value);
  if (!buf.byteLength) { o.innerHTML = '<div class="msg err">Add the evidence first.</div>'; return; }
  const got = await sha256hex(buf);
  o.innerHTML = got === want ? '<div class="msg ok">Match: these exact bytes produce the hash recorded on-chain (integrity only, not authenticity or quality).</div>' : `<div class="msg err">No match. This content differs from what was hashed.<br><span class="mono">${got}</span></div>`;
};

async function route() {
  nav();
  const [, r, arg] = (location.hash || "#/").split("/");
  const key = "/" + (r || ""), app = $("#app");
  app.innerHTML = banner() + `<div class="skel" role="status" aria-label="Loading from chain"><i></i><i></i><i></i></div>`;
  try {
    await checkChain();
    const f = V[key]; if (!f) throw new Error("Page not found");
    app.innerHTML = banner() + (await f(arg ? decodeURIComponent(arg) : (key === "/builder" ? wallet.address : "")));
  } catch (e) { app.innerHTML = banner() + `<div class="msg err">${esc(e.message)}</div><p><button class="alt" onclick="route()">Try again</button></p>`; }
  window.scrollTo(0, 0);
}
window.route = route; addEventListener("hashchange", route); route();

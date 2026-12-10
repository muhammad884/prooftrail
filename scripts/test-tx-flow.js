// Run: node scripts/test-tx-flow.js [path/to/app.js]
// Runs the real web/app.js against a mocked wallet and mocked RPC (RPC response SHAPES are assumptions;
// confirm them against the real chain with scripts/verify-tx-poll.sh).
const fs = require("fs"), vm = require("vm"), path = require("path");
const file = process.argv[2] || path.join(__dirname, "../web/app.js");
const code = fs.readFileSync(file, "utf8");
let fails = 0;
async function scenario(name, cfg, call, expect, notExpect) {
  const els = {}, el = (k) => els[k] || (els[k] = { innerHTML: "", value: "", files: [], hidden: false });
  let adenaCalls = 0, txPolls = 0;
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64");
  const ctx = {
    console, JSON, Promise, Uint8Array, AbortController, TextEncoder, TextDecoder, btoa: (s) => Buffer.from(s, "binary").toString("base64"), atob: (s) => Buffer.from(s, "base64").toString("binary"),
    setTimeout: (f) => { Promise.resolve().then(f); return 0; }, clearTimeout() {}, alert() {},
    document: { querySelector: el, getElementById: el }, location: { hash: "#/community" }, addEventListener() {},
    fetch: async (_u, o) => {
      const b = JSON.parse(o.body), ok = (r) => ({ ok: true, status: 200, json: async () => r });
      if (b.method === "status") return ok({ result: { node_info: { network: "onyx-1" }, sync_info: { latest_block_height: "100" } } });
      if (b.method === "tx") { txPolls++; return ok(cfg.tx(txPolls)); }
      const p = Buffer.from(b.params.data, "base64").toString().split(":api/")[1];
      const data = p === "stats" ? { communities: 0, tasks: 0, submissions: 0, events: 3 } : p === "audit" ? (cfg.audit || []) : [];
      return ok({ result: { response: { ResponseBase: { Data: b64(data) } } } });
    },
  };
  ctx.window = ctx;
  ctx.window.PT = { REALM: "gno.land/r/g1x/prooftrail", CHAIN_ID: "onyx-1", RPC: "http://rpc", PROXY: "/api/rpc", EXPLORER: "" };
  ctx.window.scrollTo = () => {};
  ctx.window.adena = { AddEstablish: async () => ({ status: "success" }), SwitchNetwork: async () => ({}), GetAccount: async () => ({ status: "success", data: { address: "g1test", chainId: "onyx-1" } }), DoContract: async () => { adenaCalls++; return cfg.wallet; } };
  vm.createContext(ctx); vm.runInContext(code, ctx);
  await new Promise((r) => setImmediate(r));
  await ctx.tx("#out", ...call);
  const html = els["#out"].innerHTML;
  const ok = html.includes(expect) && !(notExpect && html.includes(notExpect)) && (cfg.adenaCalls === undefined || adenaCalls === cfg.adenaCalls);
  if (!ok) { fails++; console.log("   got: " + html.slice(0, 200)); }
  console.log((ok ? "PASS " : "FAIL ") + name);
}
const NF = { error: { message: "tx not found" } }, done = (e) => ({ result: { height: "101", tx_result: { ResponseBase: { Error: e } } } });
const create = ["CreateCommunity", ["Name ok", "desc"]];
(async () => {
  await scenario("broadcast then CONFIRMED", { wallet: { status: "success", data: { hash: "QUJD", height: "0" } }, tx: (n) => (n < 3 ? NF : done(null)) }, create, "Confirmed in block 101", "Failed");
  await scenario("broadcast then FAILED on-chain", { wallet: { status: "success", data: { hash: "QUJD" } }, tx: () => done({ "@type": "/std.OutOfGasError" }) }, create, "Failed on-chain", "Confirmed in block");
  await scenario("broadcast, never found -> UNKNOWN (not success)", { wallet: { status: "success", data: { hash: "QUJD" } }, tx: () => NF }, create, "Still unconfirmed", "Confirmed in block");
  await scenario("success without hash -> cannot confirm", { wallet: { status: "success", data: {} }, tx: () => NF }, create, "returned no hash", "Confirmed");
  await scenario("wallet says rejected, chain recorded it", { wallet: { status: "failure", message: "The transaction has been rejected by the user." }, audit: [{ seq: 4, actor: "g1test", kind: "community_created", subject: 1, detail: "Name ok" }], tx: () => NF }, create, "It went through");
  await scenario("wallet says rejected, chain has nothing", { wallet: { status: "failure", message: "The transaction has been rejected by the user." }, audit: [], tx: () => NF }, create, "Not recorded on-chain", "It went through");
  await scenario("someone else's event is not mine", { wallet: { status: "failure", message: "rejected" }, audit: [{ seq: 4, actor: "g1other", kind: "community_created" }], tx: () => NF }, create, "Not recorded on-chain", "It went through");
  await scenario("bad hash blocked before wallet", { wallet: null, adenaCalls: 0, tx: () => NF }, ["SubmitContribution", ["1", "https://x.example.com/a", "nothex", ""]], "Compute SHA-256");
  console.log(fails ? fails + " FAILED" : "ALL PASSED"); process.exit(fails ? 1 : 0);
})();

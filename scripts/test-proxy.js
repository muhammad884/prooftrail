// Run: node scripts/test-proxy.js   (no network needed; upstream is stubbed)
const h = require("../web/api/rpc.js");
let fails = 0;
const mk = (method, body, throwOnBody) => {
  const r = { method, headers: {} };
  if (throwOnBody) Object.defineProperty(r, "body", { get() { throw new Error("bad json"); } }); else r.body = body;
  const res = { st: 200, status(c) { this.st = c; return this; }, setHeader() { return this; }, json(o) { this.body = JSON.stringify(o); return this; }, send(t) { this.body = t; return this; } };
  return [r, res];
};
async function t(name, [req, res], want, stub) {
  global.fetch = stub || (async () => { throw new Error("fetch must not be called"); });
  await h(req, res);
  const ok = res.st === want; if (!ok) fails++;
  console.log((ok ? "PASS " : "FAIL ") + name + " -> " + res.st + (ok ? "" : " (wanted " + want + ")"));
}
const good = { jsonrpc: "2.0", id: 1, method: "abci_query", params: { path: "vm/qrender", data: "YQ==" } };
const resp = (status, text) => async () => ({ ok: status < 400, status, text: async () => text });
(async () => {
  await t("GET rejected", mk("GET"), 405);
  await t("malformed JSON string", mk("POST", "{nope"), 400);
  await t("body getter throws", mk("POST", null, true), 400);
  await t("array/batch rejected", mk("POST", [good]), 400);
  await t("params not object", mk("POST", { method: "status", params: [1] }), 400);
  await t("method not allowed", mk("POST", { method: "broadcast_tx_commit", params: {} }), 403);
  await t("abci_query other path", mk("POST", { method: "abci_query", params: { path: "auth/accounts/x" } }), 403);
  await t("oversized body", mk("POST", { method: "status", params: { x: "a".repeat(5000) } }), 413);
  await t("upstream HTTP 500", mk("POST", good), 502, resp(500, "boom"));
  await t("upstream non-JSON", mk("POST", good), 502, resp(200, "<html>"));
  await t("upstream unreachable", mk("POST", good), 502, async () => { throw new Error("down"); });
  await t("upstream timeout", mk("POST", good), 504, async () => { const e = new Error("a"); e.name = "AbortError"; throw e; });
  await t("valid forwarded", mk("POST", good), 200, resp(200, '{"jsonrpc":"2.0","id":1,"result":{}}'));
  await t("status allowed", mk("POST", { method: "status" }), 200, resp(200, '{"result":{}}'));
  console.log(fails ? fails + " FAILED" : "ALL PASSED"); process.exit(fails ? 1 : 0);
})();

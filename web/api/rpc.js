// Read-only RPC proxy. Holds no keys. Allows only: status, tx, and abci_query of vm/qrender.
const RPC = process.env.GNO_RPC || "https://rpc.onyx.testnets.gno.land:443";
const MAX_BODY = 4096, TIMEOUT_MS = 8000;
const fail = (res, code, msg) => res.status(code).json({ error: msg });

module.exports = async (req, res) => {
  res.setHeader("cache-control", "no-store");
  if (req.method !== "POST") return fail(res, 405, "POST only");
  let b;
  try { b = req.body; if (typeof b === "string") b = JSON.parse(b); } catch (_) { return fail(res, 400, "invalid JSON"); }
  if (!b || typeof b !== "object" || Array.isArray(b)) return fail(res, 400, "single JSON-RPC object required");
  if (JSON.stringify(b).length > MAX_BODY) return fail(res, 413, "request too large");
  const p = b.params === undefined ? {} : b.params;
  if (typeof p !== "object" || p === null || Array.isArray(p)) return fail(res, 400, "params must be an object");
  if (b.method === "abci_query") {
    if (p.path !== "vm/qrender") return fail(res, 403, "only vm/qrender is allowed");
    if (typeof p.data !== "string" || p.data.length > 1000) return fail(res, 400, "bad data");
  } else if (b.method === "tx") {
    if (typeof p.hash !== "string" || p.hash.length > 100) return fail(res, 400, "bad hash");
  } else if (b.method !== "status") return fail(res, 403, "method not allowed");

  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const up = await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, signal: ctl.signal, body: JSON.stringify({ jsonrpc: "2.0", id: b.id ?? 1, method: b.method, params: p }) });
    if (!up.ok) return fail(res, 502, "upstream HTTP " + up.status);
    const text = await up.text();
    try { JSON.parse(text); } catch (_) { return fail(res, 502, "upstream returned non-JSON"); }
    return res.status(200).setHeader("content-type", "application/json").send(text);
  } catch (e) {
    return e && e.name === "AbortError" ? fail(res, 504, "upstream timeout") : fail(res, 502, "upstream unreachable");
  } finally { clearTimeout(timer); }
};

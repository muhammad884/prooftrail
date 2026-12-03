// Read-only proxy so the browser never hits CORS limits. Holds no keys. Only 3 RPC methods allowed.
const RPC = process.env.GNO_RPC || "https://rpc.onyx.testnets.gno.land:443";
const OK = new Set(["abci_query", "status", "tx"]);
module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const b = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
  if (!OK.has(b.method)) return res.status(400).json({ error: "method not allowed" });
  try {
    const r = await fetch(RPC, { method: "POST", body: JSON.stringify(b) });
    res.status(200).setHeader("content-type", "application/json").send(await r.text());
  } catch (e) { res.status(502).json({ error: "upstream unreachable" }); }
};

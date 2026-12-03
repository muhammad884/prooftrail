# ProofTrail
**Verifiable Contributions. Transparent History.** A Gno.land realm + mobile-first web app.

Flow: community creates task → builder submits evidence → reviewer accepts/rejects with a reason → public history shows the record.

## Status
- Realm deployed on Onyx (`onyx-1`): `gno.land/r/g1nnfdg26xumukuxjevxtfz2wv09dt6x0zwmjmpr/prooftrail`
- `gno test` in `realm/`: 9 tests executed and passing.
- End-to-end flow run on-chain: create community, create task, submit, accept, public history.
- Live web app: https://prooftrail-web.vercel.app (reads real chain data).
- Not verified: Adena wallet signing on mobile. Every action also shows a `gnokey` command.

## Layout
`realm/` Gno realm + tests · `web/` static site + `api/rpc.js` read-only proxy · `docs/` architecture, security, demo

## Deploy the realm (Onyx, chain `onyx-1`)
1. Get a `g1…` address (Adena wallet or `gnokey add`), then fund it at https://faucet.gno.land (choose Onyx).
2. `sh scripts/set-realm.sh g1YOURADDRESS`
3. Option A, no CLI: open https://play.gno.land, paste `realm/prooftrail.gno` and `realm/gnomod.toml`, deploy with Adena.
4. Option B, gnokey:
```
cd realm
gnokey maketx addpkg -pkgpath "gno.land/r/g1YOURADDRESS/prooftrail" -pkgdir . \
  -gas-fee 5000ugnot -gas-wanted 5000000 -chainid onyx-1 \
  -remote https://rpc.onyx.testnets.gno.land:443 YOUR_KEY_NAME
```
Wait a few seconds, then open `https://onyx.testnets.gno.land/r/g1YOURADDRESS/prooftrail`.
(Storage deposit is charged on top of gas; if it fails, raise `-gas-fee`/`-gas-wanted`.)

## Test (needs the `gno` CLI)
`cd realm && gno test . -v`

## Deploy the web app (Vercel)
Push this repo to GitHub → Vercel → New Project → set **Root Directory** to `web` → Deploy. No build step.
Optional env var `GNO_RPC` overrides the RPC the proxy uses.

## Demo script
1. Wallet A: Community → create "Gno Guild". Add a task.
2. Wallet B: open task → Submit (paste evidence, Compute SHA-256, Submit).
3. Wallet A (or an added reviewer, not B): Review → Accept with a reason.
4. Anyone: History and Builder pages show the accepted record and audit log.
Video plan: 60s problem · 90s steps 1–3 on screen · 30s show realm source + audit log on gnoweb.

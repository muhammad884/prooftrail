# Security Policy

ProofTrail is a **testnet prototype** (Gno.land Onyx, chain `onyx-1`) maintained by one person. It has not been independently audited. Do not use it for real value.

## Scope
In scope: the realm source in `realm/`, the web app in `web/`, the read-only RPC proxy in `web/api/rpc.js`, and documentation that overstates what the system proves.

Out of scope: testnet tokens and faucets, availability of public RPC endpoints, social engineering, vulnerabilities in Gno.land, Adena, or other third-party software (report those upstream), problems that need an already-compromised wallet or device, and the test communities that exist on-chain (known; chain records cannot be removed).

## How to report a vulnerability
The intended channel is **GitHub private vulnerability reporting**: open this repository's **Security** tab and choose **Report a vulnerability**. Private vulnerability reporting was switched on in the repository settings on 2026-12-08.

If that button is not available, open a public issue titled "Security contact requested" and **do not include any vulnerability details**. The maintainer will then arrange a private channel.

Do not post exploit details publicly before the issue has been handled.

## What to include
- What is affected (realm function, web page, proxy, document) and the commit or deployed realm path.
- Steps to reproduce, with exact inputs.
- The impact you believe it has, and what an attacker needs.
- Any transaction hashes or addresses involved, if on-chain.
- A suggested fix, and whether you want to be credited.

## What to expect
Reports are handled on a best-effort basis by a single maintainer. There is no guaranteed response time and no bounty. Please allow a reasonable period for investigation before public disclosure. Reporters are credited if they wish.

Fixing the deployed realm may not be possible in place: whether a deployed Gno realm can be patched at its existing path has not been verified (see the README). A fix may require a new realm path.

## Known limitations
The security model, what is enforced, and what is explicitly **not** guaranteed are described in [docs/SECURITY-MODEL.md](docs/SECURITY-MODEL.md). In short: an evidence hash is supplied by the contributor and is an integrity check only, a wallet address is not proof of real-world identity, and reviewer decisions are human judgement.

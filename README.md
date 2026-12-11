# ProofTrail

**Verifiable Contributions. Transparent History.**

ProofTrail is an on-chain contribution verification platform that helps communities record, review, and verify contributions with transparent audit history. It is a testnet prototype on Gno.land (Onyx), built for a hackathon. It has not been audited; do not use it for real value.

- Web app: https://prooftrail-web.vercel.app
- Demo video: https://www.youtube.com/shorts/j-UqHy9C64Y
- Realm on Onyx: [`gno.land/r/g1nnfdg26xumukuxjevxtfz2wv09dt6x0zwmjmpr/prooftrail`](https://onyx.testnets.gno.land/r/g1nnfdg26xumukuxjevxtfz2wv09dt6x0zwmjmpr/prooftrail)

## Check it yourself (about two minutes)
1. Open the live app on a phone: https://prooftrail-web.vercel.app
2. A reviewed record and its proof page: https://prooftrail-web.vercel.app/#/verify/2 (accepted) and https://prooftrail-web.vercel.app/#/verify/3 (rejected, with the reviewer's reason).
3. A contributor profile: https://prooftrail-web.vercel.app/#/u/g1e9289jht47p6rgs9cmyg928ux74h9vz5w5urj7
4. On the page for #2, paste `Verification page documentation by builder` under "Evidence integrity" and press Check hash. It matches the hash recorded on-chain.
5. Do not rely on the page alone: read the realm yourself with the `gnokey query` commands shown under "Independent verification", or open the realm source on Onyx (link above).
6. Without the website: `node scripts/verify-record.js 2 --text "Verification page documentation by builder"` reads the realm over RPC and prints the same four checks (it needs Node with built-in fetch; tested with Node 24). It exits with a different code for a hash mismatch, a missing record, a chain problem, or a reviewer who is not authorized per the audit log.

A match only shows that those exact bytes produce the recorded hash. It does not show who made them, that the link shows them, or that the work is good.

## Screenshots

Taken on an Android phone from the live app, https://prooftrail-web.vercel.app.

| Home | Public proof page (record #2) |
| --- | --- |
| ![Home page](docs/screenshots/home.jpg) | ![Proof page for record 2](docs/screenshots/proof.jpg) |
| **Submit form** (link check, preview, duplicate warning) | **Dark mode** |
| ![Submit form](docs/screenshots/submit.jpg) | ![Dark mode](docs/screenshots/dark.jpg) |

## Why it exists
Contribution records are scattered across GitHub, chat, and spreadsheets. ProofTrail keeps one public record of who submitted what, who reviewed it, the decision and its reason, and the evidence hash, with rules enforced by a Gno realm rather than by a web server.

## Intended use cases
One contribution model, used three ways. These are ways to use the current model; there are no audience-specific features yet.
1. **Open-source development:** a community is a project, reviewers are maintainers, evidence is a pull request link.
2. **Web3 communities and DAOs:** tasks, reviewers acting as stewards, a public decision history.
3. **Freelancers and clients:** a community is the client's workspace, its admin acts as the client, a task is an assignment. Tasks are currently open to any wallet (no assignee), and there is **no payment or escrow**.

## Current status
### Implemented
- Communities with an admin and reviewers (add, remove).
- Tasks: create, update (until the first submission), close.
- Submissions with an `https://` evidence link, a SHA-256 hash, and notes; duplicate protection.
- Review: accept or reject with a reason; no second decision; no self-review; reviewers only act within their own community.
- Append-only audit log.
- Public reads through the realm's `Render("api/...")` JSON.
- Public verification page for one submission (`#/verify/<id>`): record details, reviewer decision, audit history, a local evidence-hash check, and instructions to verify independently. The realm has no single-record endpoint, so the page reads the full lists and selects the record in the browser. Tested against mocks, and read from the real Onyx realm in Node (see the verification table); also observed in an Android browser, on a preview deployment and on the production site (see the verification table).
- Web app with eleven views (Home, Dashboard, Tasks, Task, Submit, Review, Profile, History, Community, About, Verify), an on-device evidence hash check, transaction-state display, Adena connection, and a `gnokey` command under every action.
- Contributor profile page (`#/u/<address>`; the older `#/builder/<address>` still works): per-community records, counts of accepted, pending and rejected records (not a score), and a timeline. The address is validated before any query. Tested against mocks, and observed in an Android browser, on a preview deployment and on the production site, for one real contributor address (see the verification table).
- New layout and colours: a tab bar on phones, a top bar on wide screens, light and dark colour tokens checked for text contrast, layouts for Home, Task and Verify (later extended to the other screens). Reject and Close task ask for confirmation first (a page-level guard; the wallet and realm are unchanged). Tested against mocks, and partly observed in an Android browser, on a preview deployment and on the production site (see the verification table).
- A read-only RPC proxy (`web/api/rpc.js`).
- Submit form helpers: SHA-256 is computed as you type or choose a file, the `https` link is checked (no spaces or credentials), a preview is shown, and a duplicate warning appears when the same link or hash is already in a record. The warning does not block submitting, and the app does not fetch or check the link.
- Community page (`#/community/<id>`): admin, reviewers, tasks, counts of records (not a rating) and recent records, read from the realm.
- Transaction confirmation by matching audit events (see Transactions below), and a block on a second click while one transaction is being confirmed.
- One design system across all screens (cards, status tags, forms, tab bar), in light and dark.
- Security headers, a read-only RPC retry, and a separate CI workflow for the Gno tests (see Security considerations and the table below).

### Pending and submission
- A real Adena test of Accept. Create task, Close task, Submit contribution and Reject have been observed with the real wallet.
- Submitted to the Gnome Tavern hackathon on DoraHacks on 2026-12-11 (status: under review). The demo video is linked at the top of this file.

### Roadmap ideas (not built; no commitments)
- Further polish from user feedback; nothing is promised.
- Categories, assignees, pagination (these would need a new realm version; compatibility with existing records is unverified); optional multi-reviewer approval.
- Payments and escrow are not planned.

## Architecture overview
A single Gno realm holds the state and enforces the rules. A static web app reads it through the node's `vm/qrender` query and sends transactions through the user's wallet. No backend holds keys. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Onyx Testnet
- Chain ID: `onyx-1`; RPC: `https://rpc.onyx.testnets.gno.land:443`; faucet: https://faucet.gno.land
- Deployed at block 1605709 (deploy tx hash `ifoclGMWtYzvv1PmqX25mt5sGro6D5kV+G9pa0+eVV8=`).
- The chain holds several test communities created while testing; chain records cannot be deleted.
- Community #8 "ProofTrail Demo" (tasks #2 and #3; submission #2 accepted, #3 rejected) was created for demonstrations.

## What was verified
| Item | Status |
|---|---|
| Realm deployed to Onyx | Done (block above) |
| Gno tests | **19 passed, 0 failed** as recorded in [docs/TEST_RESULTS.md](docs/TEST_RESULTS.md), generated by `scripts/run-tests.sh` |
| RPC proxy tests | 14 pass (`node scripts/test-proxy.js`), stubbed upstream; output in [docs/JS_TEST_RESULTS.md](docs/JS_TEST_RESULTS.md) |
| Transaction-state tests | 8 pass (`node scripts/test-tx-flow.js`) against a mocked wallet and mocked RPC; output in [docs/JS_TEST_RESULTS.md](docs/JS_TEST_RESULTS.md). The real `tx` RPC response for a successful transaction and for an unknown hash was checked against Onyx on 2026-12-04 (`scripts/verify-tx-poll.sh`); the response for a transaction that failed on-chain has not been observed |
| Public verification page | 24 mock tests pass (`node scripts/test-verify.js`): valid, missing, invalid ID, RPC failure, accepted, rejected, missing evidence, missing audit. Observed 2026-12-05 in Node (not a browser) against the real Onyx realm: record #1 was read correctly, #99 was reported as missing, an invalid ID was rejected, and the hash check matched the recorded hash for the original evidence text and did not match for a changed text. One earlier run could not reach the RPC for an unknown reason (curl to the same RPC succeeded); a repeat worked. Also observed 2026-12-05 in an Android browser on a Vercel preview deployment of this branch: the page read the realm with direct RPC, showed record #1 as found and accepted with its audit history, the hash check matched the original evidence text, Copy link worked, and a missing ID and an invalid ID showed the expected messages. A changed text also produced a no-match result in the browser, and the production site was confirmed to be unchanged (no verification page) before any merge. The verification page was also observed on the production site (prooftrail-web.vercel.app/#/verify/1) in the same browser: record #1 found and accepted, read with direct RPC. Not observed on production: the hash check and Copy link (seen only on the preview), other browsers or devices |
| Contributor profile page | 18 mock tests pass (`node scripts/test-profile.js`): counts, grouping, invalid addresses (no RPC call), RPC failure, escaping. Observed 2026-12-06 in an Android browser on a Vercel preview deployment, against the real Onyx realm: the profile of the contributor of submission #1 showed 1 accepted, 0 pending, 0 rejected, with its community and record. The same profile and counts were also observed on the production site (prooftrail-web.vercel.app) in the same browser. Later, on the production site, the same profile showed 2 accepted, 0 pending, 1 rejected after more records were decided on-chain (seen 2026-12-06). Not observed: the invalid-address page in a browser, dark mode on the profile page, other devices |
| Navigation, confirmations, colours | 16 mock tests pass (`node scripts/test-ui.js`); text contrast of the colour tokens checked in both themes by `node scripts/check-contrast.js`. Observed 2026-12-06 on the same preview deployment: the tab bar (Home, Tasks, Review, History, More), the More menu, the new Home layout, and the Close task confirmation dialog appearing before anything is sent. The tab bar was also seen on the production site, and the Reject dialog on production is in the next row. Not observed: pressing Confirm in the browser, the Close task dialog on production, other devices |
| Review page, Reject dialog, dark mode (production) | Observed 2026-12-06 in an Android browser on the production site, against real Onyx records in community #8: Reject with an empty reason showed the red message; Reject with a reason showed the confirmation dialog; submission #3 was still pending on-chain afterwards (checked with gnokey, before it was later rejected through gnokey); the hash check on Review matched the original evidence text; Review was readable in dark mode; the proof pages showed #2 accepted and #3 rejected, each with its reason and the note on reviewer authorization derived from the audit log. Not observed: pressing Confirm in the browser (the wallet path), the Reject dialog in dark mode, other devices |
| Independent verifier (`scripts/verify-record.js`) | 34 mock tests pass (`node scripts/test-verify-record.js`), including checks that it reaches the same verdicts as the web page on the same records, that chain text cannot inject terminal escapes or fake report lines, and that a chain problem is never reported as a missing record. Run against the real Onyx realm on 2026-12-08: for record #3 with a wrong text it printed NO MATCH with the computed hash and exited 1. The match case on real data is covered by the live smoke test below |
| Live smoke test (`scripts/live-smoke.js`) | Logic tested against a mocked RPC, and run against the real Onyx realm on 2026-12-08: 36 of 36 checks passed (records #1 to #3: contributor, status, reviewer, reason, community, task, evidence link, hash match against the original evidence text, reviewer authorization from the audit log; a missing record; the builder profile). The unedited result is in `docs/LIVE_CHECKS.md`. These checks use fixed records and need updating if the demo data changes |
| CI (`.github/workflows/ci.yml`) | First run observed on GitHub on 2026-12-08 (branch phase2-proof, commit 2b9a49f): it passed, in 9 seconds. It runs the JavaScript tests and the documentation checks. The Gno tests run in a separate workflow (`.github/workflows/gno.yml`). Its first observed run, on 2026-12-09 (branch gno-ci, commit 4fcab05), built gno at commit 67e7dbf and reported 19 passed, 0 failed. Local runs are recorded in `docs/TEST_RESULTS.md` |
| Transaction confirmation tests | 18 pass (`node scripts/test-tx-confirm.js`) against a mocked wallet and a mocked chain: a wallet rejection with a matching chain event is confirmed; an event of the same kind with different details, from another signer or from before the click is not; a chain read failure is reported as "Outcome unknown"; a second click while one is pending does not call the wallet again. Observed with the real Adena wallet for Create task, Close task, Submit contribution and Reject on 2026-12-10 and 2026-12-11 (see the Adena section) |
| Design consistency | Observed on an Android phone on preview deployments between 2026-12-08 and 2026-12-09: Home, Communities, Community detail, Tasks, Task, Submit, Review, History, About and the proof page share the same cards, tags, forms and tab bar. The Submit form showed the `https` link message, the automatic hash, and the duplicate warning for a link and a hash that already exist on-chain (records #1 and #2). Dark mode observed on Home and Submit. Not observed: other devices |
| End-to-end flow on Onyx | Done with `gnokey` and two keys: create community, create task, submit, accept. The History page showed the accepted record |
| Reads come from the deployed realm | The app checks the node reports `onyx-1`, shows the block height, then queries the realm. `scripts/verify-live.sh` reads the same data straight from the chain |
| Adena on an Android browser | See below |

### Adena on Android: observed vs unverified
Observed (owner's phone, 2026-12-04):
- Connecting works: the Adena address was shown in the app.
- Submitting from the web app worked in effect: the Adena popup showed "Transaction Submitted" and the chain recorded the actions (communities created with the Adena address as admin; audit event `community_created`).
- In every attempt the owner reported (at least three), Adena's response to the page was a non-success message, "The transaction has been rejected by the user." At that time the app checked the chain's audit log for any new event by the same address and displayed "It went through". Why Adena reports this is not known.
- Since 2026-12-10 the app no longer shows the wallet's message first. It shows "Confirming your transaction on Onyx Testnet…" and says "It went through" only when a new audit event of the expected kind, from the same address, with matching details (for example the evidence hash or the community name) is found. If the chain cannot be read it says the outcome is unknown, and if nothing matching appears within 20 seconds it says so and asks the user to check History before retrying. Observed with the real wallet on 2026-12-10 and 2026-12-11 for Create task, Close task, Submit contribution and Reject (next bullets); the remaining actions have been tested against mocks only.
- Observed 2026-12-10 (owner's phone, Android browser, Adena, production site; screen recording kept by the owner): Create task in community #7 ("Adena confirmation test"). Adena showed Approve Transaction with the CreateTask arguments, then Broadcasting, then "Transaction Submitted". The app showed "Confirming your transaction on Onyx Testnet…" and then "Confirmed on Onyx Testnet: audit event #21 (task_created). It went through.", together with the note that the wallet extension had reported “The transaction has been rejected by the user”. The task then appeared on the community #7 page. The wallet's response to the page was therefore still the non-success message even though the transaction was submitted and recorded. Also observed: for Close task, entering the community ID (7) instead of the task ID made Adena's pre-check show "ERROR: task not found" with Approve disabled, so nothing was sent.
- Observed 2026-12-10 (same phone, wallet and site; screenshots kept by the owner): Close task with task ID 5, the task created above. The app showed "Confirmed on Onyx Testnet: audit event #22 (task_closed). It went through.", again with the note that the wallet extension had reported “The transaction has been rejected by the user”.
- Observed 2026-12-10/11 (same phone and site, with a second Adena account as the contributor; screenshots kept by the owner): Submit contribution to task #6 in community #7 produced Submission #4 (audit event #24, submitted; status pending, evidence link `https://github.com/muhammad884/prooftrail`, notes "Test of Submit"), visible on the community page. The reviewer account then rejected it with the reason "Test review": the app showed "Confirmed on Onyx Testnet: audit event #25 (review_rejected). It went through.", with the same note that the wallet extension had reported “The transaction has been rejected by the user”. Running `node scripts/verify-record.js 4 --text "Adena submit test 2026-12-10"` afterwards reported the record found, the reviewer authorized, EVIDENCE INTEGRITY: MATCH, and audit events #24 and #25. These are test records in community #7.

Not verified: Adena's success response (`TRANSACTION_SENT` with a hash) was never observed, so the Broadcast, then Confirmed path has only been tested against mocks; whether the gas values passed by the app or Adena's own defaults were used; other browsers, wallet versions, and iOS. The `gnokey` command shown under each action works regardless.

### Transactions
Adena's documentation states that a success response only means the transaction entered the mempool. The app shows Broadcast (not confirmed), then polls the chain's `tx` result: Confirmed, Failed on-chain, or Unknown after 45 seconds (never shown as success). If the wallet reports a non-success, the app shows a neutral "Confirming…" message and looks for an audit event of the expected kind, from the user's address, after the click, with matching details; an unrelated event never counts. While one transaction is being confirmed, a second click is blocked.

### Evidence hash: integrity only
The realm checks only that `evidenceHash` is 64 lowercase hex characters. The contributor supplies it; the chain cannot fetch the link or recompute it. A hash does **not** prove authenticity, authorship, that the link shows the evidence, or that the work is good. A wallet address is not proof of real-world identity. Anyone holding the exact evidence can use "Verify evidence on this device" to check it against the recorded hash. Reviewers judge quality; their decisions are human judgement, not independent verification.

## Getting started
Requirements: Git, Go, Node.js (tested with Node 24; the proxy uses the built-in `fetch`).

Build the Gno tools (this worked in Termux on Android; the official guide is https://docs.gno.land/builders/install):
```
git clone --depth 1 https://github.com/gnolang/gno.git
cd gno && make install.gnokey && make install.gno
export PATH="$PATH:$(go env GOPATH)/bin"
```
On a weak connection the clone failed until `git config --global http.postBuffer 524288000` was set.

Run the web app locally: `web/` is static, so any static file server works (for example `cd web && python -m http.server 8000`). Not verified: whether the public RPC accepts browser requests from a local page. The `/api/rpc` proxy exists only on Vercel.

## Testing
```
sh scripts/run-tests.sh        # Gno tests -> docs/TEST_RESULTS.md (needs gno)
node scripts/test-proxy.js     # 14 proxy tests
node scripts/test-tx-flow.js   # 8 transaction-state tests (mocked)
node scripts/test-tx-confirm.js # 18 transaction-confirmation tests (mocked)
node scripts/test-verify.js    # 24 verification-page tests (mocked)
node scripts/test-profile.js   # 18 profile-page tests (mocked)
node scripts/test-ui.js        # 16 navigation and confirmation tests (mocked)
node scripts/test-verify-record.js  # 34 tests of the independent verifier and the live smoke test (mocked)
node scripts/verify-record.js 2 --text "Verification page documentation by builder"  # check a record without the website (reads Onyx)
node scripts/live-smoke.js --write  # check known real records on Onyx, record the result in docs/LIVE_CHECKS.md
node scripts/check-contrast.js # colour contrast of the tokens in web/style.css
sh scripts/verify-live.sh      # read the deployed realm from Onyx
sh scripts/verify-tx-poll.sh   # check the real tx RPC response shape
sh scripts/check-docs.sh       # documentation consistency, includes the link checker
node scripts/check-links.js    # local Markdown links only
```

## Deploying your own copy
1. Choose your own realm path `gno.land/r/<your-address>/prooftrail`. Edit `module` in `realm/gnomod.toml` and `REALM` in `web/config.js`. (`scripts/set-realm.sh` only replaces a placeholder that no longer exists in this repository's files, so it does nothing here.)
2. Fund the address from the faucet, then:
```
cd realm && gnokey maketx addpkg -pkgpath "gno.land/r/<your-address>/prooftrail" -pkgdir . \
  -gas-fee 40000ugnot -gas-wanted 35000000 -max-deposit 10000000ugnot \
  -chainid onyx-1 -remote https://rpc.onyx.testnets.gno.land:443 <key-name>
```
3. Web: import the repository in Vercel, set Root Directory to `web`, no build step. Optional environment variable `GNO_RPC`.

**Redeploying to a path that is already used:** according to third-party Gno projects, adding a package to an existing path is refused with `package already exists`, and some packages can opt in to being re-added, which resets their state. This has **not** been verified against the official Gno documentation, and it has not been tested on Onyx for this realm. Treat any redeploy as destructive and plan for a new path.

## Security considerations
What the realm enforces and what it does not guarantee are in [docs/SECURITY-MODEL.md](docs/SECURITY-MODEL.md). To report a vulnerability, see [SECURITY.md](SECURITY.md).

- Web delivery hardening (checked on the live site with `curl -I` on 2026-12-08): `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, a `Permissions-Policy` that disables camera, microphone and geolocation, and a `Content-Security-Policy` limited to `frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'`. No script-source CSP is set because the app uses inline event handlers; that is a known gap.
- Chain reads (status, query, tx) try the direct RPC, then the proxy, and repeat that once after a short pause before an error is shown. The app never retries transactions; signing and broadcasting stay with the wallet. The retry logic passed the existing JS tests and a local simulation; it has not been exercised against a real RPC outage.
- Private vulnerability reporting is enabled on this repository (see SECURITY.md).

## Known limitations
- No pagination; reads scan all records.
- No way to withdraw a pending submission; it blocks the same builder from resubmitting to that task until reviewed.
- Pending submissions can still be reviewed after a task closes.
- Reviewer collusion and sybil accounts are out of scope; the admin chooses the reviewers.
- Testnet only; relies on a public RPC.
- "Disconnect" only forgets the address in the page; remove site access in Adena's settings.

## Contributing
See [CONTRIBUTING.md](CONTRIBUTING.md).

## Documentation
[Architecture](docs/ARCHITECTURE.md) · [Security model](docs/SECURITY-MODEL.md) · [Demo script](docs/DEMO.md) · [Submission summary](docs/SUBMISSION.md) · [Live checks](docs/LIVE_CHECKS.md) · [Gno test results](docs/TEST_RESULTS.md) · [JS test results](docs/JS_TEST_RESULTS.md) · [Security policy](SECURITY.md) · [Contributing](CONTRIBUTING.md)

## License
Apache License 2.0. See [LICENSE](LICENSE). Copyright 2026 muhammad884.

# ProofTrail: submission summary

Status: submitted to the Gnome Tavern hackathon on DoraHacks on 2026-12-11 (under review; the build can still be edited before judging).

## At a glance

- **Project:** ProofTrail. Verifiable contributions. Transparent history.
- **Event:** Gnome Tavern, the Gno.land hackathon on DoraHacks (submission deadline 2026-12-18 02:00 UTC+1, as shown on the event page).
- **Code (public, Apache-2.0):** https://github.com/muhammad884/prooftrail
- **Live app:** https://prooftrail-web.vercel.app
- **Realm on Onyx testnet (chain `onyx-1`):** `gno.land/r/g1nnfdg26xumukuxjevxtfz2wv09dt6x0zwmjmpr/prooftrail`
- **Realm source on the explorer:** https://onyx.testnets.gno.land/r/g1nnfdg26xumukuxjevxtfz2wv09dt6x0zwmjmpr/prooftrail
- **Demo video:** https://www.youtube.com/shorts/j-UqHy9C64Y (screen recording with voice-over and subtitles, about 2 minutes 45 seconds; the walkthrough follows [DEMO.md](DEMO.md)).
- **Repository owner:** muhammad884 (GitHub).

## What it is

Contribution records are scattered across GitHub, chat and spreadsheets. ProofTrail keeps them in one public on-chain record. A community admin creates tasks, a contributor submits evidence (a link and a SHA-256 of the exact evidence), and a listed reviewer accepts or rejects with a reason. Every step is written to a public audit log on Gno.land.

## How it uses Gno.land

- The rules live in a Gno realm on the Onyx testnet: only the community admin creates tasks, only listed reviewers decide, a decision cannot be made twice or edited, and reviewers cannot review themselves.
- The web app reads the realm directly over Onyx RPC (with a small read-only proxy as fallback) and signs transactions through the Adena wallet.
- `scripts/verify-record.js` is an independent verifier. It reads a record from RPC, hashes evidence you supply locally, and compares the result with the recorded hash.
- `scripts/live-smoke.js` runs read-only checks against the real realm. The recorded result is in [LIVE_CHECKS.md](LIVE_CHECKS.md).

## What you can try in two minutes

1. Open the live app and browse tasks and the audit history (live on-chain data).
2. Open a public proof page, for example `#/verify/2`, and paste the evidence text to check the hash on your device.
3. Open a contributor profile (`#/u/<address>`).
4. On a task, open the Submit form to see automatic hashing, link checks and the duplicate warning. Nothing is sent until you press Submit on-chain.

Full walkthrough: [DEMO.md](DEMO.md).

## What a match does and does not show

A matching hash shows only that the content you checked equals the content that was hashed at submission. It does not show who made it, that the link displays it, or that the work is good. A wallet address shows control of that address, not a real-world identity. "Accepted" records a reviewer's judgement and is not independent verification. ProofTrail shows counts of records and does not compute reputation scores.

## Evidence in the repository

- Gno realm tests: see the test results section of the README.
- JavaScript tests (mocked wallet and RPC) and a documentation consistency check run in CI on every push (`.github/workflows/ci.yml`).
- Read-only live checks against the real realm: [LIVE_CHECKS.md](LIVE_CHECKS.md).
- Real-wallet observations (Adena, Android phone, 2026-12-10 and 2026-12-11) for Create task, Close task, Submit contribution and Reject are recorded in the README. Accept has not been tried with the real wallet.
- Security notes: [SECURITY-MODEL.md](SECURITY-MODEL.md) and [../SECURITY.md](../SECURITY.md). Private vulnerability reporting is enabled on the repository. The project has not been audited.

## Known limitations

- The hash is supplied by the contributor, and the chain cannot fetch or inspect the evidence link.
- No pagination, and no single-record API: the app reads and filters all records.
- Adena reports "rejected by the user" even when the chain records the action. The app checks the audit log and says so. The wallet's own success response has never been observed, and only one phone and browser have been tested.
- No script-source Content-Security-Policy yet, because the app uses inline event handlers.
- Changing the realm would require deploying to a new realm path.

## Submission checklist

- [x] Record and upload the demo video, then add the link above.
- [x] Add a few real screenshots to the README.
- [x] Fill the event's submission form and check every required field.
- [ ] Re-run the live checks close to the deadline and record the result.

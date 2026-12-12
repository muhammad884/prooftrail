# Security model

How to report a vulnerability: see [SECURITY.md](../SECURITY.md). This document describes what the realm enforces and what it does not guarantee.

Enforced by the realm (tests: `realm/prooftrail_test.gno`, `realm/prooftrail_edge_test.gno`; recorded results: `docs/TEST_RESULTS.md`):
- Admin-only: CreateTask, UpdateTask, CloseTask, AddReviewer, RemoveReviewer.
- Reviewer-only decisions, scoped to the submission's own community; no self-review; removed reviewers lose access.
- Submission `pending → accepted | rejected` once; no edits or deletes; rejected records stay; task text locks after the first submission.
- Duplicates: one active/accepted submission per builder per task; same evidence hash blocked per task while active/accepted (a rejected hash may be resubmitted).
- Input: length limits, control characters rejected, evidence URL `https://` only with no spaces or markup characters, hash lowercase 64-hex. Failed calls abort and add no audit event.
- Web app: chain text is escaped; IDs taken from the URL are validated before use; evidence links use `rel="noopener noreferrer nofollow"`. The Submit form's `https` link check, evidence preview and duplicate warning run in the browser and are conveniences only; the realm's own checks above are the ones that count.
- RPC proxy: POST only, single object, max 4 KB, only `status`, `tx`, `abci_query` of `vm/qrender`, 8s timeout, upstream errors mapped to 502/504, no keys.
- Delivery headers (`web/vercel.json`): `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` and a Content-Security-Policy limited to `frame-ancestors`, `base-uri`, `object-src` and `form-action`. Checked on the live site with `curl -I` on 2026-12-08.
- Keys stay in the user's wallet or gnokey.

## Not guaranteed
- **Evidence authenticity.** The hash is supplied by the contributor and not recomputed on-chain. It supports an integrity check by someone holding the exact evidence. It shows nothing about authorship, truth, or quality.
- Reviewer honesty or collusion; admin trust (the admin picks reviewers); sybil resistance; RPC availability.
- **Wallet signing, as observed:** on the owner's Android phone, signing from the web app worked in effect (the chain recorded the action) while Adena reported “rejected by the user”. This was seen again on 2026-12-10 and 2026-12-11. For Create task, the screen recording shows Adena's Broadcasting and Transaction Submitted screens while the page still received the non-success message. For Create task, Close task and Reject, the app showed a confirmation after finding an audit event of the expected kind from the same address with matching details, together with the wallet's “rejected by the user” message. For Submit contribution (second account), the record appeared on-chain and was checked with `scripts/verify-record.js`; the on-screen message was not captured. An unrelated event never counts as confirmation, and a second click is blocked while one transaction is being confirmed. Not observed: Adena's success response with a transaction hash, the Confirmed path, and Accept with the real wallet (mock-tested only). The real `tx` RPC shape for a successful transaction was checked against Onyx (`scripts/verify-tx-poll.sh`); the shape for a failed transaction was not observed. Gas handling is not verified. Other browsers and wallets are untested.
- **Content-Security-Policy for scripts.** The app uses inline event handlers, so no script-source policy is set and the browser would not block a cross-site scripting bug. The app escapes chain text, but this has not been independently audited. Tightening it means rewriting the inline handlers and is future work.
- **Client-side checks and confirmations.** The Submit form's link check and duplicate warning, and the app's transaction confirmation, are conveniences for the user. The realm and its audit log are the source of truth.
- Test status is exactly what `docs/TEST_RESULTS.md` records.

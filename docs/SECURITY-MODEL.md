# Security model

How to report a vulnerability: see [SECURITY.md](../SECURITY.md). This document describes what the realm enforces and what it does not guarantee.

Enforced by the realm (tests: `realm/prooftrail_test.gno`, `realm/prooftrail_edge_test.gno`; recorded results: `docs/TEST_RESULTS.md`):
- Admin-only: CreateTask, UpdateTask, CloseTask, AddReviewer, RemoveReviewer.
- Reviewer-only decisions, scoped to the submission's own community; no self-review; removed reviewers lose access.
- Submission `pending → accepted | rejected` once; no edits or deletes; rejected records stay; task text locks after the first submission.
- Duplicates: one active/accepted submission per builder per task; same evidence hash blocked per task while active/accepted (a rejected hash may be resubmitted).
- Input: length limits, control characters rejected, evidence URL `https://` only with no spaces or markup characters, hash lowercase 64-hex. Failed calls abort and add no audit event.
- Web app: chain text is escaped; evidence links use `rel="noopener noreferrer nofollow"`.
- RPC proxy: POST only, single object, max 4 KB, only `status`, `tx`, `abci_query` of `vm/qrender`, 8s timeout, upstream errors mapped to 502/504, no keys.
- Keys stay in the user's wallet or gnokey.

## Not guaranteed
- **Evidence authenticity.** The hash is supplied by the contributor and not recomputed on-chain. It supports an integrity check by someone holding the exact evidence. It shows nothing about authorship, truth, or quality.
- Reviewer honesty or collusion; admin trust (the admin picks reviewers); sybil resistance; RPC availability.
- **Wallet signing, as observed:** on the owner's Android phone, signing from the web app worked in effect (chain recorded the actions) while Adena reported “rejected by the user”; the app cross-checks the audit log. Adena's success response and the Confirmed path were never observed (mock-tested only). The real `tx` RPC shape for a successful transaction was checked against Onyx (`scripts/verify-tx-poll.sh`); the shape for a failed transaction was not observed. Gas handling is not verified. Other browsers and wallets are untested.
- Test status is exactly what `docs/TEST_RESULTS.md` records.

# Security
Rules enforced by the realm (see `realm/prooftrail_test.gno` and `realm/prooftrail_edge_test.gno`; recorded results in `docs/TEST_RESULTS.md`):
- Admin-only: CreateTask, UpdateTask, CloseTask, AddReviewer, RemoveReviewer.
- Reviewer-only decisions, scoped to the submission's own community; reviewers cannot review their own submission; removed reviewers lose access.
- State: submission `pending → accepted | rejected` once; no edits or deletes; rejected records stay; task text locks after the first submission.
- Duplicates: one active/accepted submission per builder per task; same evidence hash blocked per task while active/accepted (a rejected hash can be resubmitted).
- Input: length limits, control characters rejected, evidence URL must be `https://` with no spaces or markup characters; hash must be lowercase 64-hex. Failed calls abort and add no audit event.
- Output: the web app escapes all chain text and links evidence with `rel="noopener noreferrer nofollow"`; markdown `Render("")` escapes markup.
- RPC proxy: POST only, single object, max 4 KB, only `status`, `tx`, and `abci_query` of `vm/qrender`; 8s timeout; upstream errors mapped to 502/504; no keys held.
- Wallet keys never leave the user's wallet or gnokey.

## What is NOT guaranteed
- **Evidence authenticity.** The hash is supplied by the contributor and not recomputed on-chain. It shows integrity of bytes someone holds, not truth, authorship, or quality.
- Reviewer honesty or collusion. Admin trust: the admin chooses reviewers.
- Sybil resistance, spam economics beyond gas, availability of the public RPC.
- Adena signing on Android (untested). Gas values for the Adena path are unverified.
- Test status: only what `docs/TEST_RESULTS.md` records. If that file is missing or stale, tests are unrecorded.

# Architecture
- One realm `gno.land/r/<you>/prooftrail`. State: `communities`, `tasks`, `submissions`, append-only `audit`. IDs are 1-based slice positions.
- Writes: exported crossing functions (`cur realm` first argument): CreateCommunity, AddReviewer, RemoveReviewer, CreateTask, UpdateTask, CloseTask, SubmitContribution, AcceptSubmission, RejectSubmission. Caller = `unsafe.PreviousRealm().Address()`. Validation failures `panic` (abort); returned errors would not revert state.
- Reads: `Render("api/...")` returns JSON (stats, communities, tasks, submissions/{task|contributor|community}/x, submissions/accepted, audit). `Render("")` is markdown for gnoweb with user text escaped.
- Web app: static HTML/JS. Before reading it checks the node reports `onyx-1`; reads via `abci_query vm/qrender` (direct RPC, falling back to the hardened `/api/rpc` proxy). Writes go through the user's wallet (Adena) or a displayed gnokey command; no key ever reaches a server.
- Transaction states in the app: wallet non-success → the app checks the audit log for a new event by the same address; wallet success with hash → Broadcast, then polling the `tx` RPC → Confirmed / Failed on-chain / Unknown after 45s. What was and was not observed is recorded in README.md and docs/SECURITY-MODEL.md.
- Submission state machine: `pending → accepted | rejected` only. Task: `open → closed`.
- Evidence: the contributor supplies the SHA-256; the realm checks only its format. The app can check a hash against evidence held on the device. This is an integrity check, not proof of authenticity or quality.
- Tests: results are only those recorded in `docs/TEST_RESULTS.md` (Gno) and `docs/JS_TEST_RESULTS.md` (proxy and transaction-state tests).
- Limits: list queries scan all records; no pagination; no withdraw of a pending submission.

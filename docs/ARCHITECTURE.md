# Architecture
- One realm `gno.land/r/<you>/prooftrail`. State: `communities`, `tasks`, `submissions`, append-only `audit`. IDs are 1-based slice positions.
- Writes: exported crossing functions (`cur realm` first arg): CreateCommunity, AddReviewer, RemoveReviewer, CreateTask, UpdateTask, CloseTask, SubmitContribution, AcceptSubmission, RejectSubmission. Caller = `unsafe.PreviousRealm().Address()`.
- Reads: `Render("api/...")` returns JSON (stats, communities, tasks, submissions/{task|contributor|community}/x, submissions/accepted, audit). `Render("")` is markdown for gnoweb with user text escaped.
- Frontend: static HTML/JS. Reads via `abci_query vm/qrender` (direct RPC, falls back to `/api/rpc` proxy). Writes via the user's wallet; no keys ever reach a server.
- State machine: submission `pending → accepted | rejected` only. Task `open → closed`.
- Validation errors use `panic` because Gno does not revert state on returned errors.
- Known limits: list queries scan all records (fine at hackathon scale); no pagination; evidence hash is supplied by the client and is not re-checked on-chain.

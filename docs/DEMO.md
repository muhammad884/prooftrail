# Demo (verified path: gnokey in Termux, results shown on the website)
Prepare: two keys (`prooftrail` admin/reviewer, `builder`), both funded from the Onyx faucet. A fresh task for each take.
1. Website Home: show `onyx-1`, block height, counts. About page: “Where this data comes from”.
2. Admin: `CreateTask` (gnokey). Website Tasks shows it.
3. Builder: `SubmitContribution` with a SHA-256 of the evidence. Website Review shows `pending`.
4. On Review, open “Verify evidence on this device”, paste the evidence: Match.
5. Admin: `AcceptSubmission`. History shows `accepted`, reason, and the audit log.
6. Run `AcceptSubmission` again: it fails with “already accepted”.
Say plainly: the hash proves the bytes are unchanged, not that the work is true or good. Do not present Adena signing as working until tested on Android.

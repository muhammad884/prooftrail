# Demo (reliable path: gnokey in Termux for actions, website for results)
Prepare: keys `prooftrail` (admin/reviewer) and `builder`, both funded from the Onyx faucet.
1. Home: show `onyx-1`, block height, counts. About: “Where this data comes from”.
2. Admin: `CreateTask` with gnokey. Tasks page shows it.
3. Builder: `SubmitContribution` with a SHA-256 of the evidence. Review page shows `pending`.
4. Review: “Verify evidence on this device”, paste the evidence: Match (integrity only).
5. Admin: `AcceptSubmission`. History shows `accepted`, reason, audit log.
6. Run `AcceptSubmission` again: fails with “already accepted”.
Optional, honest wallet moment: create a community from the website with Adena. If Adena says “rejected by the user”, wait: the app checks the chain and reports whether it went through. Say this plainly; do not present it as a clean confirmation.
Say plainly: a matching hash shows these exact bytes are what was hashed; it does not prove authenticity, authorship, or quality.

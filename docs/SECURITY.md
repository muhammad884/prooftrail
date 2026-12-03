# Security
Enforced in the realm (and covered by tests in `prooftrail_test.gno`, **not yet executed**):
- Admin-only: CreateTask, UpdateTask, CloseTask, AddReviewer, RemoveReviewer.
- Reviewer-only: Accept/Reject; reviewers cannot review their own submission.
- No double decisions; accepted/rejected records are never edited or deleted; rejected ones stay visible; all actions go to an append-only audit log.
- Duplicate protection: one active/accepted submission per builder per task; same evidence hash rejected per task.
- Task text can't change once submissions exist.
- Evidence is untrusted: https only, length-limited, forbidden characters rejected, shown as escaped text; links use `rel="noopener noreferrer nofollow"`.
Not claimed: the SHA-256 proves the evidence is unchanged, not that the work is good or true. Reviewer decisions are human judgement. Reviewer sybil/collusion is out of scope. No secrets are stored on-chain.

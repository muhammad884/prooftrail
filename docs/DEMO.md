# Demo plan (about 90 seconds, recorded on a phone)

Everything shown is real Onyx data. The demo community is #8 "ProofTrail Demo" (tasks #2 and #3; submission #2 accepted, #3 rejected). Record on the production site, in light mode, with other tabs closed.

## Before recording (optional, for the Reject dialog)
All current submissions are already decided, so Review shows "Nothing waiting for review". To show the Reject dialog, create one pending submission with the builder key (one transaction, about 0.3 GNOT):
```
R=gno.land/r/g1nnfdg26xumukuxjevxtfz2wv09dt6x0zwmjmpr/prooftrail; N=https://rpc.onyx.testnets.gno.land:443
H=$(printf '%s' 'Bug report with steps by builder' | sha256sum | cut -d' ' -f1); echo "$H"
gnokey maketx call -pkgpath "$R" -func "SubmitContribution" -args "3" -args "https://github.com/muhammad884/prooftrail/issues" -args "$H" -args "Second attempt with a specific report." -gas-fee 40000ugnot -gas-wanted 35000000 -chainid onyx-1 -remote $N builder
```
It should print `(4 int)`. Do not press Confirm in the browser while recording; Cancel only.

## Script
| Time | Screen | Say |
|---|---|---|
| 0:00 | Home | "ProofTrail records who contributed what, who reviewed it and what was decided, on Gno.land. This page reads live from the Onyx testnet; the block number at the top shows it." |
| 0:10 | Tasks, then the task "Document the verification page" | "A community posts a task. Contributors submit a link and a SHA-256 hash of their evidence." |
| 0:20 | Review (needs the pending submission above) | "Reviewers decide. Rejecting needs a reason and a confirmation, because the decision is permanent on-chain." Press Reject with an empty reason, then with a reason, then Cancel. |
| 0:35 | `#/verify/2` | "Every decision has a public proof page with four separate checks: the record exists, the reviewer's decision, the evidence hash, and how to verify independently. There is no single verified badge, on purpose." |
| 0:50 | Evidence integrity on `#/verify/2` | Paste `Verification page documentation by builder`, press Check hash: "It matches the hash recorded on-chain. That shows these exact bytes are what was hashed. It does not show who wrote them or that the work is good." |
| 1:05 | `#/verify/3` | "Rejections stay on the record with the reviewer's reason." |
| 1:15 | `#/u/g1e9289jht47p6rgs9cmyg928ux74h9vz5w5urj7` | "A contributor profile lists records by community. These are counts, not a score." |
| 1:25 | Independent verification box | "Do not trust this page alone: these gnokey commands read the same realm directly." |
| 1:30 | Close | "Open source, Apache-2.0, tests in the repository, and the limits are documented." |

## Say plainly
- A matching hash is an integrity check only. It does not prove authorship, authenticity or quality.
- A wallet address is not proof of a real-world identity.
- There is no payment or escrow.
- If you show wallet signing: Adena may report "rejected by the user" even though the chain recorded the action; the app checks the chain and says so. Do not present it as a clean confirmation.
- The tests that use mocks are mocks. The Gno realm tests (19) ran against the Gno test environment.

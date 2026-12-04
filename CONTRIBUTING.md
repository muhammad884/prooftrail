# Contributing to ProofTrail

Thanks for your interest. ProofTrail is a small testnet prototype, so contributions are most useful when they are focused and carefully verified.

## Getting started
1. Fork the repository and clone your fork.
2. Read [README.md](README.md), [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), and [docs/SECURITY-MODEL.md](docs/SECURITY-MODEL.md).
3. Create a branch for one change.

## Development environment
The project was built on an Android phone with Termux (Go, Node.js, Git, jq). Other environments should work but have not been verified. You need:
- Go and the `gno` and `gnokey` tools, built from the official Gno repository (see the README, "Getting started").
- Node.js, for the proxy, transaction-state tests, and link checker. No npm packages are used.

There is no build step for the web app; `web/` is static HTML, CSS, and JavaScript.

## Testing requirements
Run the checks that match your change and include the real output in your pull request:
```
sh scripts/run-tests.sh        # Gno realm tests (needs gno)
node scripts/test-proxy.js
node scripts/test-tx-flow.js
sh scripts/check-docs.sh       # includes the local link checker
```
- Realm changes need Gno tests, including tests that the bad case is rejected. Calls across a realm boundary abort rather than return a recoverable panic; see the `mustPanic` helper in `realm/prooftrail_test.gno`.
- Do not claim a test passed unless you ran it. Say which tests ran, which used mocks, and which were checked against the real Onyx testnet.

## Coding expectations
- Keep changes small and consistent with the existing style.
- Add no dependency or build tooling without discussing it in an issue first.
- Treat all on-chain text as untrusted: escape it before putting it in the page.
- Never commit private keys, mnemonics, passwords, or tokens.
- The deployed realm is a fixed target. Propose realm changes in an issue first; they may require a new realm path and have compatibility consequences.

## Pull request process
1. Describe what changed and why.
2. List the checks you ran and their results.
3. Link the related issue, if any.
4. Keep documentation in the same pull request as the behavior it describes.

The maintainer reviews on a best-effort basis.

## Documentation expectations
Documentation must separate what is implemented, what is in progress, and what is only an idea. Do not describe planned features as existing. Do not state a technical fact about Gno, Adena, or the chain unless it was verified; label it unverified otherwise. Do not claim that a matching evidence hash establishes that a contribution is true, that a wallet address identifies a real person, or that contributions are independently verified.

## Security issues
Do not open public issues for vulnerabilities. See [SECURITY.md](SECURITY.md).

## License
By contributing you agree that your contribution is licensed under the Apache License 2.0, as described in [LICENSE](LICENSE).

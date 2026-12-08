#!/data/data/com.termux/files/usr/bin/sh
# Fails if docs disagree with docs/TEST_RESULTS.md, required files are missing, or wording overclaims.
cd "$(dirname "$0")/.." || exit 1
T=docs/TEST_RESULTS.md; BAD=0
for f in LICENSE CONTRIBUTING.md SECURITY.md docs/SECURITY-MODEL.md docs/ARCHITECTURE.md scripts/verify-record.js scripts/live-smoke.js .github/workflows/ci.yml; do
  [ -f "$f" ] && echo "OK   exists: $f" || { echo "MISSING $f"; BAD=1; }
done
[ -f docs/SECURITY.md ] && { echo "STALE docs/SECURITY.md should be docs/SECURITY-MODEL.md"; BAD=1; }
grep -q "Apache License" LICENSE && grep -q "Version 2.0" LICENSE && grep -q "Apache License 2.0" README.md && echo "OK   license: Apache-2.0 in LICENSE and README" || { echo "LICENSE/README license mismatch"; BAD=1; }
if grep -E -q "[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}" SECURITY.md; then echo "SECURITY.md contains an email address; contacts must be approved by the maintainer"; BAD=1; fi
if grep -n -i -E "is (now )?enabled|has been enabled" SECURITY.md; then echo "SECURITY.md must not claim private reporting is enabled"; BAD=1; fi
[ -f "$T" ] || { echo "MISSING $T (run scripts/run-tests.sh)"; exit 1; }
P=$(grep -o 'Passed: [0-9]*' $T | grep -o '[0-9]*'); F=$(grep -o 'Failed: [0-9]*' $T | grep -o '[0-9]*')
echo "TEST_RESULTS.md: passed=$P failed=$F"
grep -q "$P passed, $F failed" README.md && echo "OK   README matches" || { echo "MISMATCH README"; BAD=1; }
for w in "proves the evidence" "not altered after" "hash proves" "signing works" "not yet executed" "not been compiled" "9 tests" "untested on Android" "Android support is untested" "needs a new package path"; do
  if grep -rniI -- "$w" web/app.js README.md SECURITY.md CONTRIBUTING.md docs/SECURITY-MODEL.md docs/DEMO.md docs/ARCHITECTURE.md; then echo "OVERCLAIM/STALE: $w"; BAD=1; fi
done
if command -v node >/dev/null 2>&1; then node scripts/check-links.js || BAD=1; else echo "node not found: link check skipped"; BAD=1; fi
[ $BAD = 0 ] && echo "DOCS CONSISTENT" || echo "DOCS NEED FIXES"; exit $BAD

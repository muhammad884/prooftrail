#!/data/data/com.termux/files/usr/bin/sh
# Fails if docs disagree with docs/TEST_RESULTS.md or contain overclaiming wording.
cd "$(dirname "$0")/.." || exit 1
T=docs/TEST_RESULTS.md; BAD=0
[ -f "$T" ] || { echo "MISSING $T (run scripts/run-tests.sh)"; exit 1; }
P=$(grep -o 'Passed: [0-9]*' $T | grep -o '[0-9]*'); F=$(grep -o 'Failed: [0-9]*' $T | grep -o '[0-9]*')
echo "TEST_RESULTS.md: passed=$P failed=$F"
grep -q "$P passed, $F failed" README.md && echo "OK README matches" || { echo "MISMATCH README"; BAD=1; }
for w in "proves the evidence" "not altered after" "hash proves" "signing works" "not yet executed" "not been compiled" "9 tests" "untested on Android" "Android support is untested"; do
  if grep -rniI -- "$w" web/app.js README.md docs/SECURITY.md docs/DEMO.md docs/ARCHITECTURE.md; then echo "OVERCLAIM: $w"; BAD=1; fi
done
[ $BAD = 0 ] && echo "DOCS CONSISTENT" || echo "DOCS NEED FIXES"; exit $BAD

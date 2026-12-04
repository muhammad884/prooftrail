# JS test results (generated, not hand-edited)
Date (UTC): 2026-12-04T07:09:13Z
node: v24.17.0
Commit: 52d183c

## RPC proxy (scripts/test-proxy.js)
```
PASS GET rejected -> 405
PASS malformed JSON string -> 400
PASS body getter throws -> 400
PASS array/batch rejected -> 400
PASS params not object -> 400
PASS method not allowed -> 403
PASS abci_query other path -> 403
PASS oversized body -> 413
PASS upstream HTTP 500 -> 502
PASS upstream non-JSON -> 502
PASS upstream unreachable -> 502
PASS upstream timeout -> 504
PASS valid forwarded -> 200
PASS status allowed -> 200
ALL PASSED
```

## Transaction-state logic, mocked wallet and RPC (scripts/test-tx-flow.js)
```
PASS broadcast then CONFIRMED
PASS broadcast then FAILED on-chain
PASS broadcast, never found -> UNKNOWN (not success)
PASS success without hash -> cannot confirm
PASS wallet says rejected, chain recorded it
PASS wallet says rejected, chain has nothing
PASS someone else's event is not mine
PASS bad hash blocked before wallet
ALL PASSED
```

# JS test results (generated, not hand-edited)
Date (UTC): 2026-12-05T12:34:11Z
node: v24.17.0

## RPC proxy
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

## Transaction-state logic (mocked wallet and RPC)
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

## Verification page (mocked RPC)
```
PASS valid pending submission shows record, 4 separate checks, Not checked
PASS accepted submission: reviewer, reason, authorization derived from audit
PASS rejected submission keeps reason and shows rejected tag
PASS reviewer removed before deciding -> audit-derived warning
PASS reviewer added before deciding -> authorized
PASS missing submission id -> clear 'No submission', not an error
PASS invalid ID "abc" -> rejected without any RPC call
PASS invalid ID "0" -> rejected without any RPC call
PASS invalid ID "-1" -> rejected without any RPC call
PASS invalid ID "1.5" -> rejected without any RPC call
PASS invalid ID "" -> rejected without any RPC call
PASS invalid ID "1e3" -> rejected without any RPC call
PASS invalid ID "99999999999999999999" -> rejected without any RPC call
PASS invalid ID "1 2" -> rejected without any RPC call
PASS invalid ID "<script>" -> rejected without any RPC call
PASS RPC failure (http500) -> 'Could not read', never 'No submission'
PASS RPC failure (rpcerror) -> 'Could not read', never 'No submission'
PASS RPC failure (notarray) -> 'Could not read', never 'No submission'
PASS missing evidence (no URL, no hash) -> says so, integrity cannot be checked
PASS invalid recorded hash -> flagged, not checkable
PASS missing audit history -> record still shown, nothing invented
PASS hostile text is escaped; non-https link is not clickable
PASS integrity check: matching bytes -> match; different bytes -> no match
PASS route #/verify/1 renders through the real router; History links to it
24/24 passed
ALL PASSED
```

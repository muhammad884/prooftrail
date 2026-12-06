# JS test results (generated, not hand-edited)
Date (UTC): 2026-12-06T21:49:39Z
node: v24.17.0

## test-proxy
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

## test-tx-flow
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

## test-verify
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

## test-profile
```
PASS valid profile: counts, grouping, order, links, disclaimers
PASS profile with no contributions -> empty state, no invented data
PASS only accepted records -> no rejected note
PASS invalid address "abc" -> rejected without any RPC call
PASS invalid address "g1" -> rejected without any RPC call
PASS invalid address "G1aaaaaaaaaaaaaaaaaaaaaa" -> rejected without any RPC call
PASS invalid address "g1aaaaaaaaaaaaaaaaaaaaaa" -> rejected without any RPC call
PASS invalid address "g1aaaaaaaaaaaaaaaaaaaaaa" -> rejected without any RPC call
PASS invalid address "g1aaaaaaaaaaaaaaaaaaaaaa" -> rejected without any RPC call
PASS invalid address "g1<script>alert(1)</scri" -> rejected without any RPC call
PASS invalid address "xxxxxxxxxxxxxxxxxxxxxxxx" -> rejected without any RPC call
PASS invalid address "g1AAAAAAAAAAAAAAAAAAAAAA" -> rejected without any RPC call
PASS no address and no wallet -> asks to connect, no RPC call
PASS no address with a connected wallet -> shows own profile
PASS RPC failure -> 'Could not read', never 'no contributions'
PASS hostile community/task names are escaped
PASS router: #/u/<addr> and the old #/builder/<addr> both work; nav has a profile link when connected
PASS History and the proof page link contributors to #/u/
18/18 passed
ALL PASSED
```

## test-ui
```
PASS tab bar: 4 tabs + More; top bar lists every page
PASS active tab for #/ is #/
PASS active tab for #/tasks is #/tasks
PASS active tab for #/task/3 is #/tasks
PASS active tab for #/submit/3 is #/tasks
PASS active tab for #/review is #/review
PASS active tab for #/history is #/history
PASS active tab for #/verify/9 is #/history
PASS a page outside the tabs (#/about) highlights no tab
PASS More menu toggles and the profile link appears after connecting
PASS Reject without a reason: error shown, no dialog, wallet never called
PASS a stale 'reason required' message is cleared once the reason is filled
PASS Reject with a reason: dialog first; Cancel sends nothing
PASS Reject confirmed: exactly one wallet request with the right function and arguments
PASS Close task: invalid ID blocked; valid ID asks first, then sends once
PASS the real Review and Community views use the confirmation (no direct Reject/Close buttons left)
16/16 passed
ALL PASSED
```

## check-contrast
```
PASS light ink on bg: 16.96:1
PASS light ink on surface: 17.72:1
PASS light mut on bg: 7.40:1
PASS light mut on surface: 7.73:1
PASS light acc on bg: 5.24:1
PASS light acc on surface: 5.47:1
PASS light acc-ink on acc: 5.47:1
PASS light ok on bg: 4.80:1
PASS light ok on surface: 5.02:1
PASS light warn on bg: 4.81:1
PASS light warn on surface: 5.02:1
PASS light bad on bg: 6.19:1
PASS light bad on surface: 6.47:1
PASS dark ink on bg: 16.65:1
PASS dark ink on surface: 15.64:1
PASS dark mut on bg: 7.87:1
PASS dark mut on surface: 7.40:1
PASS dark acc on bg: 10.46:1
PASS dark acc on surface: 9.83:1
PASS dark acc-ink on acc: 9.18:1
PASS dark ok on bg: 11.18:1
PASS dark ok on surface: 10.50:1
PASS dark warn on bg: 11.67:1
PASS dark warn on surface: 10.96:1
PASS dark bad on bg: 7.04:1
PASS dark bad on surface: 6.62:1
PASS light bad-ink on danger button: 6.47:1
PASS dark bad-ink on danger button: 6.74:1
ALL PASSED
```

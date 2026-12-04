#!/data/data/com.termux/files/usr/bin/sh
# Checks the REAL `tx` RPC response shape the web app relies on (tx_result.ResponseBase.Error).
cd "$(dirname "$0")/.." || exit 1
RPC=https://rpc.onyx.testnets.gno.land:443
post() { curl -s -X POST -H 'content-type: application/json' -d "$1" "$RPC"; }
BLOCK=$(post '{"jsonrpc":"2.0","id":1,"method":"block","params":{"height":"1605709"}}')
echo "txs in deploy block: $(echo "$BLOCK" | jq -c '.result.block.data.txs | length')"
HASH=$(echo "$BLOCK" | python3 -c "import sys,json,base64,hashlib;t=json.load(sys.stdin)['result']['block']['data']['txs'][0];print(base64.b64encode(hashlib.sha256(base64.b64decode(t)).digest()).decode())")
echo "computed tx hash : $HASH"
echo "hash in README   : $(grep -o 'ifocl[^`]*' README.md | head -1)"
echo "--- tx lookup of that known-good tx:"
post '{"jsonrpc":"2.0","id":1,"method":"tx","params":{"hash":"'"$HASH"'"}}' | jq -c '{height:.result.height, tx_result_keys:(.result.tx_result|keys), responsebase_keys:(.result.tx_result.ResponseBase|keys), error_field:(.result.tx_result.ResponseBase.Error // null), rpc_error:.error}'
echo "--- tx lookup of an unknown hash (the app treats this as 'not yet'):"
post '{"jsonrpc":"2.0","id":1,"method":"tx","params":{"hash":"AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="}}' | jq -c '{result:.result, error:.error}'

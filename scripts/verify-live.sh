#!/data/data/com.termux/files/usr/bin/sh
# Reads the deployed realm straight from Onyx, bypassing the website, so you can compare with the app.
cd "$(dirname "$0")/.." || exit 1
REALM=$(grep -o 'gno.land/r/[^"]*' web/config.js | head -1)
RPC=https://rpc.onyx.testnets.gno.land:443
echo "Realm: $REALM"
echo "--- chain (expect network onyx-1):"
curl -s -X POST -H 'content-type: application/json' -d '{"jsonrpc":"2.0","id":1,"method":"status","params":{}}' $RPC | jq -r '.result.node_info.network, .result.sync_info.latest_block_height'
echo "--- stats straight from chain (compare with Home page):"
gnokey query vm/qrender -data "$REALM:api/stats" -remote $RPC
echo "--- submissions straight from chain:"
gnokey query vm/qrender -data "$REALM:api/submissions" -remote $RPC

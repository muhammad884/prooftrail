#!/data/data/com.termux/files/usr/bin/sh
# Usage: sh scripts/set-realm.sh g1youraddress...
# Writes your namespace into realm/gnomod.toml and web/config.js. Touches only this project.
set -e
[ -n "$1" ] || { echo "Usage: sh scripts/set-realm.sh <your g1 address>"; exit 1; }
cd "$(dirname "$0")/.."
sed -i "s#REPLACE_WITH_YOUR_G1_ADDRESS#$1#g" realm/gnomod.toml web/config.js
echo "Realm path: gno.land/r/$1/prooftrail"

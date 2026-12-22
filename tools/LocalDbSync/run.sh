#!/bin/bash
# Sync นนท์'s local CHR-NEXUS from the main CHR-Nexus (schema + data). Reads both connection
# strings from the API's dotnet user-secrets (Main + Local) without printing them.
#   bash tools/LocalDbSync/run.sh build   -> builds CHR-NEXUS_SYNC on the local server + verifies
#   bash tools/LocalDbSync/run.sh swap    -> old CHR-NEXUS -> CHR-NEXUS_old_<date>, CHR-NEXUS_SYNC -> CHR-NEXUS
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"
API="$HERE/../../backend/CHR.Nexus.Api"
SECRETS=$(cd "$API" && dotnet user-secrets list)
export SRC_CS=$(echo "$SECRETS" | grep "^ConnectionStrings:Main" | sed 's/^[^=]*= //')
export DST_CS=$(echo "$SECRETS" | grep "^ConnectionStrings:Local" | sed 's/^[^=]*= //')
[ -n "$SRC_CS" ] && [ -n "$DST_CS" ] || { echo "missing ConnectionStrings:Main or :Local in user-secrets"; exit 1; }
cd "$HERE" && dotnet run -c Release -- "$@"

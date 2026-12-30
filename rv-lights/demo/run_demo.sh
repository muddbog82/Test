#!/usr/bin/env bash
# Start a throwaway Home Assistant with simulated RV lights.
# Usage: demo/run_demo.sh [/path/to/hass] [config-dir]
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
hass="${1:-hass}"
cfg="${2:-$(mktemp -d)}"
mkdir -p "$cfg/www" "$cfg/custom_components"
cp "$root/www/rv-lights-card.js" "$cfg/www/"
cp -r "$root/demo/custom_components/rv_lights_sim" "$cfg/custom_components/"
cp "$root/demo/configuration.yaml" "$root/demo/rv-lights.yaml" "$cfg/"
echo "Demo config: $cfg"
exec "$hass" -c "$cfg"

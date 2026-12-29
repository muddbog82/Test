#!/usr/bin/env bash
# Start a throwaway Home Assistant with simulated camper hardware.
# Usage: demo/run_demo.sh [/path/to/hass] [config-dir]
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
hass="${1:-hass}"
cfg="${2:-$(mktemp -d)}"
mkdir -p "$cfg/packages" "$cfg/custom_templates" "$cfg/www" "$cfg/custom_components"
cp "$root/packages/generator_control.yaml" "$cfg/packages/"
cp "$root/dashboards/camper-power.yaml" "$cfg/"
cp "$root/www/generator-control-card.js" "$cfg/www/"
cp -r "$root/demo/custom_components/camper_sim" "$cfg/custom_components/"
# Shorten the waits so the demo is quick to try.
sed -e "s/'prime_wait': 60/'prime_wait': 8/" -e "s/'start_wait': 60/'start_wait': 12/" \
    -e "s/'stop_wait': 30/'stop_wait': 8/" -e "s/'shore_unsafe_debounce': 30/'shore_unsafe_debounce': 5/" \
    -e "s/'shore_restored_debounce': 300/'shore_restored_debounce': 20/" -e "s/'battery_debounce': 120/'battery_debounce': 5/" \
    -e "s/'min_runtime': 600/'min_runtime': 20/" -e "s/'battery_cooldown': 1800/'battery_cooldown': 60/" \
    "$root/custom_templates/generator_control.jinja" > "$cfg/custom_templates/generator_control.jinja"
cp "$root/demo/configuration.yaml" "$cfg/configuration.yaml"
echo "Demo config: $cfg"
exec "$hass" -c "$cfg"

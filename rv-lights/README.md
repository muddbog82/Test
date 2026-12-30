# RV Lights card

A compact, dark Home Assistant card that puts every RV light in one place, along with the water pump, camera relay, and refrigerator and freezer temperatures. It uses the same colors as the generator card.

## Install

1. Copy `www/rv-lights-card.js` to `/homeassistant/www/rv-lights-card.js`, next to `generator-control-card.js`.
2. Go to **Settings > Dashboards**, open the three-dot menu, and choose **Resources**.
3. Add a resource with the URL `/local/rv-lights-card.js` and the type **JavaScript module**.
4. Reload the page.
5. Edit your RV Dashboard, choose **Add card**, and search for **RV Lights**. You can also add a **Manual** card and paste:

   ```yaml
   type: custom:rv-lights-card
   title: Lights
   ```

If you replace the file later, change the resource URL to `/local/rv-lights-card.js?v=2` so the browser loads the new version.

## Use

- Tap a light to turn it on or off.
- Hold a light to open its details and history.
- Tap the count next to a zone to switch the whole zone. It turns the zone off if any light in it is on, and on if they are all off.
- Tap **All off** to turn off every light on the card.
- Tap **Water pump** or **Cameras** under Utilities to switch that relay. **All off** and the zone toggles only affect lights.
- Tap **Fridge** or **Freezer** to see its history. A reading turns red when the fridge is above 41°F or the freezer is above 10°F.

A red dot on a dimmed tile means that light is unavailable.

## How lights are found

The card looks for `light` entities and for `switch` entities with "light" or "lamp" in the name. When a light and a switch have the same name, it shows only the light. Hidden entities and light groups are skipped.

Lights are sorted into **Inside**, **Garage**, and **Outside** by their name and area. Exterior lights go under Outside even when their relay is on the Main board.

The Utilities section looks for a switch named like "Water Pump" or "Camera System", and for temperature sensors named like "Refrigerator" or "Freezer". Anything it can't find is left off.

## Customize

See `rv-lights-card.yaml` for the options.

| Option | What it does |
| --- | --- |
| `title` | The small heading at the top |
| `columns` | Tiles per row, from 2 to 8 (default 3) |
| `exclude` | Entities to leave off the card |
| `include` | Extra `light`, `switch`, or `input_boolean` entities to add |
| `overrides` | Change a light's `name`, `icon`, or `zone` |
| `utilities` | Set the water pump, camera, refrigerator, or freezer entity, or use `false` to hide them |
| `zones` | List every light yourself and skip automatic discovery |

To list the lights yourself:

```yaml
type: custom:rv-lights-card
title: Lights
zones:
  - name: Inside
    entities:
      - switch.interior_lights
      - entity: light.master_bedroom_light
        name: Bedroom
        icon: mdi:bed-outline
  - name: Outside
    entities:
      - light.awning_lights
```

To point the utilities at specific entities or change when a temperature turns red:

```yaml
type: custom:rv-lights-card
utilities:
  water_pump: switch.water_pump
  camera: switch.camera_system
  refrigerator:
    entity: sensor.refrigerator
    warn_above: 41
  freezer:
    entity: sensor.freezer
    warn_above: 10
```

Each utility also accepts `name` and `icon`. Set one to `false` to hide it, or set `warn_above: false` to turn off the red warning.

## Try it without hardware

```bash
demo/run_demo.sh hass
```

This starts a temporary Home Assistant at `http://localhost:8123` with simulated lights. After onboarding, open **RV Lights** in the sidebar.

The browser test expects a demo user named `demo` with password `demo-pass` and needs `playwright-core`:

```bash
node tests/e2e.js desktop
node tests/e2e.js mobile
```

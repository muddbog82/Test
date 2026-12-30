# RV Lights card

A compact, dark Home Assistant card that puts every RV light in one place. It uses the same colors as the generator card.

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

A red dot on a dimmed tile means that light is unavailable.

## How lights are found

The card looks for `light` entities and for `switch` entities with "light" or "lamp" in the name. When a light and a switch have the same name, it shows only the light. Hidden entities and light groups are skipped.

Lights are sorted into **Inside**, **Garage**, and **Outside** by their name and area. Exterior lights go under Outside even when their relay is on the Main board.

## Customize

See `rv-lights-card.yaml` for the options.

| Option | What it does |
| --- | --- |
| `title` | The small heading at the top |
| `columns` | Tiles per row, from 2 to 8 (default 3) |
| `exclude` | Entities to leave off the card |
| `include` | Extra `light`, `switch`, or `input_boolean` entities to add |
| `overrides` | Change a light's `name`, `icon`, or `zone` |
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

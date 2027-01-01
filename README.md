# Camper generator control

Home Assistant control for a camper generator: four ZMPT101B voltage sensors on an ESP32, a control package, and a custom Lovelace card.

Requires Home Assistant 2026.11 or newer and ESPHome 2026.11 or newer. Tested with Home Assistant 2026.12.4 and ESPHome 2026.12.3.

| Path | Install to |
| --- | --- |
| `esphome/camper-power.yaml` | Your ESPHome configuration folder |
| `packages/generator_control.yaml` | `/config/packages/` |
| `custom_templates/generator_control.jinja` | `/config/custom_templates/` |
| `www/generator-control-card.js` | `/config/www/` |
| `dashboards/camper-power.yaml` | Optional YAML dashboard |

## 1. Wire the voltage sensors

Work with shore power unplugged and the generator off. Use an insulated enclosure and fuse the mains taps.

| Reading | ESP32 pin | Home Assistant entity |
| --- | --- | --- |
| Generator L1 | GPIO 32 | `sensor.generator_l1_voltage` |
| Generator L2 | GPIO 33 | `sensor.generator_l2_voltage` |
| Shore L1 | GPIO 34 | `sensor.shore_l1_voltage` |
| Shore L2 | GPIO 35 | `sensor.shore_l2_voltage` |

- Connect each module between its leg and neutral on the source side of the transfer switch.
- Connect the module's GND to ESP32 GND and OUT to the listed pin.
- If the module is powered from 5V, add a voltage divider on OUT so it stays below 3.3V. Some modules also run on 3.3V.
- Power the ESP32 and Home Assistant from the house battery so they stay up when shore power drops.

## 2. Flash the ESP32

1. Copy `esphome/secrets.example.yaml` to `esphome/secrets.yaml` and fill it in. Generate the API key with `openssl rand -base64 32`.
2. Flash with `esphome run esphome/camper-power.yaml`.
3. Add the **Camper Power** device in Home Assistant when it is discovered.

The configuration creates **Generator** and **Shore** sub-devices so the entity IDs above come out exactly. Leave `relation: via` as it is and don't add an `area` in ESPHome. You can assign areas in Home Assistant after the device is added.

## 3. Calibrate each channel

1. Apply power to one source and watch the ESPHome log. Each channel prints a line like `[calibration] generator_l1 raw: 0.1834`.
2. Adjust the module's potentiometer so the raw value is around 0.2 to 0.4 at 120V.
3. Measure that leg with a multimeter.
4. In the `substitutions` block, set `generator_l1_raw` to the logged value and `generator_l1_volts` to the multimeter reading.
5. Repeat for the other three channels and flash again.
6. Check that each reading is within a couple of volts of the multimeter, and reads 0 with power off.

Readings below `noise_floor_volts` (10V) are reported as 0.

## 4. Install the Home Assistant package

1. Copy `packages/generator_control.yaml` and `custom_templates/generator_control.jinja` into `/config`.
2. Enable packages in `configuration.yaml` if they aren't already:

   ```yaml
   homeassistant:
     packages: !include_dir_named packages
   ```

3. In `generator_control.yaml`, replace both occurrences of `notify.mobile_app_your_phone` with your phone's action.
4. Restart Home Assistant. The first start applies the default settings. Later changes you make on the card are kept.

The package uses `switch.generator_start`, `switch.generator_prime`, and `sensor.main_board_battery_voltage`.

To also send SMS, uncomment the SMS action in `script.generator_alert` and fill in your SMS service.

## 5. Add the card

1. Copy `www/generator-control-card.js` to `/config/www/`. Restart Home Assistant if the `www` folder is new.
2. Go to **Settings > Dashboards**, open the menu, choose **Resources**, and add `/local/generator-control-card.js` as a JavaScript module.
3. Create a dashboard with a **Panel** view and add this card:

   ```yaml
   type: custom:generator-control-card
   title: Camper generator
   backdrop: true
   ```

`backdrop` adds the dark page background. Leave it off when the card sits in a layout with other cards.

## How it works

**Start.** Start is held for 3 seconds. If neither generator leg reaches 100V within 1 minute, Prime is pulsed for 1 second, the controller waits 1 minute, and tries again. After 3 failed attempts it switches to Manual, shows a fault, and sends a critical alert. Prime held for 5 seconds stops the generator.

**Shore backup.** Starts the generator when either shore leg is below 104V or above 132V for 30 seconds.

**Shore power returning.** When both shore legs stay between 108V and 128V for 1 minute, any automatic run stops: shore backup, boondocking, and the hot-weather charge. The 1 minute starts again if either leg leaves that range. A voltage between 104V and 108V, or between 128V and 132V, is neither a fault nor a restore, so the generator keeps running. A manual run is left running; stop it yourself, or switch to an automatic mode if you want shore power to stop it.

**Boondocking.** For lead-acid batteries. When shore power is absent and the battery stays below 11.5V for 2 minutes, the generator runs for 90 minutes. A further battery start waits at least 30 minutes after the last stop. If shore power returns and stays healthy for 1 minute, the charge stops early. 11.5V is a deep discharge for lead-acid, so consider raising it on the card.

**Hot weather boondocking.** In Boondocking mode with overnight quiet hours enabled, if it is 85°F or warmer outside, the generator starts 2 hours before the overnight session and runs until 2 minutes before it begins. The afternoon session never triggers this charge. The temperature comes from `weather.forecast_home` by default, and you can point it at another `weather` or temperature `sensor` entity under **Thresholds and settings**.

- This happens once per overnight period, even if the temperature drops after it starts.
- If the afternoon session falls inside this window, the charge stops for that session and resumes afterward if at least 15 minutes remain. This pause happens even when **Let a running generator finish** is on.
- If the condition first becomes true inside that window, the charge still starts as long as at least 15 minutes remain.
- A normal battery charge that is already running is extended through the window.
- If shore power returns and stays healthy for 1 minute, the charge stops.
- If the temperature reading is unavailable, this feature is skipped.

**Quiet hours.** There are two sessions, each with its own toggle and times. Overnight is on by default from 10 PM to 7 AM. Afternoon is off by default and set to 1 PM to 4 PM. During either session, automatic starts are blocked and an automatic run in progress is stopped. Both sessions share **Let a running generator finish**, which allows a run to continue, and **Override quiet hours once**, which allows automatic starts until the current or next session ends. A manual Start always works.

**Safety.**

- An automatic run is stopped after 12 hours and automation is switched off.
- If both generator legs drop out unexpectedly, automation is switched off and you are alerted.
- If only one generator leg has voltage for 15 seconds, you are alerted and the generator keeps running.
- A missing AC reading, or one not updated for a minute, blocks the starts that depend on it. The battery sensor only needs to be available, because the Main board's update rate is unknown.
- After a Home Assistant restart both relays are turned off. An interrupted start or stop is not resumed.

## Relay failsafe

Home Assistant turns off either relay that stays on for 7 seconds and keeps both from being on together. This protection depends on Home Assistant and its connection to the Main board, so a device-side cutoff is safer. Look in the Main board's settings for an option named auto-off, inching, or pulse mode, and set it to about 6 seconds.

If the Main board runs ESPHome, this adds a 6-second cutoff and an interlock. Change the pins and names to match the board:

```yaml
switch:
  - platform: gpio
    pin: GPIO25
    id: generator_start
    name: Generator Start
    initial_state: false
    restore_state: none
    interlock: [generator_prime]
    on_turn_on:
      - script.execute: start_cutoff
  - platform: gpio
    pin: GPIO26
    id: generator_prime
    name: Generator Prime
    initial_state: false
    restore_state: none
    interlock: [generator_start]
    on_turn_on:
      - script.execute: prime_cutoff

script:
  - id: start_cutoff
    mode: restart
    then:
      - delay: 6s
      - switch.turn_off: generator_start
  - id: prime_cutoff
    mode: restart
    then:
      - delay: 6s
      - switch.turn_off: generator_prime
```

## Try it without hardware

```bash
demo/run_demo.sh hass
```

This starts a temporary Home Assistant at `http://localhost:8123` with simulated sensors and shortened waits. Use the `camper_sim.configure` action in developer tools to change readings.

To run the integration tests, use the Python environment where Home Assistant is installed:

```bash
python tests/run_integration.py hass
```

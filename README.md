# RV Tanks card

Home Assistant card for Greg's RV Dashboard. It shows Fresh, Black 1, Black 2, Grey 1, and Grey 2 as 0% empty to 100% full. Fuel is a labeled placeholder, not a live level. Home Assistant pulses the tank drives. The card never turns a drive switch on. Fuel does not use a drive pulse.

`main_board` publishes the tank sensors. `motion_tank_board` has the drive relays.

Idle readings around 3.14 V (waste) and 4.97 V (fresh) are not tank levels. Until each tank has a driven empty voltage and a driven full voltage, the gauges stay uncalibrated.

Fuel is shown as a placeholder. The card does not read `sensor.fuel` and does not show a fuel percent.

## Install on `/homeassistant/`

1. Copy the pulse package:

   ```bash
   cp rv-tanks/Packages/rv_tanks.yaml /homeassistant/Packages/rv_tanks.yaml
   ```

2. Packages must already be loaded. Greg's Home Assistant uses:

   ```yaml
   homeassistant:
     packages: !include_dir_named Packages
   ```

3. Copy the card:

   ```bash
   cp rv-tanks/www/rv-tank-card.js /homeassistant/www/rv-tank-card.js
   ```

   Restart Home Assistant if `/homeassistant/www/` is new.

4. Open **Settings > Dashboards**, open the menu, choose **Resources**, and add `/local/rv-tank-card.js` as a **JavaScript module**.

5. Edit the RV Dashboard, add a **Manual** card, and paste:

   ```yaml
   type: custom:rv-tank-card
   title: Tanks
   ```

If you replace the card file later, change the resource URL to `/local/rv-tank-card.js?v=2` so the browser loads the new version.

## What the card shows

- Small text at the top with the last reading time.
- Five tank gauges labeled Fresh, Black 1, Black 2, Grey 1, and Grey 2.
- A Fuel gauge in the same style, labeled Fuel, marked Placeholder and Not a live level.
- **Read now**, which asks Home Assistant to cycle every tank.
- **Reading on / Reading off**. Off stays off until turned back on. While off, automatic and manual pulses do not run.
- **Calibration**, where empty and full driven voltages can be saved later.

Before calibration, each tank gauge shows a dash, **Uncalibrated**, and **No driven reading**. The card does not treat the live idle sensor voltage as a fill level. The Fuel gauge always shows a dash, **Placeholder**, and **Not a live level**.

## How a read works

Automatic reads run at 9:00 AM, 12:00 PM, 3:00 PM, 6:00 PM, and 9:00 PM. None run overnight.

For each tank, `script.rv_tank_read_all`:

1. Turns every tank drive off.
2. Turns that tank's drive on.
3. Waits for the settle time (`input_number.tank_settle_ms`, default 500 ms).
4. Samples the tank sensor.
5. Turns the drive off.
6. Stores the driven voltage.

The script always finishes by turning every drive off. A watchdog also turns off any drive that stays on for 5 seconds. Turning reading off stops the script and turns every drive off.

Sensors:

- `sensor.fresh_water_tank`
- `sensor.black_tank_1`
- `sensor.black_tank_2`
- `sensor.grey_tank_1`
- `sensor.grey_tank_2`

Drives:

- `switch.tank_drive_fresh`
- `switch.tank_drive_black_1`
- `switch.tank_drive_black_2`
- `switch.tank_drive_grey_1`
- `switch.tank_drive_grey_2`

## Calibrate later

1. Turn **Reading on**.
2. With a tank empty, tap **Read now** and note the driven voltage under that gauge.
3. Open **Calibration**, enter that empty voltage and the full voltage once you have it, and tap **Save**.
4. Repeat for each tank. Fresh, black, and grey need their own empty and full values.

Leave a field blank to keep that tank uncalibrated. Do not enter the idle 3.14 V or 4.97 V readings.

## Preview without hardware

Open `rv-tanks/demo/index.html` in a browser. The preview uses the current idle voltages, shows the uncalibrated tank gauges, and shows Fuel as a placeholder even if `sensor.fuel` is present.

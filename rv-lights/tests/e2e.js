// Browser test for the RV Lights card against the demo Home Assistant.
// Usage: node tests/e2e.js [desktop|mobile]
// Env: HA_URL (default http://localhost:8123), HA_USER, HA_PASS, CHROME
const assert = require("node:assert/strict");
const { chromium } = require("playwright-core");

const BASE = process.env.HA_URL || "http://localhost:8123";
const mobile = process.argv[2] === "mobile";

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME || "/usr/local/bin/google-chrome", args: ["--no-sandbox"] });
  const ctx = await browser.newContext(mobile
    ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, colorScheme: "dark" }
    : { viewport: { width: 1280, height: 900 }, colorScheme: "dark" });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));

  await page.goto(`${BASE}/rv-lights/lights`);
  await page.locator("input[name=username]").fill(process.env.HA_USER || "demo");
  await page.locator("input[name=password]").fill(process.env.HA_PASS || "demo-pass");
  await page.locator("input[name=password]").press("Enter");
  const card = page.locator("rv-lights-card");
  await card.locator(".tile").first().waitFor({ timeout: 30000 });

  const call = (d, s, data) => page.evaluate(([d, s, data]) => document.querySelector("home-assistant").hass.callService(d, s, data), [d, s, data]);
  const waitState = (id, want) => page.waitForFunction(([id, want]) => document.querySelector("home-assistant").hass.states[id]?.state === want, [id, want], { timeout: 5000 });
  const press = (loc) => (mobile ? loc.tap() : loc.click());
  const tile = (id) => card.locator(`.tile[data-entity="${id}"]`);
  const status = () => card.locator("#status").textContent();
  const waitStatus = (t) => page.waitForFunction((t) => {
    const find = (r) => r.querySelector("rv-lights-card") || [...r.querySelectorAll("*")].map((e) => e.shadowRoot && find(e.shadowRoot)).find(Boolean);
    return find(document)?.shadowRoot.getElementById("status").textContent === t;
  }, t, { timeout: 5000 });

  const layout = () => card.evaluate((c) => c._zones.map((z) => [z.name, z.lights.map((l) => l.entity)]));
  const zones = await layout();
  assert.deepEqual(zones, [
    ["Inside", ["switch.interior_lights", "switch.living_room_light", "light.master_bedroom_light"]],
    ["Garage", ["switch.garage_interior_light_1", "switch.garage_interior_light_2", "light.garage_light"]],
    ["Outside", ["light.awning_lights", "light.fuel_station_lights", "light.undercarriage_lights", "light.rear_exterior_lights", "light.front_cap_exterior_lights", "switch.garage_exterior_lights"]],
  ]);
  const ids = zones.flatMap((z) => z[1]);
  await call("homeassistant", "turn_off", { entity_id: ids });
  await waitStatus("0 of 12 on");
  assert.equal(await card.locator("#alloff").isDisabled(), true);

  const overflow = await card.evaluate((c) => {
    const r = c.shadowRoot.getElementById("root");
    const clipped = [...c.shadowRoot.querySelectorAll(".tile span")].filter((s) => s.scrollWidth > s.clientWidth + 1).map((s) => s.textContent);
    return { wide: r.scrollWidth > r.clientWidth + 1, clipped };
  });
  assert.deepEqual(overflow, { wide: false, clipped: [] });

  // Single toggle on a switch and on a light.
  await press(tile("switch.interior_lights"));
  await waitState("switch.interior_lights", "on");
  await press(tile("light.awning_lights"));
  await waitState("light.awning_lights", "on");
  await waitStatus("2 of 12 on");
  assert.equal(await tile("light.awning_lights").getAttribute("aria-pressed"), "true");
  await press(tile("light.awning_lights"));
  await waitState("light.awning_lights", "off");

  // Changes made elsewhere show up.
  await call("light", "turn_on", { entity_id: "light.garage_light" });
  await waitStatus("2 of 12 on");

  // Zone toggle: off when any are on, on when none are.
  const garage = card.locator('.ztoggle[data-zone="1"]');
  await press(garage);
  await waitState("light.garage_light", "off");
  await press(garage);
  for (const id of zones[1][1]) await waitState(id, "on");
  await waitStatus("4 of 12 on");

  // All off.
  await press(card.locator("#alloff"));
  for (const id of ids) await waitState(id, "off");
  await waitStatus("0 of 12 on");

  // Unavailable light is marked and skipped by the zone toggle.
  await call("rv_lights_sim", "set_offline", { entity_id: ["light.garage_light"] });
  await card.locator('.tile.na[data-entity="light.garage_light"]').waitFor();
  await press(garage);
  await waitState("switch.garage_interior_light_1", "on");
  await waitState("switch.garage_interior_light_2", "on");
  await waitState("light.garage_light", "unavailable");
  await call("rv_lights_sim", "set_offline", { entity_id: [] });
  await card.locator('.tile.na').waitFor({ state: "detached" });
  await press(card.locator("#alloff"));
  await waitStatus("0 of 12 on");

  // Holding a tile opens its details and leaves it off.
  const box = await tile("switch.living_room_light").boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(800);
  await page.mouse.up();
  await page.locator("ha-more-info-dialog").waitFor({ state: "attached", timeout: 5000 });
  await waitState("switch.living_room_light", "off");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(500);

  // Keyboard toggle.
  await tile("switch.living_room_light").focus();
  await page.keyboard.press("Enter");
  await waitState("switch.living_room_light", "on");
  await page.keyboard.press("Enter");
  await waitState("switch.living_room_light", "off");

  // Utilities: found automatically and kept apart from the lights.
  const util = (k) => card.locator(`.utile[data-util="${k}"]`);
  assert.deepEqual(await card.evaluate((c) => c._utils.map((u) => u.entity)),
    ["switch.water_pump", "switch.camera_system", "sensor.refrigerator", "sensor.freezer"]);
  await call("rv_lights_sim", "set_temp", { refrigerator: 37, freezer: 0 });
  await press(util("water_pump"));
  await waitState("switch.water_pump", "on");
  await press(util("camera"));
  await waitState("switch.camera_system", "on");
  await waitStatus("0 of 12 on");
  await press(tile("light.awning_lights"));
  await waitState("light.awning_lights", "on");
  await press(card.locator("#alloff"));
  await waitState("light.awning_lights", "off");
  await waitState("switch.water_pump", "on");
  await waitState("switch.camera_system", "on");
  await press(util("water_pump"));
  await press(util("camera"));
  await waitState("switch.water_pump", "off");
  await waitState("switch.camera_system", "off");

  await util("refrigerator").locator("b", { hasText: "37.0 °F" }).waitFor();
  await util("freezer").locator("b", { hasText: "0.0 °F" }).waitFor();
  await call("rv_lights_sim", "set_temp", { freezer: 20 });
  await card.locator('.utile.warm[data-util="freezer"]').waitFor();
  await call("rv_lights_sim", "set_offline", { entity_id: ["sensor.freezer"] });
  await card.locator('.utile.na[data-util="freezer"]').waitFor();
  await call("rv_lights_sim", "set_offline", { entity_id: [] });
  await call("rv_lights_sim", "set_temp", { freezer: 0 });
  await card.locator('.utile.na, .utile.warm').waitFor({ state: "detached" });
  const uclipped = await card.evaluate((c) => [...c.shadowRoot.querySelectorAll(".utext small, .utext b")].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent));
  assert.deepEqual(uclipped, []);
  await press(util("refrigerator"));
  await page.locator("ha-more-info-dialog").waitFor({ state: "attached", timeout: 5000 });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(500);

  // Non-light relays were never touched.
  for (const id of ["switch.water_pump", "switch.heat", "switch.cool", "switch.front_awning_out", "switch.camera_system", "switch.garage_ac"]) await waitState(id, "off");

  // Hand-configured zones, including a missing entity.
  await page.goto(`${BASE}/rv-lights/custom`);
  await card.locator(".tile").first().waitFor({ timeout: 30000 });
  assert.deepEqual(await layout(), [
    ["Inside", ["switch.interior_lights", "light.master_bedroom_light"]],
    ["Outside", ["light.awning_lights", "light.missing_light"]],
  ]);
  assert.equal(await tile("light.master_bedroom_light").textContent(), "Master");
  assert.equal(await tile("light.missing_light").getAttribute("aria-disabled"), "true");
  await press(card.locator('.ztoggle[data-zone="1"]'));
  await waitState("light.awning_lights", "on");
  await press(card.locator("#alloff"));
  await waitState("light.awning_lights", "off");

  assert.deepEqual(await card.evaluate((c) => c._utils.map((u) => u.label)), ["Water pump", "Fridge", "Ice"]);
  await call("rv_lights_sim", "set_temp", { freezer: 20 });
  await util("freezer").locator("b", { hasText: "20.0 °F" }).waitFor();
  assert.equal(await card.locator(".utile.warm").count(), 0);
  await call("rv_lights_sim", "set_temp", { freezer: 0 });

  // Discovery options and validation.
  const result = await card.evaluate((c) => {
    const el = document.createElement("rv-lights-card");
    el.setConfig({ exclude: ["light.awning_lights"], include: ["switch.camera_system"], overrides: { "switch.interior_lights": { name: "Cabin", zone: "garage" } } });
    el.hass = c._hass;
    const all = el._all();
    let invalid = false;
    try { el.setConfig({ zones: [{ name: "x", entities: ["sensor.foo"] }] }); } catch { invalid = true; }
    const empty = document.createElement("rv-lights-card");
    empty.setConfig({ zones: [] });
    empty.hass = c._hass;
    const bare = document.createElement("rv-lights-card");
    bare.setConfig({ utilities: false });
    bare.hass = c._hass;
    let badUtil = false;
    try { bare.setConfig({ utilities: { freezer: "switch.water_pump" } }); } catch { badUtil = true; }
    return {
      bare: bare._utils.length,
      badUtil,
      ids: all.map((l) => l.entity),
      cabin: all.find((l) => l.entity === "switch.interior_lights"),
      invalid,
      empty: empty.shadowRoot.getElementById("status").textContent,
    };
  });
  assert.ok(!result.ids.some((i) => i.endsWith(".awning_lights")));
  assert.ok(result.ids.includes("switch.camera_system"));
  assert.equal(result.cabin.label, "Cabin");
  assert.equal(result.cabin.zone, "garage");
  assert.ok(result.invalid);
  assert.equal(result.bare, 0);
  assert.ok(result.badUtil);
  assert.equal(result.empty, "No lights");
  assert.equal(await status(), "0 of 4 on");

  assert.deepEqual(errors, []);
  console.log(`${mobile ? "mobile" : "desktop"}: ok`);
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });

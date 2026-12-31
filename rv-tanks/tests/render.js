// Render the tank card in headless Chrome and check the uncalibrated state.
// Usage: NODE_PATH=/tmp/rv-tank-tools/node_modules node tests/render.js
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const assert = require("node:assert/strict");
const puppeteer = require("puppeteer-core");

const root = path.join(__dirname, "..");
const chrome = process.env.CHROME || "/usr/local/bin/google-chrome";
const outDir = process.env.OUT_DIR || "/tmp/rv-tank-card";

function callsHaveSwitch(result) {
  return [...result.calls, ...result.callsAfterOff, ...result.nearManualCalls, ...result.callsAfterUnknown, result.homeSave]
    .some((c) => c && c.domain === "switch");
}

function serve() {
  const types = { ".html": "text/html", ".js": "text/javascript" };
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const url = req.url === "/" ? "/demo/index.html" : req.url.split("?")[0];
      const file = path.join(root, decodeURIComponent(url));
      if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(404);
        res.end("missing");
        return;
      }
      res.writeHead(200, { "content-type": types[path.extname(file)] || "text/plain" });
      res.end(fs.readFileSync(file));
    });
    server.listen(0, "127.0.0.1", () => resolve(server));
  });
}

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const server = await serve();
  const { port } = server.address();
  const browser = await puppeteer.launch({
    executablePath: chrome,
    headless: "new",
    args: ["--no-sandbox", "--disable-gpu"],
  });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 520, height: 1100, deviceScaleFactor: 2 });
    const errors = [];
    page.on("pageerror", (err) => errors.push(String(err)));
    await page.goto(`http://127.0.0.1:${port}/demo/index.html`, { waitUntil: "networkidle0" });
    await page.waitForFunction(() => {
      const card = document.querySelector("rv-tank-card");
      return card?.shadowRoot?.querySelectorAll(".gauge").length === 6;
    });

    const shot = path.join(outDir, "uncalibrated.png");
    await (await page.$("rv-tank-card")).screenshot({ path: shot });

    const result = await page.evaluate(async () => {
      const card = document.querySelector("rv-tank-card");
      const root = card.shadowRoot;
      const calls = [];
      const hass = card._hass;
      hass.callService = async (domain, service, data) => { calls.push({ domain, service, data }); };
      const snapshot = {
        title: root.querySelector(".title").textContent,
        when: root.getElementById("when").textContent,
        status: root.getElementById("status").textContent,
        names: [...root.querySelectorAll(".name")].map((n) => n.textContent),
        metas: [...root.querySelectorAll(".meta")].map((n) => n.textContent),
        centers: [...root.querySelectorAll(".pct")].map((n) => n.childNodes[0].textContent.trim()),
        subs: [...root.querySelectorAll(".sub")].map((n) => n.textContent),
        fuelPlaceholder: root.querySelector('[data-placeholder="fuel"]')?.textContent.replace(/\s+/g, " ").trim(),
        calLabels: [...root.querySelectorAll(".cal-row label")].map((n) => n.textContent),
        note: root.getElementById("note").textContent,
        place: root.getElementById("place").textContent,
        homeAddress: root.getElementById("home-address").value,
        homeLat: root.getElementById("home-lat").value,
        homeLon: root.getElementById("home-lon").value,
        homeRadius: root.getElementById("home-radius").value,
        homeTracker: root.getElementById("home-tracker").value,
        text: root.textContent,
      };
      root.getElementById("read").click();
      await Promise.resolve();
      snapshot.calls = calls.slice();
      hass.states["input_boolean.tank_reading_enabled"] = { ...hass.states["input_boolean.tank_reading_enabled"], state: "off" };
      card.hass = hass;
      snapshot.offStatus = card.shadowRoot.getElementById("status").textContent;
      snapshot.readDisabled = card.shadowRoot.getElementById("read").disabled;
      card.shadowRoot.getElementById("read").click();
      await Promise.resolve();
      snapshot.callsAfterOff = calls.slice();

      hass.states["device_tracker.rv"] = { ...hass.states["device_tracker.rv"], attributes: { latitude: 42.9697075, longitude: -76.577349 } };
      hass.states["input_boolean.tank_reading_enabled"] = { ...hass.states["input_boolean.tank_reading_enabled"], state: "off" };
      card.hass = hass;
      snapshot.nearPlace = card.shadowRoot.getElementById("place").textContent;
      snapshot.nearNote = card.shadowRoot.getElementById("note").textContent;
      snapshot.nearPowerDisabled = card.shadowRoot.getElementById("power").disabled;
      snapshot.nearReadDisabled = card.shadowRoot.getElementById("read").disabled;
      hass.states["input_boolean.tank_reading_enabled"] = { ...hass.states["input_boolean.tank_reading_enabled"], state: "on" };
      card.hass = hass;
      card.shadowRoot.getElementById("read").click();
      await Promise.resolve();
      snapshot.nearManualCalls = calls.slice();

      hass.states["device_tracker.rv"] = { ...hass.states["device_tracker.rv"], attributes: {} };
      card.hass = hass;
      snapshot.unknownStatus = card.shadowRoot.getElementById("status").textContent;
      snapshot.unknownPlace = card.shadowRoot.getElementById("place").textContent;
      snapshot.unknownNote = card.shadowRoot.getElementById("note").textContent;
      snapshot.unknownReadDisabled = card.shadowRoot.getElementById("read").disabled;
      card.shadowRoot.getElementById("read").click();
      await Promise.resolve();
      snapshot.callsAfterUnknown = calls.slice();

      hass.states["device_tracker.rv"] = { ...hass.states["device_tracker.rv"], attributes: { latitude: 43.2596, longitude: -76.577349 } };
      hass.states["input_number.tank_home_radius_miles"] = { ...hass.states["input_number.tank_home_radius_miles"], state: "25" };
      card.hass = hass;
      snapshot.wideRadiusPlace = card.shadowRoot.getElementById("place").textContent;

      card.shadowRoot.querySelector("details.home").open = true;
      card.shadowRoot.getElementById("home-radius").value = "8";
      card.shadowRoot.getElementById("home-save").click();
      await Promise.resolve();
      snapshot.homeSave = calls[calls.length - 1];
      return snapshot;
    });

    assert.equal(errors.length, 0, errors.join("\n"));
    assert.equal(result.title, "Tanks");
    assert.equal(result.when, "Last reading: none yet");
    assert.equal(result.status, "Waiting for calibration");
    assert.deepEqual(result.names, ["Fresh", "Black 1", "Black 2", "Grey 1", "Grey 2", "Fuel"]);
    assert.deepEqual(result.metas, [...Array(5).fill("No driven reading"), "Not a live level"]);
    assert.deepEqual(result.centers, Array(6).fill("—"));
    assert.deepEqual(result.subs, [...Array(5).fill("Uncalibrated"), "Placeholder"]);
    assert.match(result.fuelPlaceholder, /Fuel/);
    assert.match(result.fuelPlaceholder, /Placeholder/);
    assert.match(result.fuelPlaceholder, /Not a live level/);
    assert.equal(/\d/.test(result.fuelPlaceholder), false);
    assert.deepEqual(result.calLabels, ["Fresh", "Black 1", "Black 2", "Grey 1", "Grey 2"]);
    assert.match(result.note, /3\.14 V and 4\.97 V/);
    assert.match(result.note, /Fuel is a placeholder/);
    assert.match(result.place, /mi from home/);
    assert.equal(result.homeAddress, "1 Butler Dr, Auburn, NY 13021");
    assert.equal(result.homeLat, "42.9697075");
    assert.equal(result.homeLon, "-76.577349");
    assert.equal(result.homeRadius, "5");
    assert.equal(result.homeTracker, "device_tracker.rv");
    assert.equal(result.centers.every((c) => c === "—"), true);
    assert.equal(result.names.some((n, i) => result.metas[i].includes("%")), false);
    assert.equal(result.text.includes("62"), false);
    assert.equal(result.calls.length, 1);
    assert.deepEqual(result.calls[0], { domain: "script", service: "turn_on", data: { entity_id: "script.rv_tank_read_all" } });
    assert.equal(result.offStatus, "Reading off");
    assert.equal(result.readDisabled, true);
    assert.equal(result.callsAfterOff.length, 1);
    assert.ok(!result.callsAfterOff.some((c) => c.domain === "switch"));
    assert.match(result.nearPlace, /Near home/);
    assert.match(result.nearNote, /defaults to off/);
    assert.equal(result.nearPowerDisabled, false);
    assert.equal(result.nearReadDisabled, true);
    assert.equal(result.nearManualCalls.length, 2);
    assert.deepEqual(result.nearManualCalls[1], { domain: "script", service: "turn_on", data: { entity_id: "script.rv_tank_read_all" } });
    assert.equal(result.unknownStatus, "Location unknown");
    assert.equal(result.unknownPlace, "Location unknown");
    assert.match(result.unknownNote, /will not pulse/);
    assert.equal(result.unknownReadDisabled, true);
    assert.equal(result.callsAfterUnknown.length, 2);
    assert.match(result.wideRadiusPlace, /Near home/);
    assert.equal(result.homeSave.domain, "script");
    assert.equal(result.homeSave.service, "turn_on");
    assert.equal(result.homeSave.data.entity_id, "script.rv_tank_apply_home");
    assert.equal(result.homeSave.data.radius, 8);
    assert.equal(result.homeSave.data.location_entity, "device_tracker.rv");
    assert.equal(result.homeSave.data.address, "1 Butler Dr, Auburn, NY 13021");
    assert.ok(!callsHaveSwitch(result));

    const mobile = await browser.newPage();
    await mobile.setViewport({ width: 390, height: 980, deviceScaleFactor: 2, isMobile: true });
    await mobile.goto(`http://127.0.0.1:${port}/demo/index.html`, { waitUntil: "networkidle0" });
    await mobile.waitForFunction(() => document.querySelector("rv-tank-card")?.shadowRoot?.querySelectorAll(".gauge").length === 6);
    await (await mobile.$("rv-tank-card")).screenshot({ path: path.join(outDir, "uncalibrated-mobile.png") });

    const near = await browser.newPage();
    await near.setViewport({ width: 520, height: 1200, deviceScaleFactor: 2 });
    await near.goto(`http://127.0.0.1:${port}/demo/index.html`, { waitUntil: "networkidle0" });
    await near.waitForFunction(() => document.querySelector("rv-tank-card")?.shadowRoot?.querySelectorAll(".gauge").length === 6);
    await near.evaluate(() => {
      const card = document.querySelector("rv-tank-card");
      const hass = card._hass;
      hass.states["device_tracker.rv"] = { ...hass.states["device_tracker.rv"], attributes: { latitude: 42.9697075, longitude: -76.577349 } };
      hass.states["input_boolean.tank_reading_enabled"] = { ...hass.states["input_boolean.tank_reading_enabled"], state: "off" };
      card.hass = hass;
      card.shadowRoot.querySelector("details.home").open = true;
      card._homeOpen = true;
    });
    await (await near.$("rv-tank-card")).screenshot({ path: path.join(outDir, "near-home.png") });

    console.log(JSON.stringify({ ok: true, shot, mobile: path.join(outDir, "uncalibrated-mobile.png"), near: path.join(outDir, "near-home.png") }));
  } finally {
    await browser.close();
    server.close();
  }
})().catch((err) => {
  console.error(err);
  process.exit(1);
});

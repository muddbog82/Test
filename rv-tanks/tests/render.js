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
    assert.equal(result.centers.every((c) => c === "—"), true);
    assert.equal(result.names.some((n, i) => result.metas[i].includes("%")), false);
    assert.equal(result.text.includes("62"), false);
    assert.equal(result.calls.length, 1);
    assert.deepEqual(result.calls[0], { domain: "script", service: "turn_on", data: { entity_id: "script.rv_tank_read_all" } });
    assert.equal(result.offStatus, "Reading off");
    assert.equal(result.readDisabled, true);
    assert.equal(result.callsAfterOff.length, 1);
    assert.ok(!result.callsAfterOff.some((c) => c.domain === "switch"));

    const mobile = await browser.newPage();
    await mobile.setViewport({ width: 390, height: 980, deviceScaleFactor: 2, isMobile: true });
    await mobile.goto(`http://127.0.0.1:${port}/demo/index.html`, { waitUntil: "networkidle0" });
    await mobile.waitForFunction(() => document.querySelector("rv-tank-card")?.shadowRoot?.querySelectorAll(".gauge").length === 6);
    await (await mobile.$("rv-tank-card")).screenshot({ path: path.join(outDir, "uncalibrated-mobile.png") });

    console.log(JSON.stringify({ ok: true, shot, mobile: path.join(outDir, "uncalibrated-mobile.png") }));
  } finally {
    await browser.close();
    server.close();
  }
})().catch((err) => {
  console.error(err);
  process.exit(1);
});

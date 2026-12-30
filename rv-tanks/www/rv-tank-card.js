/*
 * RV Tanks Card for Home Assistant.
 * type: custom:rv-tank-card
 *
 * Home Assistant owns tank drive pulses. This card never turns a drive switch on.
 */
(() => {
  const CARD = "rv-tank-card";

  const DEFAULTS = {
    title: "Tanks",
    enabled: "input_boolean.tank_reading_enabled",
    last_reading: "input_datetime.tank_last_reading",
    read_script: "script.rv_tank_read_all",
    tanks: [
      { name: "Fresh", sensor: "sensor.fresh_water_tank", sample: "input_text.tank_sample_fresh", empty: "input_text.tank_cal_fresh_empty", full: "input_text.tank_cal_fresh_full", kind: "fresh" },
      { name: "Black 1", sensor: "sensor.black_tank_1", sample: "input_text.tank_sample_black_1", empty: "input_text.tank_cal_black_1_empty", full: "input_text.tank_cal_black_1_full", kind: "waste" },
      { name: "Black 2", sensor: "sensor.black_tank_2", sample: "input_text.tank_sample_black_2", empty: "input_text.tank_cal_black_2_empty", full: "input_text.tank_cal_black_2_full", kind: "waste" },
      { name: "Grey 1", sensor: "sensor.grey_tank_1", sample: "input_text.tank_sample_grey_1", empty: "input_text.tank_cal_grey_1_empty", full: "input_text.tank_cal_grey_1_full", kind: "waste" },
      { name: "Grey 2", sensor: "sensor.grey_tank_2", sample: "input_text.tank_sample_grey_2", empty: "input_text.tank_cal_grey_2_empty", full: "input_text.tank_cal_grey_2_full", kind: "waste" },
    ],
    fuel: { name: "Fuel" },
  };

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = (v) => {
    if (v === undefined || v === null) return null;
    const s = String(v).trim();
    if (!s || s === "unknown" || s === "unavailable" || s === "none") return null;
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  };

  const STYLE = `
:host { display:block; container-type:inline-size; }
* { box-sizing:border-box; }
[hidden] { display:none !important; }
.root {
  --card: var(--ha-card-background, var(--card-background-color, #1c1c1c));
  --text: #ffffff;
  --muted: var(--secondary-text-color, #9b9b9b);
  --line: rgba(255,255,255,.08);
  --tile: #242424;
  --accent: var(--primary-color, #2196f3);
  --track: #333333;
  --warn: #f0b429;
  background: var(--card);
  color: var(--text);
  border-radius: var(--ha-card-border-radius, 16px);
  padding: 14px 14px 12px;
  font-family: var(--ha-font-family-body, Roboto), system-ui, -apple-system, sans-serif;
  font-variant-numeric: tabular-nums;
  box-shadow: var(--ha-card-box-shadow, none);
  border: 1px solid var(--line);
}
button { font:inherit; color:inherit; cursor:pointer; border:0; background:none; padding:0; -webkit-tap-highlight-color:transparent; }
button:focus-visible { outline:2px solid var(--accent); outline-offset:2px; }
button:disabled { cursor:default; opacity:.45; }
.head { display:flex; align-items:flex-start; justify-content:space-between; gap:12px; margin-bottom:12px; }
.title { margin:0; font-size:20px; font-weight:500; letter-spacing:.01em; color:var(--text); }
.when { margin:3px 0 0; font-size:11px; color:var(--muted); }
.status { font-size:12px; color:var(--muted); text-align:right; max-width:46%; }
.status.busy { color:var(--accent); }
.status.off { color:var(--muted); }
.gauges { display:grid; grid-template-columns:repeat(3, minmax(0,1fr)); gap:10px 8px; }
@container (max-width: 420px) { .gauges { grid-template-columns:repeat(2, minmax(0,1fr)); } }
.gauge { background:var(--tile); border-radius:14px; padding:10px 8px 9px; text-align:center; min-width:0; }
.gauge.placeholder .track { stroke-dasharray:4 5; }
.gauge svg { width:84px; height:84px; display:block; margin:0 auto 6px; }
.track { fill:none; stroke:var(--track); stroke-width:8; }
.arc { fill:none; stroke:var(--accent); stroke-width:8; stroke-linecap:round; transform:rotate(-90deg); transform-origin:50% 50%; transition:stroke-dashoffset .35s ease; }
.arc.empty { stroke:transparent; }
.pct { font-size:18px; font-weight:600; fill:var(--text); }
.sub { font-size:9px; fill:var(--muted); }
.name { display:block; font-size:13px; font-weight:500; color:var(--text); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.meta { display:block; margin-top:2px; font-size:11px; color:var(--muted); min-height:14px; }
.note { margin:10px 0 0; font-size:12px; line-height:1.4; color:var(--muted); }
.controls { display:flex; gap:8px; margin-top:12px; }
.btn { flex:1; min-height:40px; border-radius:12px; background:#2a2a2a; color:var(--text); font-size:14px; font-weight:500; }
.btn.primary { background:var(--accent); color:#fff; }
.btn.on { box-shadow:inset 0 0 0 1px var(--accent); color:var(--accent); background:color-mix(in srgb, var(--accent) 16%, #2a2a2a); }
.cal { margin-top:10px; }
.cal summary { cursor:pointer; color:var(--muted); font-size:12px; }
.cal-grid { display:grid; gap:8px; margin-top:8px; }
.cal-row { display:grid; grid-template-columns:72px 1fr 1fr auto; gap:6px; align-items:center; }
.cal-row label { font-size:12px; color:var(--text); }
.cal-row input { width:100%; background:#111; color:#fff; border:1px solid var(--line); border-radius:8px; padding:6px 7px; font:inherit; font-size:12px; }
.cal-row .save { font-size:12px; color:var(--accent); padding:6px; }
.hint { margin:6px 0 0; font-size:11px; color:var(--muted); }
`;

  const polar = (pct) => {
    const r = 34;
    const c = 2 * Math.PI * r;
    const clamped = Math.max(0, Math.min(100, pct));
    return { c, offset: c * (1 - clamped / 100) };
  };

  class RvTankCard extends HTMLElement {
    constructor() {
      super();
      this._config = null;
      this._hass = null;
      this._calOpen = false;
      this.attachShadow({ mode: "open" });
    }

    setConfig(config) {
      if (!config) throw new Error("Invalid configuration");
      const tanks = Array.isArray(config.tanks) && config.tanks.length ? config.tanks : DEFAULTS.tanks;
      this._config = {
        title: config.title || DEFAULTS.title,
        enabled: config.enabled || DEFAULTS.enabled,
        last_reading: config.last_reading || DEFAULTS.last_reading,
        read_script: config.read_script || DEFAULTS.read_script,
        tanks: tanks.map((t, i) => ({ ...DEFAULTS.tanks[i], ...t })),
        fuel: { ...DEFAULTS.fuel, ...(config.fuel && typeof config.fuel === "object" ? config.fuel : {}) },
      };
      this._render();
    }

    set hass(hass) {
      this._hass = hass;
      const active = this.shadowRoot.activeElement;
      if (active && active.matches("input")) return;
      this._render();
    }

    getCardSize() {
      return 7;
    }

    static getStubConfig() {
      return { type: `custom:${CARD}`, title: "Tanks" };
    }

    _state(id) {
      return this._hass?.states?.[id];
    }

    _val(id) {
      return this._state(id)?.state;
    }

    _enabled() {
      const s = this._val(this._config.enabled);
      if (s === undefined) return true;
      return s === "on";
    }

    _busy() {
      return this._val(this._config.read_script) === "on";
    }

    _packageReady() {
      return Boolean(this._state(this._config.enabled) && this._state(this._config.read_script));
    }

    _when() {
      const raw = this._val(this._config.last_reading);
      if (!raw || raw === "unknown" || raw === "unavailable") return "Last reading: none yet";
      const d = new Date(raw.includes("T") ? raw : raw.replace(" ", "T"));
      if (Number.isNaN(d.getTime())) return `Last reading: ${raw}`;
      return `Last reading: ${d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}`;
    }

    _tank(t) {
      const sample = num(this._val(t.sample));
      const empty = num(this._val(t.empty));
      const full = num(this._val(t.full));
      const sensor = this._state(t.sensor);
      const unavailable = !sensor || sensor.state === "unavailable";
      const calibrated = empty !== null && full !== null && empty !== full;
      let pct = null;
      if (calibrated && sample !== null) {
        pct = Math.max(0, Math.min(100, Math.round(((sample - empty) / (full - empty)) * 100)));
      }
      let status = "Uncalibrated";
      if (unavailable) status = "Unavailable";
      else if (!calibrated && sample === null) status = "Uncalibrated";
      else if (!calibrated) status = "Uncalibrated";
      else if (sample === null) status = "Waiting";
      else status = `${pct}%`;
      return { sample, empty, full, calibrated, pct, status, unavailable };
    }

    _fuelGauge() {
      const name = this._config.fuel?.name || "Fuel";
      const { c } = polar(0);
      return `
        <div class="gauge placeholder" data-tank="${esc(name)}" data-placeholder="fuel">
          <svg viewBox="0 0 84 84" aria-hidden="true">
            <circle class="track" cx="42" cy="42" r="34"></circle>
            <circle class="arc empty" cx="42" cy="42" r="34"
              stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${c.toFixed(2)}"></circle>
            <text class="pct" x="42" y="40" text-anchor="middle">—</text>
            <text class="sub" x="42" y="54" text-anchor="middle">Placeholder</text>
          </svg>
          <span class="name">${esc(name)}</span>
          <span class="meta">Not a live level</span>
        </div>`;
    }

    _gauge(t) {
      const info = this._tank(t);
      const show = info.pct !== null;
      const { c, offset } = polar(show ? info.pct : 0);
      const center = show ? `${info.pct}` : "—";
      const unit = show ? "%" : "";
      const meta = info.unavailable
        ? "Sensor missing"
        : info.sample !== null
          ? `Driven ${info.sample.toFixed(2)} V`
          : "No driven reading";
      return `
        <div class="gauge" data-tank="${esc(t.name)}">
          <svg viewBox="0 0 84 84" aria-hidden="true">
            <circle class="track" cx="42" cy="42" r="34"></circle>
            <circle class="arc ${show ? "" : "empty"}" cx="42" cy="42" r="34"
              stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${(show ? offset : c).toFixed(2)}"></circle>
            <text class="pct" x="42" y="40" text-anchor="middle">${esc(center)}<tspan font-size="10">${unit}</tspan></text>
            <text class="sub" x="42" y="54" text-anchor="middle">${esc(info.status === `${info.pct}%` ? "level" : info.status)}</text>
          </svg>
          <span class="name">${esc(t.name)}</span>
          <span class="meta">${esc(meta)}</span>
        </div>`;
    }

    _calRows() {
      return this._config.tanks.map((t) => {
        const info = this._tank(t);
        return `
          <div class="cal-row" data-cal="${esc(t.name)}">
            <label>${esc(t.name)}</label>
            <input data-empty="${esc(t.empty)}" inputmode="decimal" placeholder="Empty V" value="${info.empty ?? ""}">
            <input data-full="${esc(t.full)}" inputmode="decimal" placeholder="Full V" value="${info.full ?? ""}">
            <button class="save" data-save="${esc(t.name)}">Save</button>
          </div>`;
      }).join("");
    }

    _render() {
      if (!this._config) return;
      const enabled = this._enabled();
      const busy = this._busy();
      const ready = this._packageReady();
      const tanks = this._config.tanks.map((t) => this._tank(t));
      const anyCal = tanks.some((t) => t.calibrated);
      const status = !enabled ? "Reading off" : busy ? "Reading tanks…" : !ready ? "Package not loaded" : anyCal ? "Reading on" : "Waiting for calibration";
      const note = !enabled
        ? "Tank reading is off. Automatic and manual pulses stay off until you turn reading back on."
        : !anyCal
          ? "Tank gauges stay uncalibrated until each tank has a driven empty voltage and a driven full voltage. Idle readings around 3.14 V and 4.97 V are not levels. Fuel is a placeholder, not a live level."
          : "Each tank gauge is 0% empty to 100% full from the last driven sample.";

      this.shadowRoot.innerHTML = `
        <style>${STYLE}</style>
        <div class="root">
          <div class="head">
            <div>
              <h2 class="title">${esc(this._config.title)}</h2>
              <p class="when" id="when">${esc(this._when())}</p>
            </div>
            <div class="status ${busy ? "busy" : ""} ${enabled ? "" : "off"}" id="status">${esc(status)}</div>
          </div>
          <div class="gauges">${this._config.tanks.map((t) => this._gauge(t)).join("")}${this._fuelGauge()}</div>
          <p class="note" id="note">${esc(note)}</p>
          <div class="controls">
            <button class="btn primary" id="read" ${!enabled || busy || !ready ? "disabled" : ""}>Read now</button>
            <button class="btn ${enabled ? "on" : ""}" id="power" ${!ready ? "disabled" : ""}>${enabled ? "Reading on" : "Reading off"}</button>
          </div>
          <details class="cal" ${this._calOpen ? "open" : ""}>
            <summary>Calibration</summary>
            <div class="cal-grid">${this._calRows()}</div>
            <p class="hint">Enter the driven empty and full voltages for each tank. Leave them blank until those readings exist. Direction can rise or fall; the card maps whatever you save. Fuel is a placeholder and is not calibrated here.</p>
          </details>
        </div>`;

      const details = this.shadowRoot.querySelector("details.cal");
      details?.addEventListener("toggle", () => { this._calOpen = details.open; });
      this.shadowRoot.getElementById("read")?.addEventListener("click", () => this._read());
      this.shadowRoot.getElementById("power")?.addEventListener("click", () => this._toggle());
      this.shadowRoot.querySelectorAll("[data-save]").forEach((btn) => {
        btn.addEventListener("click", () => this._save(btn.closest(".cal-row")));
      });
      this.shadowRoot.querySelectorAll(".cal-row input").forEach((input) => {
        input.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter") this._save(input.closest(".cal-row"));
        });
        input.addEventListener("blur", () => this._render());
      });
    }

    async _read() {
      if (!this._hass || !this._enabled() || this._busy() || !this._packageReady()) return;
      await this._hass.callService("script", "turn_on", { entity_id: this._config.read_script });
    }

    async _toggle() {
      if (!this._hass || !this._packageReady()) return;
      const on = this._enabled();
      await this._hass.callService("input_boolean", on ? "turn_off" : "turn_on", { entity_id: this._config.enabled });
    }

    async _save(row) {
      if (!this._hass || !row) return;
      const emptyId = row.querySelector("[data-empty]")?.dataset.empty;
      const fullId = row.querySelector("[data-full]")?.dataset.full;
      const empty = row.querySelector("[data-empty]")?.value.trim() ?? "";
      const full = row.querySelector("[data-full]")?.value.trim() ?? "";
      if (emptyId) await this._hass.callService("input_text", "set_value", { entity_id: emptyId, value: empty });
      if (fullId) await this._hass.callService("input_text", "set_value", { entity_id: fullId, value: full });
    }
  }

  if (!customElements.get(CARD)) {
    customElements.define(CARD, RvTankCard);
    window.customCards = window.customCards || [];
    window.customCards.push({
      type: CARD,
      name: "RV Tanks",
      description: "Fresh, black, grey, and fuel gauges for the RV Dashboard.",
      preview: true,
    });
  }
})();

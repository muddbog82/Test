/*
 * Generator Control Card for Home Assistant.
 * type: custom:generator-control-card
 */

const CARD = "generator-control-card";

const SENSORS = {
  gl1: "sensor.generator_l1_voltage",
  gl2: "sensor.generator_l2_voltage",
  sl1: "sensor.shore_l1_voltage",
  sl2: "sensor.shore_l2_voltage",
  bat: "sensor.main_board_battery_voltage",
};

const num = (k) => `input_number.generator_${k}`;
const bool = (k) => `input_boolean.generator_${k}`;

const SETTINGS = [
  ["Shore power", [
    ["shore_low", "Unsafe below"],
    ["shore_high", "Unsafe above"],
    ["shore_restore_low", "Restored from"],
    ["shore_restore_high", "Restored up to"],
  ]],
  ["Generator and battery", [
    ["battery_low", "Start below battery"],
    ["charge_minutes", "Charge time"],
    ["max_runtime_hours", "Maximum runtime"],
    ["running_voltage", "Running voltage"],
  ]],
  ["Hot weather boondocking", [
    ["hot_temperature", "Hot at or above"],
    ["hot_lead_minutes", "Start before overnight quiet"],
    ["hot_stop_minutes", "Stop before overnight quiet"],
  ]],
];

const WATCHED = [
  ...Object.values(SENSORS),
  "input_select.generator_mode", "input_select.generator_status", "input_select.generator_run_reason",
  num("attempt"), "input_text.generator_message", "input_text.generator_temperature_entity",
  "input_datetime.generator_started_at", "input_datetime.generator_quiet_start", "input_datetime.generator_quiet_end",
  bool("quiet_hours"), bool("afternoon_quiet_hours"), "input_datetime.generator_afternoon_quiet_start", "input_datetime.generator_afternoon_quiet_end", bool("quiet_override"), bool("finish_during_quiet"), bool("ready"),
  "binary_sensor.generator_sensors_ok", "binary_sensor.generator_shore_sensors_ok", "binary_sensor.generator_battery_ok",
  "binary_sensor.generator_running", "binary_sensor.generator_one_leg", "binary_sensor.generator_shore_unsafe",
  "binary_sensor.generator_shore_restored", "binary_sensor.generator_shore_absent", "binary_sensor.generator_battery_low",
  "binary_sensor.generator_quiet_now", "binary_sensor.generator_quiet_blocking", "binary_sensor.generator_hot_weather",
  "binary_sensor.generator_voltage_present", "sensor.generator_outside_temperature", "sensor.generator_hot_weather_phase",
  ...SETTINGS.flatMap(([, rows]) => rows.map(([k]) => num(k))),
];

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const polar = (cx, cy, r, deg) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
};
const arc = (cx, cy, r, a0, a1) => {
  const [x0, y0] = polar(cx, cy, r, a0);
  const [x1, y1] = polar(cx, cy, r, a1);
  return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
};

const SWEEP = 120;
const angleOf = (v, min, max) => {
  const f = Math.min(1, Math.max(0, ((v ?? min) - min) / (max - min)));
  return -SWEEP + f * SWEEP * 2;
};

function gaugeSvg(id, min, max, step, minor, fmt) {
  const cx = 110, cy = 110;
  let ticks = "";
  for (let v = min; v <= max + 1e-6; v += step / minor) {
    const major = Math.abs((v - min) / step - Math.round((v - min) / step)) < 1e-4;
    const a = angleOf(v, min, max);
    const [x0, y0] = polar(cx, cy, 84, a);
    const [x1, y1] = polar(cx, cy, major ? 73 : 79, a);
    ticks += `<line class="${major ? "tick major" : "tick"}" x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}"/>`;
    if (major) {
      const [tx, ty] = polar(cx, cy, 62, a);
      ticks += `<text class="tl" x="${tx}" y="${ty + 3.5}">${fmt(v)}</text>`;
    }
  }
  return `<svg class="gauge" viewBox="0 0 220 220" aria-hidden="true">
    <defs>
      <radialGradient id="${id}-face" cx="50%" cy="40%" r="65%">
        <stop offset="0" stop-color="#1d2433"/><stop offset="1" stop-color="#0c1018"/>
      </radialGradient>
      <linearGradient id="${id}-ring" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#3a455c"/><stop offset="1" stop-color="#121722"/>
      </linearGradient>
      <filter id="${id}-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.2"/></filter>
    </defs>
    <circle cx="${cx}" cy="${cy}" r="100" fill="url(#${id}-ring)"/>
    <circle cx="${cx}" cy="${cy}" r="96" fill="url(#${id}-face)"/>
    <path class="track" d="${arc(cx, cy, 89, -SWEEP, SWEEP)}"/>
    <g class="zones" id="${id}-zones"></g>
    <text class="tl unitlbl" x="110" y="160">${id === "b" ? "V DC" : "V AC"}</text>
    ${ticks}
    <g class="needle n2" id="${id}-n2" style="display:none"><path d="M107 124 L110 40 L113 124Z"/></g>
    <g class="needle n1" id="${id}-n1"><path class="glow" filter="url(#${id}-glow)" d="M108 124 L110 30 L112 124Z"/><path d="M108.4 124 L110 28 L111.6 124Z"/></g>
    <circle cx="${cx}" cy="${cy}" r="8" class="hub"/><circle cx="${cx}" cy="${cy}" r="3" class="hubdot"/>
  </svg>`;
}

const STYLE = `
:host { display:block; container-type:inline-size; }
* { box-sizing:border-box; }
[hidden] { display:none !important; }
.backdrop { background:#070a0f; padding:16px; min-height:calc(100dvh - var(--header-height, 56px)); }
.root {
  --bg:#0b0f16; --panel:#111723; --panel2:#161d2b; --line:#232c3f; --text:#e8edf6; --muted:#8a96ad;
  --amber:#ffb347; --amber2:#ff8a3d; --teal:#3fd5c8; --green:#7be07b; --red:#ff5f6d; --violet:#a493ff;
  background: radial-gradient(120% 80% at 0% 0%, #1a2234 0%, var(--bg) 55%);
  color:var(--text); border:1px solid var(--line); border-radius:22px; padding:18px; max-width:1120px; margin:0 auto;
  font-family: var(--ha-font-family-body, Roboto), system-ui, -apple-system, sans-serif;
  font-variant-numeric: tabular-nums; box-shadow: 0 18px 50px rgba(0,0,0,.45); overflow:hidden; position:relative;
}
.root::before { content:""; position:absolute; inset:0 0 auto 0; height:3px; background:linear-gradient(90deg,var(--state),transparent 80%); opacity:.9; }
.head { display:flex; align-items:center; gap:14px; }
.badge { width:46px; height:46px; border-radius:14px; display:grid; place-items:center; flex:none;
  background: color-mix(in srgb, var(--state) 16%, transparent); color:var(--state);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--state) 35%, transparent), 0 0 22px color-mix(in srgb, var(--state) 28%, transparent); }
.badge ha-icon { --mdc-icon-size:26px; }
.titles { flex:1; min-width:0; }
.eyebrow { font-size:11px; letter-spacing:.16em; text-transform:uppercase; color:var(--muted); font-weight:600; }
.status { font-size:22px; font-weight:700; margin-top:2px; display:flex; align-items:center; gap:8px; flex-wrap:wrap; }
.dot { width:9px; height:9px; border-radius:50%; background:var(--state); box-shadow:0 0 10px var(--state); }
.pulse .dot { animation:pulse 1.2s ease-in-out infinite; }
@keyframes pulse { 50% { opacity:.25; } }
.msg { color:var(--muted); font-size:13px; margin-top:3px; }
.runtime { text-align:right; flex:none; }
.runtime b { display:block; font-size:20px; font-weight:600; }
.grid { display:grid; grid-template-columns:1fr; gap:14px; margin-top:16px; }
.panel { background:linear-gradient(180deg,var(--panel2),var(--panel)); border:1px solid var(--line); border-radius:16px; padding:14px; min-width:0; }
.label { font-size:11px; letter-spacing:.14em; text-transform:uppercase; color:var(--muted); font-weight:600; display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:10px; }
.chip { letter-spacing:.02em; text-transform:none; font-size:11px; font-weight:600; padding:3px 9px; border-radius:99px;
  color:var(--c, var(--muted)); background:color-mix(in srgb, var(--c, var(--muted)) 14%, transparent); white-space:nowrap; }
.gauges { display:grid; grid-template-columns:1fr; gap:14px; }
.gcard { --acc:var(--amber); text-align:center; }
.gcard .label { text-align:left; }
.gauge { width:100%; max-width:210px; display:block; margin:0 auto; }
.track { fill:none; stroke:#232c3f; stroke-width:7; stroke-linecap:round; }
.zones path { fill:none; stroke-width:7; }
.tick { stroke:#4a566e; stroke-width:1; } .tick.major { stroke:#a8b3c9; stroke-width:1.8; }
.tl { fill:#7d89a1; font-size:10px; text-anchor:middle; font-weight:500; }
.needle { transform-origin:110px 110px; transform-box:view-box; transition:transform .7s cubic-bezier(.3,1.4,.5,1); fill:var(--acc); }
.needle.n2 { fill:#e8edf6; opacity:.8; }
.needle .glow { opacity:.8; }
.unitlbl { font-size:9px; letter-spacing:.12em; }
.hub { fill:#1f2737; stroke:#56627c; stroke-width:1.5; } .hubdot { fill:var(--acc); }
.reads { display:grid; grid-template-columns:repeat(auto-fit,minmax(90px,1fr)); gap:8px; margin-top:8px; }
.read { background:rgba(5,8,13,.55); border:1px solid var(--line); border-radius:11px; padding:7px 8px; cursor:pointer; }
.read span { display:flex; align-items:center; justify-content:center; gap:5px; font-size:11px; color:var(--muted); }
.read span i { width:10px; height:3px; border-radius:2px; background:var(--acc); }
.read.l2 span i { background:#c9d1e0; }
.read b { display:block; font-size:20px; font-weight:600; margin-top:1px; }
.read small { font-size:12px; color:var(--muted); font-weight:500; margin-left:2px; }
.read.bad b { color:var(--red); } .read.na b { color:var(--muted); font-size:15px; padding-top:4px; }
button { font:inherit; color:inherit; cursor:pointer; border:0; }
button:focus-visible, input:focus-visible { outline:2px solid var(--teal); outline-offset:2px; }
button:disabled { cursor:not-allowed; opacity:.4; }
.controls { display:grid; grid-template-columns:1fr 1fr; gap:10px; }
.big { display:flex; align-items:center; justify-content:center; gap:9px; min-height:54px; border-radius:14px; font-weight:700; font-size:15px; letter-spacing:.02em; transition:transform .1s, filter .15s; }
.big:not(:disabled):active { transform:scale(.98); }
.big ha-icon { --mdc-icon-size:22px; }
.start { background:linear-gradient(135deg,var(--amber),var(--amber2)); color:#1b1206; box-shadow:0 6px 20px rgba(255,138,61,.28); }
.start.confirm { background:linear-gradient(135deg,#ffe08a,var(--amber)); }
.stop { background:#1c2332; color:#ffb3b9; box-shadow:inset 0 0 0 1px rgba(255,95,109,.45); }
.seg { display:grid; grid-template-columns:repeat(3,1fr); gap:4px; background:rgba(5,8,13,.6); padding:4px; border-radius:13px; border:1px solid var(--line); margin-top:12px; }
.seg button { background:transparent; color:var(--muted); min-height:40px; border-radius:10px; font-size:13px; font-weight:600; display:flex; align-items:center; justify-content:center; gap:6px; padding:4px; }
.seg button ha-icon { --mdc-icon-size:17px; flex:none; }
.seg button[aria-pressed=true] { background:#24304a; color:var(--text); box-shadow:inset 0 0 0 1px #3a4a6d; }
.hint { font-size:12px; color:var(--muted); margin-top:8px; line-height:1.45; }
.warn { margin-top:12px; padding:10px 12px; border-radius:12px; font-size:13px; display:flex; gap:10px; align-items:center;
  background:color-mix(in srgb,var(--c,var(--red)) 12%,transparent); border:1px solid color-mix(in srgb,var(--c,var(--red)) 35%,transparent); }
.warn ha-icon { color:var(--c,var(--red)); --mdc-icon-size:20px; flex:none; }
.warn span { flex:1; }
.warn button { background:#2a3246; border-radius:9px; padding:8px 12px; font-weight:600; font-size:12px; }
.facts { display:grid; grid-template-columns:1fr 1fr; gap:8px; }
.fact { background:rgba(5,8,13,.5); border:1px solid var(--line); border-radius:12px; padding:10px; display:flex; gap:10px; align-items:center; min-width:0; }
.fact ha-icon { color:var(--c,var(--muted)); --mdc-icon-size:22px; flex:none; }
.fact small { color:var(--muted); font-size:11px; display:block; }
.fact b { font-size:14px; font-weight:600; display:block; overflow-wrap:anywhere; }
.fact > div { min-width:0; }
.row { display:flex; align-items:center; justify-content:space-between; gap:10px; padding:7px 0; font-size:13px; }
.row + .row { border-top:1px solid rgba(35,44,63,.7); }
.row label { color:#c4cde0; }
.toggle { width:44px; height:26px; border-radius:99px; background:#2a3347; position:relative; flex:none; transition:background .2s; }
.toggle::after { content:""; position:absolute; top:3px; left:3px; width:20px; height:20px; border-radius:50%; background:#8a96ad; transition:transform .2s, background .2s; }
.toggle[aria-checked=true] { background:var(--c,var(--teal)); }
.toggle[aria-checked=true]::after { transform:translateX(18px); background:#0b0f16; }
input { font:inherit; font-size:14px; color:var(--text); background:#0a0e15; border:1px solid #2c3750; border-radius:9px; padding:7px 8px; color-scheme:dark; min-width:0; }
input[type=time] { width:118px; }
input[type=number] { width:76px; text-align:right; }
input[type=text] { flex:1; width:100%; }
.unit { color:var(--muted); font-size:12px; width:30px; }
.field { display:flex; align-items:center; gap:6px; }
.times { display:grid; grid-template-columns:1fr 1fr; gap:8px; margin:6px 0 4px; }
.times label { font-size:11px; color:var(--muted); display:flex; flex-direction:column; gap:4px; }
.times input { width:100%; }
.session { border:1px solid var(--line); background:rgba(5,8,13,.35); border-radius:12px; padding:4px 10px 6px; margin-bottom:8px; }
.session .row label { display:flex; align-items:center; gap:8px; font-weight:600; color:var(--text); }
.session .row ha-icon { --mdc-icon-size:18px; color:var(--c); }
.sub { font-size:11px; color:var(--muted); margin:12px 0 2px; font-weight:600; letter-spacing:.08em; text-transform:uppercase; }
.hist svg { width:100%; height:150px; display:block; overflow:visible; }
.legend { display:flex; gap:12px; flex-wrap:wrap; font-size:11px; color:var(--muted); margin-top:6px; }
.legend i { display:inline-block; width:10px; height:3px; border-radius:2px; margin-right:5px; vertical-align:middle; }
.range { display:flex; gap:4px; }
.range button { background:transparent; color:var(--muted); font-size:11px; padding:4px 8px; border-radius:7px; letter-spacing:0; }
.range button[aria-pressed=true] { background:#24304a; color:var(--text); }
.empty { color:var(--muted); font-size:13px; text-align:center; padding:40px 0; }
.fold { width:100%; background:none; padding:0; margin:0; }
.fold ha-icon { --mdc-icon-size:20px; transition:transform .2s; }
.fold[aria-expanded=true] ha-icon { transform:rotate(180deg); }
.settings-body { display:none; margin-top:6px; }
.settings-body.open { display:grid; grid-template-columns:1fr; gap:4px 20px; }
.col { display:grid; gap:14px; align-content:start; min-width:0; }
.dark-off input { opacity:.45; }
@container (min-width:520px) {
  .gauges { grid-template-columns:repeat(2,1fr); }
  .gauges .gcard:last-child { grid-column:span 2; }
  .gauges .gcard:last-child .reads { max-width:260px; margin-left:auto; margin-right:auto; }
}
@container (min-width:760px) {
  .gauges { grid-template-columns:repeat(3,1fr); }
  .gauges .gcard:last-child { grid-column:auto; }
  .gauges .gcard:last-child .reads { max-width:none; }
  .grid { grid-template-columns:1fr 1fr; }
  .wide { grid-column:1 / -1; }
  .settings-body.open { grid-template-columns:repeat(2,1fr); }
}
@container (max-width:440px) {
  .backdrop { padding:8px; }
  .root { padding:14px; border-radius:18px; }
  .head { flex-wrap:wrap; }
  .runtime { text-align:left; width:100%; display:flex; align-items:baseline; gap:8px; }
  .runtime b { font-size:16px; }
  .seg button { flex-direction:column; gap:2px; font-size:12px; min-height:50px; }
  .facts { grid-template-columns:1fr; }
  .gauge { width:132px; flex:none; }
  .gcard { display:grid; grid-template-columns:132px 1fr; gap:4px 12px; align-items:center; }
  .gcard .label { grid-column:1 / -1; margin-bottom:4px; }
  .gcard .reads { grid-template-columns:1fr; margin:0; gap:6px; }
  .gcard .read b { font-size:17px; }
  .gcard .read span { justify-content:flex-start; }
  .gcard .read { text-align:left; padding:6px 10px; }
  .grid .gauges { order:1; gap:10px; }
  .grid .col { display:contents; }
  .grid .col .panel { order:0; }
  .grid .col .panel ~ .panel, .grid #quietpanel { order:2; }
  .grid .col + .col .panel { order:3; }
  .hist { order:4; }
  .hist + .panel { order:5; }
  input { font-size:16px; }
}
@media (prefers-reduced-motion:reduce) { * { transition:none !important; animation:none !important; } }
`;

class GeneratorControlCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._hours = 6;
    this._confirm = false;
  }

  static getStubConfig() { return {}; }

  setConfig(config) {
    this._config = config || {};
    this._build();
    this._seen = null;
    if (this._hass) this._update();
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._built) return;
    const changed = !this._seen || WATCHED.some((e, i) => this._seen[i] !== hass.states[e]);
    if (!changed) return;
    this._seen = WATCHED.map((e) => hass.states[e]);
    this._update();
    if (!this._histAt || Date.now() - this._histAt > 60000) this._loadHistory();
  }

  connectedCallback() {
    this._timer = setInterval(() => this._update(true), 1000);
    this._ro = new ResizeObserver(([e]) => {
      const w = Math.round(e.contentRect.width);
      if (Math.abs(w - (this._w || 0)) > 20) {
        this._w = w;
        if (this._histData) this._drawHistory(...this._histData);
      }
    });
    this._ro.observe(this);
  }

  disconnectedCallback() {
    clearInterval(this._timer);
    this._ro?.disconnect();
    clearTimeout(this._confirmT);
  }

  getCardSize() { return 16; }
  getGridOptions() { return { columns: "full", min_columns: 6 }; }

  $(id) { return this.shadowRoot.getElementById(id); }
  s(e) { return this._hass?.states[e]; }
  v(e) { return this.s(e)?.state; }
  on(e) { return this.v(e) === "on"; }
  n(e) {
    const st = this.v(e);
    if (st === undefined || st === "" || st === null) return null;
    const x = Number(st);
    return Number.isFinite(x) ? x : null;
  }
  set(k) { return this.n(num(k)); }

  call(domain, service, data) {
    return this._hass.callService(domain, service, data);
  }

  toggleHtml(k, label, color) {
    return `<div class="row"><label id="${k}-l">${label}</label>
      <button class="toggle" role="switch" data-toggle="${k}" aria-labelledby="${k}-l" style="${color ? `--c:${color}` : ""}"></button></div>`;
  }

  sessionHtml(id, prefix, name, icon, color) {
    return `<div class="session" id="${id}-box" style="--c:${color}">
      ${this.toggleHtml(`${prefix}quiet_hours`, `<ha-icon icon="${icon}"></ha-icon>${name}`, color)}
      <div class="times">
        <label>From<input type="time" id="${id}-start" data-time="${prefix}quiet_start" aria-label="${name} quiet hours start"></label>
        <label>Until<input type="time" id="${id}-end" data-time="${prefix}quiet_end" aria-label="${name} quiet hours end"></label>
      </div></div>`;
  }

  acPanel(id, title, color) {
    return `<div class="panel gcard" style="--acc:${color}">
      <div class="label"><span>${title}</span><span class="chip" id="${id}-chip"></span></div>
      ${gaugeSvg(id, 0, 150, 30, 3, (v) => Math.round(v))}
      <div class="reads">
        <div class="read" id="${id}1" data-entity="${SENSORS[id === "g" ? "gl1" : "sl1"]}"><span><i></i>L1</span><b></b></div>
        <div class="read l2" id="${id}2" data-entity="${SENSORS[id === "g" ? "gl2" : "sl2"]}"><span><i></i>L2</span><b></b></div>
      </div></div>`;
  }

  _build() {
    const row = ([k, l]) => `<div class="row"><label for="in-${k}">${l}</label><span class="field"><input type="number" inputmode="decimal" id="in-${k}" data-set="${k}"><span class="unit" id="u-${k}"></span></span></div>`;
    const hotRows = SETTINGS[2][1].map(row).join("");
    const tempRow = `<div class="row" style="flex-direction:column;align-items:stretch;gap:6px"><label for="tempent">Outside temperature entity</label><input type="text" id="tempent" spellcheck="false" autocapitalize="off" autocomplete="off"></div>`;
    const settings = SETTINGS.slice(0, 2).map(([group, rows], i) => `<div><div class="sub">${group}</div>${rows.map(row).join("")}${i ? tempRow : ""}</div>`).join("");

    this.shadowRoot.innerHTML = `<style>${STYLE}</style>
    <div class="shell ${this._config.backdrop ? "backdrop" : ""}"><div class="root" id="root">
      <div class="head">
        <div class="badge"><ha-icon id="icon" icon="mdi:engine"></ha-icon></div>
        <div class="titles">
          <div class="eyebrow">${esc(this._config.title || "Camper generator")}</div>
          <div class="status" id="status"><span class="dot"></span><span id="statustext">Loading</span></div>
          <div class="msg" id="msg" aria-live="polite"></div>
        </div>
        <div class="runtime" id="rtbox" hidden><span class="eyebrow" id="rtl">Runtime</span><b id="rt"></b></div>
      </div>
      <div id="alerts"></div>
      <div class="grid">
        <div class="gauges wide">
          ${this.acPanel("g", "Generator", "var(--amber)")}
          ${this.acPanel("s", "Shore power", "var(--teal)")}
          <div class="panel gcard" style="--acc:var(--green)">
            <div class="label"><span>12V battery</span><span class="chip" id="b-chip"></span></div>
            ${gaugeSvg("b", 10, 15, 1, 2, (v) => Math.round(v))}
            <div class="reads"><div class="read" id="b1" data-entity="${SENSORS.bat}"><span><i></i>House battery</span><b></b></div></div>
          </div>
        </div>
        <div class="col">
          <div class="panel">
            <div class="label"><span>Control</span><span class="chip" id="reason"></span></div>
            <div class="controls">
              <button class="big start" id="start"><ha-icon icon="mdi:power"></ha-icon><span>Start</span></button>
              <button class="big stop" id="stop"><ha-icon icon="mdi:stop"></ha-icon><span>Stop</span></button>
            </div>
            <div class="seg" role="group" aria-label="Mode">
              <button data-mode="Manual"><ha-icon icon="mdi:hand-back-right"></ha-icon>Manual</button>
              <button data-mode="Shore backup"><ha-icon icon="mdi:transmission-tower"></ha-icon>Shore backup</button>
              <button data-mode="Boondocking"><ha-icon icon="mdi:pine-tree"></ha-icon>Boondocking</button>
            </div>
            <div class="hint" id="modehint"></div>
          </div>
          <div class="panel">
            <div class="label"><span>Hot weather boondocking</span><span class="chip" id="hot-chip"></span></div>
            ${hotRows}
          </div>
        </div>
        <div class="col">
          <div class="panel" id="quietpanel">
            <div class="label"><span>Quiet hours</span></div>
            ${this.sessionHtml("qs", "", "Overnight", "mdi:weather-night", "var(--violet)")}
            ${this.sessionHtml("as", "afternoon_", "Afternoon", "mdi:weather-sunny", "var(--amber)")}
            ${this.toggleHtml("quiet_override", "Override quiet hours once", "var(--amber)")}
            ${this.toggleHtml("finish_during_quiet", "Let a running generator finish", "var(--violet)")}
          </div>
          <div class="panel">
            <div class="label"><span>Conditions</span></div>
            <div class="facts">
              <div class="fact" id="f-temp"><ha-icon icon="mdi:thermometer"></ha-icon><div><small>Outside</small><b></b></div></div>
              <div class="fact" id="f-quiet"><ha-icon icon="mdi:weather-night"></ha-icon><div><small>Quiet hours</small><b></b></div></div>
              <div class="fact" id="f-hot" style="grid-column:1/-1"><ha-icon icon="mdi:sun-thermometer"></ha-icon><div><small>Hot weather charge</small><b></b></div></div>
            </div>
          </div>
        </div>
        <div class="panel hist wide">
          <div class="label"><span>Voltage history</span>
            <span class="range">${[[0.25, "15m"], [1, "1h"], [6, "6h"], [24, "24h"]].map(([h, l]) => `<button data-h="${h}">${l}</button>`).join("")}</span></div>
          <div id="hist"><div class="empty">Loading history</div></div>
          <div class="legend">
            <span><i style="background:var(--amber)"></i>Generator</span>
            <span><i style="background:var(--teal)"></i>Shore</span>
            <span><i style="background:#e8edf6;opacity:.6"></i>L2 dashed</span>
            <span><i style="background:var(--green)"></i>Battery (right axis)</span>
          </div>
        </div>
        <div class="panel wide">
          <button class="label fold" id="fold" aria-expanded="false" aria-controls="settings"><span>Thresholds and settings</span><ha-icon icon="mdi:chevron-down"></ha-icon></button>
          <div class="settings-body" id="settings">${settings}</div>
        </div>
      </div>
    </div></div>`;
    this._built = true;
    for (const id of ["g", "s"]) this.$(`${id}-n2`).style.display = "";
    const r = this.shadowRoot;

    this.$("start").addEventListener("click", () => {
      if (!this._confirm) {
        this._confirm = true;
        this._confirmT = setTimeout(() => { this._confirm = false; this._update(); }, 5000);
        this._update();
        return;
      }
      clearTimeout(this._confirmT);
      this._confirm = false;
      this.call("script", "turn_on", { entity_id: "script.generator_start", variables: { reason: "Manual" } });
      this._update();
    });
    this.$("stop").addEventListener("click", () => {
      this._confirm = false;
      clearTimeout(this._confirmT);
      this.call("script", "turn_on", { entity_id: "script.generator_stop", variables: { manual: true } });
    });
    r.querySelectorAll("[data-mode]").forEach((b) => b.addEventListener("click", () =>
      this.call("input_select", "select_option", { entity_id: "input_select.generator_mode", option: b.dataset.mode })));
    r.querySelectorAll("[data-toggle]").forEach((b) => b.addEventListener("click", () =>
      this.call("input_boolean", "toggle", { entity_id: bool(b.dataset.toggle) })));
    r.querySelectorAll("[data-time]").forEach((i) => i.addEventListener("change", () => {
      if (i.value) this.call("input_datetime", "set_datetime", { entity_id: `input_datetime.generator_${i.dataset.time}`, time: `${i.value}:00` });
    }));
    r.querySelectorAll("[data-set]").forEach((i) => {
      i.addEventListener("change", () => {
        const e = num(i.dataset.set), a = this.s(e)?.attributes;
        const val = Number(i.value);
        if (!a || i.value === "" || !Number.isFinite(val)) { i.value = this.set(i.dataset.set); return; }
        const clamped = Math.min(a.max, Math.max(a.min, val));
        i.value = clamped;
        this.call("input_number", "set_value", { entity_id: e, value: clamped });
      });
      i.addEventListener("keydown", (ev) => { if (ev.key === "Enter") i.blur(); });
    });
    const te = this.$("tempent");
    te.addEventListener("change", () => this.call("input_text", "set_value", { entity_id: "input_text.generator_temperature_entity", value: te.value.trim() }));
    te.addEventListener("keydown", (ev) => { if (ev.key === "Enter") te.blur(); });
    r.querySelectorAll("[data-h]").forEach((b) => {
      b.setAttribute("aria-pressed", String(Number(b.dataset.h) === this._hours));
      b.addEventListener("click", () => {
        this._hours = Number(b.dataset.h);
        r.querySelectorAll("[data-h]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
        this._loadHistory();
      });
    });
    this.$("fold").addEventListener("click", () => {
      const open = this.$("settings").classList.toggle("open");
      this.$("fold").setAttribute("aria-expanded", String(open));
    });
    r.addEventListener("click", (ev) => {
      const read = ev.target.closest?.("[data-entity]");
      if (read) this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId: read.dataset.entity }, bubbles: true, composed: true }));
      if (ev.target.closest?.("#clear")) this.call("script", "turn_on", { entity_id: "script.generator_clear_fault" });
    });
  }

  chip(id, text, color) {
    const c = this.$(id);
    c.textContent = text;
    c.hidden = !text;
    c.style.setProperty("--c", color || "var(--muted)");
  }

  fact(id, text, color) {
    const f = this.$(id);
    f.querySelector("b").textContent = text;
    f.style.setProperty("--c", color || "var(--muted)");
  }

  read(id, val, digits, bad) {
    const el = this.$(id);
    el.classList.toggle("na", val === null);
    el.classList.toggle("bad", val !== null && bad);
    el.querySelector("b").innerHTML = val === null ? "No data" : `${val.toFixed(digits)}<small>V</small>`;
  }

  needle(id, val, min, max) {
    this.$(id).style.transform = `rotate(${angleOf(val, min, max)}deg)`;
  }

  zones(id, min, max, list) {
    const html = list.filter(([a, b]) => b > a).map(([a, b, c]) =>
      `<path stroke="${c}" d="${arc(110, 110, 89, angleOf(a, min, max), angleOf(b, min, max))}"/>`).join("");
    const z = this.$(`${id}-zones`);
    if (z._h !== html) { z.innerHTML = html; z._h = html; }
  }

  fmtTime(t) {
    if (!t || !/^\d+:\d+/.test(t)) return "--:--";
    const [h, m] = t.split(":").map(Number);
    const tf = this._hass.locale?.time_format;
    const h12 = tf === "12" ? true : tf === "24" ? false : undefined;
    return new Date(2000, 0, 1, h, m).toLocaleTimeString(this._hass.locale?.language || "en", { hour: "numeric", minute: "2-digit", hour12: h12 });
  }

  _update(tick) {
    if (!this._hass || !this._built) return;
    const status = this.v("input_select.generator_status");
    const root = this.$("root");
    if (status === undefined) {
      this.$("statustext").textContent = "Not installed";
      this.$("msg").textContent = "Install the generator_control.yaml package.";
      root.style.setProperty("--state", "var(--red)");
      return;
    }
    const reason = this.v("input_select.generator_run_reason");
    const ts = this.s("input_datetime.generator_started_at")?.attributes.timestamp;
    const rt = this.$("rtbox");
    rt.hidden = !(status === "Running" && ts > 0);
    if (!rt.hidden) {
      const sec = Math.max(0, Math.floor(Date.now() / 1000 - ts));
      const hh = Math.floor(sec / 3600), mm = Math.floor((sec % 3600) / 60), ss = sec % 60;
      this.$("rt").textContent = `${hh}h ${String(mm).padStart(2, "0")}m ${String(ss).padStart(2, "0")}s`;
    }
    if (tick) return;

    const attempt = this.n(num("attempt"));
    const mode = this.v("input_select.generator_mode");
    const colors = { Off: "var(--muted)", Starting: "var(--amber)", Priming: "var(--amber2)", Running: "var(--green)", Stopping: "var(--violet)", Fault: "var(--red)" };
    root.style.setProperty("--state", colors[status] || "var(--muted)");
    const busy = ["Starting", "Priming", "Stopping"].includes(status);
    const text = {
      Off: "Generator off", Starting: `Starting · attempt ${attempt || 1} of 3`, Priming: `Priming · attempt ${attempt || 2} of 3`,
      Running: "Generator running", Stopping: "Stopping", Fault: "Fault",
    }[status] || status;
    this.$("statustext").textContent = text;
    this.$("status").classList.toggle("pulse", busy || status === "Running");
    this.$("icon").setAttribute("icon", status === "Fault" ? "mdi:alert" : status === "Off" ? "mdi:engine-off" : "mdi:engine");
    const msg = this.v("input_text.generator_message");
    this.$("msg").textContent = msg && msg !== "unknown" ? msg : "";

    // Readings
    const gOk = this.on("binary_sensor.generator_sensors_ok");
    const sOk = this.on("binary_sensor.generator_shore_sensors_ok");
    const run = this.set("running_voltage") ?? 100;
    const gl = [this.n(SENSORS.gl1), this.n(SENSORS.gl2)].map((x) => (gOk ? x : null));
    const sl = [this.n(SENSORS.sl1), this.n(SENSORS.sl2)].map((x) => (sOk ? x : null));
    const oneLeg = this.on("binary_sensor.generator_one_leg");
    gl.forEach((x, i) => { this.read(`g${i + 1}`, x, 1, oneLeg && x < run); this.needle(`g-n${i + 1}`, x, 0, 150); });
    this.zones("g", 0, 150, [[run, 132, "rgba(255,179,71,.55)"], [132, 150, "rgba(255,95,109,.55)"]]);
    this.chip("g-chip", !gOk ? "Unavailable" : oneLeg ? "One leg only" : gl.some((x) => x >= run) ? "Online" : "Offline",
      !gOk || oneLeg ? "var(--red)" : gl.some((x) => x >= run) ? "var(--amber)" : "var(--muted)");

    const lo = this.set("shore_low") ?? 104, hi = this.set("shore_high") ?? 132;
    sl.forEach((x, i) => { this.read(`s${i + 1}`, x, 1, x > 10 && (x < lo || x > hi)); this.needle(`s-n${i + 1}`, x, 0, 150); });
    this.zones("s", 0, 150, [[0, lo, "rgba(255,95,109,.4)"], [lo, hi, "rgba(63,213,200,.6)"], [hi, 150, "rgba(255,95,109,.55)"]]);
    const absent = this.on("binary_sensor.generator_shore_absent");
    const unsafeNow = sl.some((x) => x !== null && (x < lo || x > hi));
    this.chip("s-chip", !sOk ? "Unavailable" : absent ? "Not connected" : unsafeNow ? "Unsafe" : "Healthy",
      !sOk ? "var(--red)" : absent ? "var(--muted)" : unsafeNow ? "var(--red)" : "var(--teal)");

    const bat = this.n(SENSORS.bat), blow = this.set("battery_low") ?? 11.5;
    this.read("b1", bat, 1, bat < blow);
    this.needle("b-n1", bat, 10, 15);
    this.zones("b", 10, 15, [[10, blow, "rgba(255,95,109,.55)"], [blow, 12.2, "rgba(255,179,71,.5)"], [12.2, 15, "rgba(123,224,123,.55)"]]);
    this.chip("b-chip", bat === null ? "Unavailable" : bat < blow ? "Low" : bat >= 13.1 ? "Charging" : bat < 12.2 ? "Getting low" : "Good",
      bat === null || bat < blow ? "var(--red)" : bat < 12.2 ? "var(--amber)" : "var(--green)");

    // Alerts
    const alerts = [];
    if (status === "Fault") alerts.push(["var(--red)", "mdi:alert-octagon", "Automatic mode is off until you clear this fault.", '<button id="clear">Clear fault</button>']);
    if (!this.on(bool("ready"))) alerts.push(["var(--violet)", "mdi:progress-clock", "The generator controller is starting up.", ""]);
    if (!gOk) alerts.push(["var(--red)", "mdi:lan-disconnect", "Generator voltage sensors are unavailable. Starting is blocked.", ""]);
    if (!sOk) alerts.push(["var(--amber)", "mdi:lan-disconnect", "Shore power sensors are unavailable. Automatic starts are paused.", ""]);
    if (bat === null) alerts.push(["var(--amber)", "mdi:battery-alert", "Battery voltage is unavailable. Low-battery starts are paused.", ""]);
    if (oneLeg) alerts.push(["var(--red)", "mdi:flash-alert", "Only one generator leg is producing voltage.", ""]);
    const ah = alerts.map(([c, i, t, b]) => `<div class="warn" style="--c:${c}"><ha-icon icon="${i}"></ha-icon><span>${t}</span>${b}</div>`).join("");
    if (this._ah !== ah) { this.$("alerts").innerHTML = ah; this._ah = ah; }

    // Controls
    const start = this.$("start");
    const canStart = this.on(bool("ready")) && gOk && ["Off", "Fault"].includes(status) && !this.on("binary_sensor.generator_voltage_present");
    if (!canStart) this._confirm = false;
    start.disabled = !canStart;
    start.classList.toggle("confirm", this._confirm);
    start.querySelector("span").textContent = this._confirm ? "Tap to confirm" : "Start";
    const stop = this.$("stop");
    stop.disabled = status === "Stopping" || (status === "Off" && mode === "Manual" && !this.on("binary_sensor.generator_voltage_present"));
    stop.querySelector("span").textContent = status === "Off" ? "Stop auto" : status === "Starting" || status === "Priming" ? "Cancel" : "Stop";
    if (status === "Off" && mode === "Manual") stop.querySelector("span").textContent = "Stop";
    this.shadowRoot.querySelectorAll("[data-mode]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === mode)));
    this.chip("reason", reason && reason !== "None" ? `${reason}` : "", reason === "Manual" ? "var(--muted)" : reason === "Shore backup" ? "var(--teal)" : reason === "Hot weather" ? "var(--amber2)" : "var(--green)");
    const qs = this.v("input_datetime.generator_quiet_start"), qe = this.v("input_datetime.generator_quiet_end");
    const lead = this.set("hot_lead_minutes") ?? 120, cut = this.set("hot_stop_minutes") ?? 2, hotT = this.set("hot_temperature") ?? 85;
    const dur = (m) => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ""}` : `${m}m`);
    this.$("modehint").textContent = {
      Manual: "Manual only. The generator starts and stops when you tell it to.",
      "Shore backup": `Starts when either shore leg is below ${lo} V or above ${hi} V, and stops after shore power recovers.`,
      Boondocking: `Starts when the battery is below ${blow} V and charges for ${dur(this.set("charge_minutes") ?? 90)}.`,
    }[mode] || "";

    // Quiet hours
    const qOn = this.on(bool("quiet_hours")), qNow = this.on("binary_sensor.generator_quiet_now"), ov = this.on(bool("quiet_override"));
    const aOn = this.on(bool("afternoon_quiet_hours"));
    const as = this.v("input_datetime.generator_afternoon_quiet_start"), ae = this.v("input_datetime.generator_afternoon_quiet_end");
    const secs = (s) => { const [h, m, x] = String(s || "").split(":").map(Number); return (h || 0) * 3600 + (m || 0) * 60 + (x || 0); };
    const nowS = secs(new Intl.DateTimeFormat("en-GB", { timeZone: this._hass.config?.time_zone, hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).format(new Date()));
    const sessions = [["Overnight", qOn, qs, qe], ["Afternoon", aOn, as, ae]].filter(([, on, s, e]) => on && s !== e).map(([name, , s, e]) => {
      const a = secs(s), b = secs(e);
      return { name, s, e, active: a < b ? a <= nowS && nowS < b : nowS >= a || nowS < b, until: (a - nowS + 86400) % 86400 };
    }).sort((x, y) => x.until - y.until);
    const cur = sessions.find((x) => x.active) || sessions[0];
    const anyQ = qOn || aOn;
    this.fact("f-quiet", !anyQ ? "Disabled" : !cur ? "No schedule" : qNow ? (ov ? "Overridden" : `${cur.name} until ${this.fmtTime(cur.e)}`) : ov ? "Override armed" : `${cur.name} at ${this.fmtTime(cur.s)}`,
      ov ? "var(--amber)" : qNow ? "var(--violet)" : "var(--muted)");
    const temp = this.n("sensor.generator_outside_temperature"), hot = this.on("binary_sensor.generator_hot_weather");
    this.fact("f-temp", temp === null ? "Unavailable" : `${Math.round(temp)}°F${hot ? " · hot" : ""}`, temp === null ? "var(--red)" : hot ? "var(--amber2)" : "var(--teal)");
    const phase = this.v("sensor.generator_hot_weather_phase");
    let ht, hc = "var(--muted)";
    if (mode !== "Boondocking") ht = "Used in Boondocking mode";
    else if (!qOn || ov) ht = "Needs overnight quiet hours";
    else if (phase === "paused") { ht = "Paused for afternoon quiet hours"; hc = "var(--violet)"; }
    else if (temp === null && phase !== "window") { ht = "No outside temperature"; hc = "var(--red)"; }
    else if (phase === "window") { ht = reason === "Hot weather" && status === "Running" ? `Charging until ${dur(cut)} before ${this.fmtTime(qs)}` : "Active window"; hc = "var(--amber2)"; }
    else if (phase === "cutoff") { ht = "Stopped ahead of overnight quiet hours"; hc = "var(--violet)"; }
    else if (hot) { ht = `Starts ${dur(lead)} before ${this.fmtTime(qs)}`; hc = "var(--amber2)"; }
    else ht = `Arms at ${hotT}°F`;
    this.fact("f-hot", ht, hc);
    this.chip("hot-chip", temp === null ? "No data" : `${Math.round(temp)}°F now`, temp === null ? "var(--red)" : hot ? "var(--amber2)" : "var(--teal)");

    this.shadowRoot.querySelectorAll("[data-toggle]").forEach((b) => b.setAttribute("aria-checked", String(this.on(bool(b.dataset.toggle)))));
    this.$("qs-box").classList.toggle("dark-off", !qOn);
    this.$("as-box").classList.toggle("dark-off", !aOn);
    const focus = this.shadowRoot.activeElement;
    for (const [id, val] of [["qs-start", qs], ["qs-end", qe], ["as-start", as], ["as-end", ae]]) {
      const i = this.$(id);
      if (i !== focus && val && /^\d/.test(val)) i.value = val.slice(0, 5);
    }
    this.shadowRoot.querySelectorAll("[data-set]").forEach((i) => {
      const st = this.s(num(i.dataset.set));
      if (!st) return;
      i.min = st.attributes.min; i.max = st.attributes.max; i.step = st.attributes.step;
      if (i !== focus) i.value = Number(st.state);
      this.$(`u-${i.dataset.set}`).textContent = st.attributes.unit_of_measurement || "";
    });
    const te = this.$("tempent"), tev = this.v("input_text.generator_temperature_entity");
    if (te !== focus) te.value = tev && tev !== "unknown" ? tev : "";
  }

  async _loadHistory() {
    this._histAt = Date.now();
    const hours = this._hours;
    const end = Date.now(), begin = end - hours * 3600000;
    try {
      const res = await this._hass.callWS({
        type: "history/history_during_period", start_time: new Date(begin).toISOString(), end_time: new Date(end).toISOString(),
        entity_ids: Object.values(SENSORS), include_start_time_state: true, significant_changes_only: false, minimal_response: true, no_attributes: true,
      });
      if (hours !== this._hours) return;
      this._drawHistory(res || {}, begin, end);
    } catch (e) {
      this.$("hist").innerHTML = `<div class="empty">History is unavailable.</div>`;
    }
  }

  _drawHistory(res, begin, end) {
    this._histData = [res, begin, end];
    const W = Math.max(260, this.$("hist").clientWidth || 600), H = 150, L = 32, R = 34, T = 8, B = 20;
    const x = (t) => L + ((t - begin) / (end - begin)) * (W - L - R);
    const line = (id, lo, hi) => {
      const pts = (res[id] || []).map((p) => [(p.lu ?? p.lc) * 1000, Number(p.s)]).filter(([, v]) => Number.isFinite(v));
      if (!pts.length) return "";
      const y = (v) => T + (1 - Math.min(1, Math.max(0, (v - lo) / (hi - lo)))) * (H - T - B);
      let d = `M${x(Math.max(begin, pts[0][0])).toFixed(1)} ${y(pts[0][1]).toFixed(1)}`;
      const stepN = Math.max(1, Math.floor(pts.length / 600));
      pts.forEach(([t, v], i) => { if (i && i % stepN === 0) d += `H${x(t).toFixed(1)}V${y(v).toFixed(1)}`; });
      const last = pts[pts.length - 1];
      return d + `H${x(last[0]).toFixed(1)}V${y(last[1]).toFixed(1)}H${x(end).toFixed(1)}`;
    };
    const series = [
      [SENSORS.sl2, 0, 150, "#3fd5c8", "4 4", .55], [SENSORS.sl1, 0, 150, "#3fd5c8", "", 1],
      [SENSORS.gl2, 0, 150, "#ffb347", "4 4", .55], [SENSORS.gl1, 0, 150, "#ffb347", "", 1],
      [SENSORS.bat, 10, 15, "#7be07b", "", 1],
    ].map(([id, lo, hi, c, dash, o]) => { const d = line(id, lo, hi); return d ? `<path d="${d}" fill="none" stroke="${c}" stroke-width="1.8" stroke-dasharray="${dash}" opacity="${o}" vector-effect="non-scaling-stroke"/>` : ""; }).join("");
    if (!series) { this.$("hist").innerHTML = `<div class="empty">No history yet.</div>`; return; }
    const grid = [0, 0.5, 1].map((f) => {
      const y = T + (1 - f) * (H - T - B);
      return `<line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" stroke="#232c3f"/><text x="${L - 6}" y="${y + 4}" text-anchor="end">${150 * f}</text><text x="${W - R + 6}" y="${y + 4}" fill="#7be07b">${10 + 5 * f}</text>`;
    }).join("");
    const lbl = (t, anchor, px) => `<text x="${px}" y="${H - 2}" text-anchor="${anchor}">${new Date(t).toLocaleTimeString(this._hass.locale?.language || "en", { hour: "numeric", minute: "2-digit" })}</text>`;
    this.$("hist").innerHTML = `<svg viewBox="0 0 ${W} ${H}" style="font-size:11px;fill:#8a96ad">${grid}${series}${lbl(begin, "start", L)}${lbl(end, "end", W - R)}</svg>`;
  }
}

if (!customElements.get(CARD)) {
  customElements.define(CARD, GeneratorControlCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: CARD, name: "Generator Control", description: "Camper generator control and monitoring.", preview: false });
}

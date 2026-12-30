/*
 * RV Lights Card for Home Assistant.
 * type: custom:rv-lights-card
 *
 * With no zones configured, the card finds the RV's lights by itself.
 */
(() => {
  const CARD = "rv-lights-card";
  const DOMAINS = ["light", "switch", "input_boolean"];
  const HOLD_MS = 500;
  const PENDING_MS = 4000;

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const norm = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const domainOf = (id) => id.split(".")[0];

  const ZONES = [
    { key: "inside", name: "Inside", icon: "mdi:home-lightbulb-outline" },
    { key: "garage", name: "Garage", icon: "mdi:garage-variant" },
    { key: "outside", name: "Outside", icon: "mdi:pine-tree" },
  ];

  // Known RV lights: [pattern on the cleaned name, label, icon, zone]
  const KNOWN = [
    [/^interior$/, "Interior", "mdi:ceiling-light", "inside"],
    [/^living( room)?$/, "Living", "mdi:sofa-outline", "inside"],
    [/^(master )?bed(room)?$/, "Bedroom", "mdi:bed-outline", "inside"],
    [/^kitchen$/, "Kitchen", "mdi:silverware-fork-knife", "inside"],
    [/^bath(room)?$/, "Bath", "mdi:shower-head", "inside"],
    [/^din(ing|ette)( room)?$/, "Dining", "mdi:table-chair", "inside"],
    [/^awning$/, "Awning", "mdi:awning-outline", "outside"],
    [/^fuel( station)?$/, "Fuel", "mdi:gas-station-outline", "outside"],
    [/^under ?carriage$/, "Undercarriage", "mdi:led-strip-variant", "outside"],
    [/^rear( exterior| outside)?$/, "Rear", "mdi:car-light-fog", "outside"],
    [/^front cap( exterior| outside)?$/, "Front cap", "mdi:car-light-high", "outside"],
    [/^garage (exterior|outside)$/, "Garage ext.", "mdi:garage-open-variant", "outside"],
  ];

  const OUTSIDE = /\b(exterior|outside|outdoor|awning|under ?carriage|fuel|porch|patio|docking|scare|security)\b/;
  const LIGHT_WORD = /\b(lights?|lamps?|lighting)\b/;
  // Switches that must never be picked up automatically, even if named oddly.
  const NOT_LIGHT = /\b(motion|lock|lockout|slide|generator|prime|fan|pump|heat|heater|cool|ac|camera|relay|night light mode)\b/;

  const STYLE = `
:host { display:block; container-type:inline-size; }
* { box-sizing:border-box; }
[hidden] { display:none !important; }
.root {
  --bg:#0b0f16; --panel:#111723; --panel2:#161d2b; --line:#232c3f; --text:#e8edf6; --muted:#8a96ad;
  --amber:#ffb347; --amber2:#ff8a3d; --teal:#3fd5c8; --red:#ff5f6d; --state:var(--muted);
  background:radial-gradient(120% 80% at 0% 0%, #1a2234 0%, var(--bg) 55%);
  color:var(--text); border:1px solid var(--line); border-radius:18px; padding:12px;
  font-family:var(--ha-font-family-body, Roboto), system-ui, -apple-system, sans-serif;
  font-variant-numeric:tabular-nums; box-shadow:0 12px 32px rgba(0,0,0,.4); overflow:hidden; position:relative;
}
.root.lit { --state:var(--amber); }
.root::before { content:""; position:absolute; inset:0 0 auto 0; height:3px; background:linear-gradient(90deg,var(--state),transparent 80%); opacity:.9; }
button { font:inherit; color:inherit; cursor:pointer; border:0; padding:0; background:none; -webkit-tap-highlight-color:transparent; touch-action:manipulation; }
button:focus-visible { outline:2px solid var(--teal); outline-offset:2px; }
button:disabled { cursor:default; }
ha-icon { display:flex; flex:none; }

.head { display:flex; align-items:center; gap:10px; margin-bottom:10px; }
.badge { width:36px; height:36px; border-radius:11px; display:grid; place-items:center; flex:none;
  background:color-mix(in srgb, var(--state) 16%, transparent); color:var(--state);
  box-shadow:0 0 0 1px color-mix(in srgb, var(--state) 35%, transparent), 0 0 18px color-mix(in srgb, var(--state) 25%, transparent);
  transition:color .2s, background .2s, box-shadow .2s; }
.badge ha-icon { --mdc-icon-size:20px; }
.titles { flex:1; min-width:0; }
.eyebrow { font-size:10.5px; letter-spacing:.16em; text-transform:uppercase; color:var(--muted); font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.status { font-size:16px; font-weight:700; margin-top:1px; display:flex; align-items:center; gap:7px; white-space:nowrap; }
.dot { width:7px; height:7px; border-radius:50%; background:var(--state); box-shadow:0 0 8px var(--state); flex:none; }
.alloff { flex:none; display:flex; align-items:center; gap:6px; height:34px; padding:0 12px; border-radius:11px; font-size:12.5px; font-weight:700;
  background:#1c2332; color:#ffd7a0; box-shadow:inset 0 0 0 1px rgba(255,179,71,.45); transition:transform .1s, opacity .2s; }
.alloff ha-icon { --mdc-icon-size:16px; }
.alloff:not(:disabled):active { transform:scale(.96); }
.alloff:disabled { opacity:.35; box-shadow:inset 0 0 0 1px var(--line); color:var(--muted); }

.zones { display:grid; gap:9px; }
.zhead { display:flex; align-items:center; gap:7px; margin:0 2px 5px; height:22px; }
.zname { display:flex; align-items:center; gap:6px; font-size:10.5px; letter-spacing:.14em; text-transform:uppercase; color:var(--muted); font-weight:600; white-space:nowrap; }
.zname ha-icon { --mdc-icon-size:14px; }
.rule { flex:1; height:1px; background:linear-gradient(90deg, var(--line), transparent); }
.ztoggle { display:flex; align-items:center; gap:5px; height:22px; padding:0 8px; border-radius:99px; font-size:11px; font-weight:600;
  color:var(--muted); background:color-mix(in srgb, var(--muted) 12%, transparent); position:relative; white-space:nowrap; }
.ztoggle::after { content:""; position:absolute; inset:-5px -4px; }
.ztoggle ha-icon { --mdc-icon-size:13px; }
.ztoggle.on { color:var(--amber); background:color-mix(in srgb, var(--amber) 15%, transparent); }
.ztoggle:disabled { opacity:.4; }

.grid { display:grid; grid-template-columns:repeat(var(--cols, 3), minmax(0, 1fr)); gap:6px; }
.tile { position:relative; min-width:0; height:56px; border-radius:12px; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:3px; padding:4px 5px;
  background:linear-gradient(180deg, var(--panel2), var(--panel)); box-shadow:inset 0 0 0 1px var(--line);
  color:var(--muted); user-select:none; -webkit-user-select:none; -webkit-touch-callout:none;
  transition:transform .1s, background .2s, box-shadow .2s, color .2s; }
.tile:active { transform:scale(.96); }
.tile ha-icon { --mdc-icon-size:20px; }
.tile span { max-width:100%; font-size:11.5px; font-weight:600; line-height:1.15; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; color:#b7c1d4; }
.tile.on { color:var(--amber);
  background:linear-gradient(180deg, color-mix(in srgb, var(--amber) 22%, var(--panel2)), color-mix(in srgb, var(--amber2) 10%, var(--panel)));
  box-shadow:inset 0 0 0 1px color-mix(in srgb, var(--amber) 55%, transparent), 0 0 14px color-mix(in srgb, var(--amber) 16%, transparent); }
.tile.on ha-icon { filter:drop-shadow(0 0 6px rgba(255,179,71,.75)); }
.tile.on span { color:#ffe2b8; }
.tile.na { opacity:.45; }
.tile.na::after { content:""; position:absolute; top:6px; right:6px; width:6px; height:6px; border-radius:50%; background:var(--red); }
@media (hover:hover) { .tile:not(.on):hover { box-shadow:inset 0 0 0 1px #3a4a6d; color:#c4cde0; } }

.msg { margin-top:8px; font-size:12px; color:#ffb3b9; background:color-mix(in srgb, var(--red) 12%, transparent); border-radius:9px; padding:6px 9px; }
.empty { color:var(--muted); font-size:13px; text-align:center; padding:14px 6px; line-height:1.45; }

@container (min-width:720px) { .zones { grid-template-columns:repeat(auto-fit, minmax(300px, 1fr)); gap:12px 16px; align-items:start; } }
@container (max-width:300px) { .alloff b { display:none; } .alloff { padding:0 9px; } }
.alloff b { font-weight:inherit; }
@media (prefers-reduced-motion:reduce) { * { transition:none !important; animation:none !important; } }
`;

  function cleanName(name) {
    return String(name)
      .replace(/\b(lights?|lamps?|lighting)\b/gi, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function titleCase(s) {
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  class RvLightsCard extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._pending = new Map();
      this._zones = [];
    }

    static getStubConfig() { return { title: "Lights" }; }

    setConfig(config) {
      const c = { title: "Lights", ...(config || {}) };
      if (c.zones !== undefined) {
        if (!Array.isArray(c.zones)) throw new Error("zones must be a list");
        for (const z of c.zones) {
          if (!z || !Array.isArray(z.entities)) throw new Error("Each zone needs an entities list");
          z.entities.forEach((e) => this._checkEntity(e));
        }
      }
      for (const k of ["include", "exclude"]) {
        if (c[k] !== undefined && !Array.isArray(c[k])) throw new Error(`${k} must be a list`);
      }
      (c.include || []).forEach((e) => this._checkEntity(e));
      if (c.columns !== undefined && !(Number.isInteger(c.columns) && c.columns >= 2 && c.columns <= 8)) {
        throw new Error("columns must be a whole number from 2 to 8");
      }
      this._config = c;
      this._sig = null;
      this._layout = null;
      this.shadowRoot.innerHTML = `<style>${STYLE}</style>
        <div class="root" id="root">
          <div class="head">
            <div class="badge"><ha-icon id="hicon" icon="mdi:lightbulb-group-outline"></ha-icon></div>
            <div class="titles">
              <div class="eyebrow">${esc(c.title)}</div>
              <div class="status"><span class="dot"></span><span id="status">Lights</span></div>
            </div>
            <button class="alloff" id="alloff" aria-label="Turn all lights off"><ha-icon icon="mdi:power"></ha-icon><b>All off</b></button>
          </div>
          <div class="zones" id="zones"></div>
          <div class="msg" id="msg" role="alert" hidden></div>
        </div>`;
      if (c.columns) this.$("root").style.setProperty("--cols", c.columns);
      this.$("alloff").addEventListener("click", () => this._setMany(this._all(), false));
      this._bindGrid();
      if (this._hass) this._refresh();
    }

    _checkEntity(e) {
      const id = typeof e === "string" ? e : e?.entity;
      if (typeof id !== "string" || !DOMAINS.includes(domainOf(id)) || !id.includes(".")) {
        throw new Error(`Unsupported entity: ${id ?? JSON.stringify(e)}. Use light, switch, or input_boolean.`);
      }
    }

    set hass(hass) {
      const prev = this._hass;
      this._hass = hass;
      if (!this._config) return;
      if (!this._sig || !prev || prev.entities !== hass.entities || prev.devices !== hass.devices || prev.areas !== hass.areas || this._candidatesChanged(prev, hass)) {
        this._refresh();
        return;
      }
      if (this._all().some((l) => prev.states[l.entity] !== hass.states[l.entity])) this._update();
    }

    _candidatesChanged(prev, hass) {
      if (this._config.zones) return false;
      for (const id in hass.states) {
        const d = domainOf(id);
        if (d !== "light" && d !== "switch") continue;
        const a = prev.states[id], b = hass.states[id];
        if (!a || a.attributes.friendly_name !== b.attributes.friendly_name || !a.attributes.entity_id !== !b.attributes.entity_id) return true;
      }
      return this._all().some((l) => !hass.states[l.entity]);
    }

    disconnectedCallback() {
      clearTimeout(this._holdT);
      clearTimeout(this._msgT);
      for (const p of this._pending.values()) clearTimeout(p.t);
      this._pending.clear();
    }

    connectedCallback() {
      if (this._hass && this._layout) this._update();
    }

    getCardSize() {
      const rows = this._zones.reduce((n, z) => n + Math.ceil(z.lights.length / (this._config?.columns || 3)), 0);
      return 1 + Math.ceil(rows * 1.4);
    }
    getGridOptions() { return { columns: 12, min_columns: 6, rows: "auto" }; }

    $(id) { return this.shadowRoot.getElementById(id); }
    _all() { return this._zones.flatMap((z) => z.lights); }

    _device(id) {
      const reg = this._hass.entities?.[id];
      return reg?.device_id ? this._hass.devices?.[reg.device_id] : undefined;
    }

    _areaName(id) {
      const reg = this._hass.entities?.[id];
      const areaId = reg?.area_id || this._device(id)?.area_id;
      return areaId ? this._hass.areas?.[areaId]?.name || "" : "";
    }

    _name(id) {
      const st = this._hass.states[id];
      const own = this._hass.entities?.[id]?.name;
      if (own && cleanName(own)) return own;
      let name = st?.attributes?.friendly_name || id.split(".")[1].replace(/_/g, " ");
      const dev = this._device(id);
      const devName = dev?.name_by_user || dev?.name;
      if (devName && name.toLowerCase().startsWith(devName.toLowerCase() + " ")) {
        const rest = name.slice(devName.length + 1).trim();
        if (cleanName(rest)) name = rest;
      }
      return name;
    }

    _describe(entry, zoneKey) {
      const e = typeof entry === "string" ? { entity: entry } : entry;
      const o = { ...e, ...(this._config.overrides?.[e.entity] || {}) };
      const id = o.entity;
      const full = this._name(id);
      const cleaned = cleanName(full) || full;
      const key = norm(cleaned);
      const known = KNOWN.findIndex(([re]) => re.test(key));
      const k = KNOWN[known];
      const area = norm(this._areaName(id));
      const dev = this._device(id);
      const devName = norm(dev?.name_by_user || dev?.name);

      let zone = o.zone ? norm(o.zone) : zoneKey;
      if (!zone) {
        if (k) zone = k[3];
        else if (OUTSIDE.test(key) || /\b(outside|exterior|outdoor)\b/.test(area)) zone = "outside";
        else if (/\bgarage\b/.test(key) || /\bgarage\b/.test(area) || (!area && /\bgarage\b/.test(devName))) zone = "garage";
        else zone = "inside";
      }

      let label = k ? k[1] : titleCase(cleaned);
      if (!k) {
        let short = cleaned.replace(/\b(climate\s+)?(controller|board)\b/gi, " ").replace(/\s+/g, " ").trim();
        if (zone === "garage") short = short.replace(/^garage\b\s*/i, "");
        label = titleCase(short || (zone === "garage" ? "Main" : cleaned));
      }
      const st = this._hass.states[id];
      const icon = o.icon || k?.[2] || st?.attributes?.icon || (zone === "outside" ? "mdi:outdoor-lamp" : zone === "garage" ? "mdi:ceiling-light-multiple-outline" : "mdi:lightbulb-outline");
      return { entity: id, full, label: o.name || label, icon, zone, order: known < 0 ? KNOWN.length : known };
    }

    _discover() {
      const hass = this._hass;
      const exclude = new Set(this._config.exclude || []);
      const ids = Object.keys(hass.states).filter((id) => {
        const d = domainOf(id);
        if ((d !== "light" && d !== "switch") || exclude.has(id)) return false;
        const reg = hass.entities?.[id];
        if (reg?.hidden || reg?.entity_category) return false;
        const attrs = hass.states[id].attributes || {};
        if (Array.isArray(attrs.entity_id) || reg?.platform === "group") return false;
        if (d === "switch") {
          const n = norm(this._name(id));
          return LIGHT_WORD.test(n) && !NOT_LIGHT.test(n);
        }
        return true;
      });
      // Lights first so a light wrapper wins over the switch behind it.
      ids.sort((a, b) => (domainOf(a) === domainOf(b) ? a.localeCompare(b) : domainOf(a) === "light" ? -1 : 1));
      const seen = new Set();
      for (const id of exclude) {
        if (domainOf(id) === "light" && hass.states[id]) {
          seen.add(norm(this._name(id)));
          seen.add(`#${id.split(".")[1]}`);
        }
      }
      const list = [];
      for (const id of ids) {
        const key = norm(this._name(id));
        const obj = id.split(".")[1];
        if (domainOf(id) === "light") {
          seen.add(key);
          seen.add(`#${obj}`);
        } else if (seen.has(key) || seen.has(`#${obj}`)) continue;
        list.push(this._describe(id));
      }
      for (const e of this._config.include || []) {
        const d = this._describe(e);
        const i = list.findIndex((l) => l.entity === d.entity);
        if (i >= 0) list[i] = d; else list.push(d);
      }
      list.sort((a, b) => a.order - b.order || a.label.localeCompare(b.label, undefined, { numeric: true }));
      const zones = ZONES.map((z) => ({ ...z, lights: list.filter((l) => l.zone === z.key) }));
      const known = new Set(ZONES.map((z) => z.key));
      for (const l of list) {
        if (known.has(l.zone)) continue;
        let z = zones.find((x) => x.key === l.zone);
        if (!z) zones.push((z = { key: l.zone, name: titleCase(l.zone), icon: "mdi:lightbulb-outline", lights: [] }));
        z.lights.push(l);
      }
      return zones.filter((z) => z.lights.length);
    }

    _configured() {
      return this._config.zones.map((z, i) => {
        const key = norm(z.name) || `zone${i}`;
        const base = ZONES.find((x) => x.key === key);
        return {
          key,
          name: z.name || "Lights",
          icon: z.icon || base?.icon || "mdi:lightbulb-outline",
          lights: z.entities.map((e) => this._describe(e, key)),
        };
      }).filter((z) => z.lights.length);
    }

    _refresh() {
      this._sig = true;
      this._zones = this._config.zones ? this._configured() : this._discover();
      const layout = JSON.stringify(this._zones.map((z) => [z.name, z.icon, z.lights.map((l) => [l.entity, l.label, l.icon])]));
      if (layout !== this._layout) {
        this._layout = layout;
        this._render();
      }
      this._update();
    }

    _render() {
      const box = this.$("zones");
      if (!this._zones.length) {
        box.innerHTML = `<div class="empty">No lights found. Add them with <code>include</code> or <code>zones</code> in this card's settings.</div>`;
        return;
      }
      box.innerHTML = this._zones.map((z, zi) => `
        <section class="zone" aria-label="${esc(z.name)}">
          <div class="zhead">
            <div class="zname"><ha-icon icon="${esc(z.icon)}"></ha-icon>${esc(z.name)}</div>
            <div class="rule"></div>
            <button class="ztoggle" data-zone="${zi}"><ha-icon icon="mdi:power"></ha-icon><span></span></button>
          </div>
          <div class="grid">
            ${z.lights.map((l) => `<button class="tile" data-entity="${esc(l.entity)}" title="${esc(l.full)}"><ha-icon icon="${esc(l.icon)}"></ha-icon><span>${esc(l.label)}</span></button>`).join("")}
          </div>
        </section>`).join("");
    }

    _state(id) {
      const st = this._hass.states[id]?.state;
      if (st !== "on" && st !== "off") return "na";
      const p = this._pending.get(id);
      if (p) {
        if (p.want === st) { clearTimeout(p.t); this._pending.delete(id); }
        else return p.want;
      }
      return st;
    }

    _update() {
      const all = this._all();
      let total = 0;
      for (const tile of this.shadowRoot.querySelectorAll(".tile")) {
        const id = tile.dataset.entity;
        const s = this._state(id);
        tile.classList.toggle("on", s === "on");
        tile.classList.toggle("na", s === "na");
        tile.setAttribute("aria-pressed", String(s === "on"));
        tile.setAttribute("aria-disabled", String(s === "na"));
        tile.setAttribute("aria-label", `${tile.title}${s === "na" ? ", unavailable" : ""}`);
        if (s === "on") total++;
      }
      this._zones.forEach((z, zi) => {
        const btn = this.shadowRoot.querySelector(`.ztoggle[data-zone="${zi}"]`);
        if (!btn) return;
        const states = z.lights.map((l) => this._state(l.entity));
        const on = states.filter((s) => s === "on").length;
        btn.classList.toggle("on", on > 0);
        btn.disabled = states.every((s) => s === "na");
        btn.querySelector("span").textContent = `${on}/${z.lights.length}`;
        const action = `Turn ${z.name} lights ${on ? "off" : "on"}`;
        btn.setAttribute("aria-label", `${action} (${on} of ${z.lights.length} on)`);
        btn.title = action;
      });
      this.$("root").classList.toggle("lit", total > 0);
      this.$("hicon").setAttribute("icon", total ? "mdi:lightbulb-group" : "mdi:lightbulb-group-outline");
      this.$("status").textContent = !all.length ? "No lights" : `${total} of ${all.length} on`;
      this.$("alloff").disabled = total === 0;
    }

    _setMany(lights, on) {
      const want = on ? "on" : "off";
      const byDomain = {};
      for (const l of lights) {
        const s = this._state(l.entity);
        if (s === "na" || s === want) continue;
        const d = domainOf(l.entity);
        (byDomain[d] ||= []).push(l.entity);
        clearTimeout(this._pending.get(l.entity)?.t);
        const t = setTimeout(() => { this._pending.delete(l.entity); this._update(); }, PENDING_MS);
        this._pending.set(l.entity, { want, t });
      }
      this._update();
      for (const [d, ids] of Object.entries(byDomain)) {
        Promise.resolve(this._hass.callService(d, on ? "turn_on" : "turn_off", { entity_id: ids })).catch((err) => {
          for (const id of ids) { clearTimeout(this._pending.get(id)?.t); this._pending.delete(id); }
          this._update();
          this._error(err?.message || "Couldn't change the lights.");
        });
      }
    }

    _error(text) {
      const m = this.$("msg");
      m.textContent = text;
      m.hidden = false;
      clearTimeout(this._msgT);
      this._msgT = setTimeout(() => { m.hidden = true; }, 5000);
    }

    _moreInfo(id) {
      this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId: id }, bubbles: true, composed: true }));
    }

    _bindGrid() {
      const box = this.$("zones");
      const cancel = () => { clearTimeout(this._holdT); this._holdT = null; };
      box.addEventListener("pointerdown", (ev) => {
        const tile = ev.target.closest(".tile");
        this._held = false;
        if (!tile || ev.button > 0) return;
        this._holdXY = [ev.clientX, ev.clientY];
        cancel();
        this._holdT = setTimeout(() => {
          this._held = true;
          this._moreInfo(tile.dataset.entity);
        }, HOLD_MS);
      });
      box.addEventListener("pointermove", (ev) => {
        if (this._holdT && Math.hypot(ev.clientX - this._holdXY[0], ev.clientY - this._holdXY[1]) > 10) cancel();
      });
      for (const t of ["pointerup", "pointercancel", "pointerleave"]) box.addEventListener(t, cancel);
      box.addEventListener("contextmenu", (ev) => {
        const tile = ev.target.closest(".tile");
        if (!tile) return;
        ev.preventDefault();
        if (!this._held) { cancel(); this._held = true; this._moreInfo(tile.dataset.entity); }
      });
      box.addEventListener("click", (ev) => {
        const zone = ev.target.closest(".ztoggle");
        if (zone) {
          const z = this._zones[Number(zone.dataset.zone)];
          this._setMany(z.lights, !z.lights.some((l) => this._state(l.entity) === "on"));
          return;
        }
        const tile = ev.target.closest(".tile");
        if (!tile) return;
        if (this._held && ev.detail !== 0) { this._held = false; return; }
        this._held = false;
        const id = tile.dataset.entity;
        const s = this._state(id);
        if (s === "na") return this._moreInfo(id);
        this._setMany([{ entity: id }], s !== "on");
      });
    }
  }

  if (!customElements.get(CARD)) {
    customElements.define(CARD, RvLightsCard);
    window.customCards = window.customCards || [];
    window.customCards.push({ type: CARD, name: "RV Lights", description: "Compact control for every light in the RV.", preview: true });
  }
})();

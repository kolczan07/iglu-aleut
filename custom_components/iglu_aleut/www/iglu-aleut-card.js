/* Karta Lovelace dla integracji Iglu Aleut. Kolory bierze z motywu HA. */
const PERIODS = { day: "Dzień", week: "Tydzień", month: "Miesiąc", year: "Rok" };
const CATEGORIES = [
  ["Ogrzewanie domu", "electricity_heating", "energy_heating"],
  ["Ciepła woda", "electricity_hot_water", "energy_hot_water"],
  ["Chłodzenie", "electricity_cooling", "energy_cooling"],
];
const CURVE = [-20, -15, -10, -5, 0, 5, 10, 15, 20];

const CSS = `
:host{display:block}
ha-card{display:block;color:var(--primary-text-color);padding:10px 0;overflow:hidden}
[data-more],[data-pick],summary,button{cursor:pointer}
button{font:inherit;color:inherit;background:none;border:1px solid var(--divider-color,#555);border-radius:14px;padding:8px 4px}
button.on{background:var(--primary-color);border-color:var(--primary-color);color:var(--text-primary-color,#fff)}
ha-icon{color:var(--primary-color)}
.out{display:inline-block;margin:0 8px;padding:6px 16px;border-radius:30px;border:1px solid var(--divider-color,#555);text-align:center;font-size:17px}
.out small{display:block;font-size:11px;letter-spacing:2px;opacity:.7}
.head{display:flex;align-items:center;gap:14px;margin:8px 16px;padding-bottom:12px;border-bottom:1px solid var(--divider-color,#555);font-size:19px}
.badge{width:46px;height:46px;border-radius:50%;background:rgba(41,128,185,.18);display:flex;align-items:center;justify-content:center}
.head .info{margin-left:auto;color:var(--secondary-text-color)}.head .info.bad{color:var(--error-color,#e53935)}
.two{display:grid;grid-template-columns:1fr 1fr;margin:0 16px;padding-bottom:12px;border-bottom:1px solid var(--divider-color,#555)}
.tile{padding:6px 0}.tile+.tile{border-left:1px solid var(--divider-color,#555);padding-left:16px}
.tile ha-icon{--mdc-icon-size:40px}
.big{font-size:36px;margin:14px 0 2px;white-space:nowrap}
.four{display:grid;grid-template-columns:repeat(3,1fr) 1.2fr;gap:6px;padding:12px 16px;font-size:13px}
.four b{display:block;margin-top:4px;font-size:16px;font-weight:400}
summary{display:flex;justify-content:space-between;align-items:center;padding:14px 8px;font-size:20px;text-transform:uppercase;list-style:none}
summary::-webkit-details-marker{display:none}
details[open] summary ha-icon{transform:rotate(180deg)}summary ha-icon{color:inherit}
.set{display:flex;align-items:center;gap:12px;border:1px solid var(--divider-color,#555);border-radius:30px;padding:20px 16px;margin-bottom:10px;cursor:pointer}
.set .val{font-size:26px;white-space:nowrap}.set span.name{flex:1;font-size:17px}
.set .go{font-size:12px;letter-spacing:2px;opacity:.8}
.pick{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;padding:0 8px 12px}
.season{display:flex;justify-content:space-between;align-items:center;padding:8px 16px}
select{font:inherit;color:inherit;background:var(--card-background-color,#1c1c1c);border:0;padding:6px}
.rows{padding:0 16px 8px}.row{display:flex;justify-content:space-between;gap:12px;padding:13px 0;border-bottom:1px solid var(--divider-color,#555)}
.row:last-child{border:0}.row b{font-weight:400;text-align:right}
.bar{display:flex;gap:6px;padding:0 8px 10px}.bar button{flex:1;min-width:0}
.switch{display:flex;align-items:center;justify-content:space-between;padding:0 8px 8px}.switch button{border:0;font-size:22px;padding:4px 16px}
.chips{display:grid;grid-template-columns:1fr 1.4fr 1.8fr;gap:8px;padding:0 12px 8px}
.chip{border:1px solid var(--divider-color,#555);border-radius:10px;padding:8px 10px;font-size:13px}.chip b{display:block;font-size:17px}
.dot{display:inline-block;width:9px;height:9px;border-radius:50%;background:var(--primary-color);margin-right:5px}.dot.p{background:#8ec9ee}
svg{display:block;width:100%;height:auto}svg text{fill:var(--secondary-text-color,#aaa);font-size:11px}svg text.v{fill:var(--primary-color,#2980b9);font-weight:700;font-size:12px}
.note{opacity:.7;font-size:13px;padding:8px 16px 14px;text-align:center}
`;

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const num = (v, d = 1) => (v == null || isNaN(v) ? "—" : Number(v).toFixed(d));

class IgluAleutCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._period = "week";
    this._cat = 0;
    this._open = new Set(["setpoint", "state"]);
    this._picking = null;
    this._stats = {};
    this.shadowRoot.addEventListener("click", (e) => this._click(e));
    this.shadowRoot.addEventListener("change", (e) => this._change(e));
  }

  setConfig(config) {
    this._config = config;
    this._sig = null;
  }

  getCardSize() { return 14; }
  static getStubConfig() { return {}; }

  set hass(hass) {
    this._hass = hass;
    if (!this._ids || this._registry !== hass.entities) {
      this._registry = hass.entities;
      this._ids = {};
      for (const e of Object.values(hass.entities || {})) {
        if (e.platform !== "iglu_aleut" || !e.translation_key) continue;
        if (this._config.device_id && e.device_id !== this._config.device_id) continue;
        this._ids[e.translation_key] ??= e.entity_id;
      }
    }
    const sig = Object.values(this._ids).map((id) => hass.states[id]?.state).join("|");
    if (sig !== this._sig) {
      this._sig = sig;
      this._render();
    }
    if (this._open.has("stats")) this._load();
  }

  _state(key) {
    const s = this._hass.states[this._ids[key]]?.state;
    return s === undefined || s === "unavailable" || s === "unknown" ? null : s;
  }
  _on(key) { return this._state(key) === "on"; }

  _status() {
    if (this._state("ready_ok") === null && this._state("compressor_on") === null) return "Brak danych";
    if (this._on("alarm")) return "Alarm";
    if (this._state("on") === "off") return "Wyłączona";
    if (this._on("compressor_on")) return this._on("hot_water_valve_start") ? "Ciepła woda" : this._on("active_cooling_rq") || this._on("cooling_rq") ? "Chłodzenie" : "Ogrzewanie";
    return this._on("ready_ok") ? "Gotowy do pracy" : "Czeka";
  }

  _row(label, key, value) {
    return `<div class="row" data-more="${key}"><span>${label}</span><b>${esc(value)}</b></div>`;
  }

  _temp(key, digits = 1) { return num(this._state(key), digits) + " °C"; }

  _section(key, title, body) {
    return `<details data-section="${key}" ${this._open.has(key) ? "open" : ""}><summary>${title}<ha-icon icon="mdi:chevron-down"></ha-icon></summary>${body}</details>`;
  }

  _setpoint(key, icon, label, step) {
    const entity = this._hass.states[this._ids[key]];
    const value = this._state(key);
    let list = "";
    if (this._picking === key && entity) {
      const { min, max } = entity.attributes;
      for (let v = Number(min); v <= Number(max); v += step)
        list += `<button data-set="${key}" data-value="${v}" class="${Number(value) === v ? "on" : ""}">${v.toFixed(1)}</button>`;
      list = `<div class="pick">${list}</div>`;
    }
    return `<div class="set" data-pick="${key}"><span class="val">${num(value)} °C</span><ha-icon icon="${icon}"></ha-icon>
      <span class="name">${label}</span><span class="go">WYBIERZ</span></div>${list}`;
  }

  _main() {
    const tile = (key, icon, label) => `<div class="tile" data-more="${key}"><ha-icon icon="${icon}"></ha-icon>
      <div class="big">${this._temp(key)}</div><div>${label}</div></div>`;
    const cell = (label, key, value) => `<div data-more="${key}">${label}<b>${esc(value)}</b></div>`;
    const mode = this._state("set_mode");
    const options = this._hass.states[this._ids.set_mode]?.attributes.options || [];
    const rows = [
      ["Bufor", "buffer_t"], ["CWU (boiler)", "boiler_t"], ["Zewnętrzna", "outdoor_t"],
      ["Dolne źródło — zasilanie", "glycol_out_t"], ["Dolne źródło — powrót", "glycol_in_t"],
      ["Nastawa salon", "indoor_sp"], ["Nastawa CWU", "hot_water_sp"],
    ].map(([label, key]) => this._row(label, key, this._temp(key))).join("")
      + this._row("Pobór mocy", "power_electricity", num(this._state("power_electricity")) + " kW")
      + this._row("Moc grzewcza", "power_heating", num(this._state("power_heating")) + " kW")
      + this._row("Wersja oprogramowania", "sw_version", num(this._state("sw_version")));
    return `<div class="out" data-more="outdoor_t">${this._temp("outdoor_t")}<small>OUT</small></div>
      <div class="head"><div class="badge"><ha-icon icon="mdi:heat-pump"></ha-icon></div>
        <div>POMPA CIEPŁA ${esc(this._config.name || "")}</div>
        <ha-icon class="info ${this._on("alarm") || this._on("warning") ? "bad" : ""}" data-more="active_alarms" icon="mdi:alert-circle"></ha-icon></div>
      <div class="two">${tile("indoor_t", "mdi:home-outline", "Temperatura ogólna")}${tile("boiler_t", "mdi:water-outline", "Temperatura wody")}</div>
      <div class="four">${cell("COP", "cop", num(this._state("cop"), 2))}
        ${cell("Używając", "power_electricity", num(this._state("power_electricity"), 2) + " kW")}
        ${cell("Produkując", "power_heating", num(this._state("power_heating"), 2) + " kW")}
        ${cell("Status", "ready_ok", this._status())}</div>
      ${this._section("setpoint", "Punkt ustawienia", this._setpoint("set_indoor_sp", "mdi:home-outline", "Temperatura w domu", 0.5)
        + this._setpoint("set_hot_water_sp", "mdi:water-outline", "Temperatura wody", 1))}
      <div class="season"><span>Kontrola sezonowa</span><select data-select="set_mode" ${mode === null ? "disabled" : ""}>
        ${options.map((o) => `<option ${o === mode ? "selected" : ""}>${esc(o)}</option>`).join("")}</select></div>
      ${this._section("state", "Stan urządzenia", `<div class="rows">${rows}</div>`)}
      ${this._section("curve", "Krzywa grzewcza", this._curve())}
      ${this._section("stats", "Statystyki", this._statsView())}
      ${this._section("other", "Pozostałe", this._other())}`;
  }

  _range() {
    const now = new Date();
    const y = now.getFullYear(), m = now.getMonth(), d = now.getDate();
    const make = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));
    if (this._period === "day") return { period: "hour", slots: make(24, (i) => new Date(y, m, d, i)), label: (t) => (t.getHours() % 3 ? "" : t.getHours()) };
    if (this._period === "week") return { period: "day", slots: make(7, (i) => new Date(y, m, d - 6 + i)), label: (t) => ["niedz.", "pon.", "wt.", "śr.", "czw.", "pt.", "sob."][t.getDay()] };
    if (this._period === "month") return { period: "day", slots: make(new Date(y, m + 1, 0).getDate(), (i) => new Date(y, m, i + 1)), label: (t) => (t.getDate() % 5 === 1 ? t.getDate() : "") };
    return { period: "month", slots: make(12, (i) => new Date(y, i, 1)), label: (t) => ["sty", "lut", "mar", "kwi", "maj", "cze", "lip", "sie", "wrz", "paź", "lis", "gru"][t.getMonth()] };
  }

  async _load() {
    const [, used, made] = CATEGORIES[this._cat];
    const ids = [this._ids[used], this._ids[made]];
    const key = `${this._cat}-${this._period}`;
    const cached = this._stats[key];
    if (!ids[0] || !ids[1] || cached?.busy || (cached && Date.now() - cached.at < 300000)) return;
    this._stats[key] = { ...cached, busy: true };
    const { period, slots } = this._range();
    let entry;
    try {
      const data = await this._hass.callWS({
        type: "recorder/statistics_during_period",
        start_time: slots[0].toISOString(),
        statistic_ids: ids,
        period,
        types: ["change"],
      });
      const id = (t) => (period === "hour" ? t.getTime() : t.toDateString());
      const values = ids.map((statId) => {
        const found = new Map((data[statId] || []).map((r) => [id(new Date(r.start)), r.change || 0]));
        return slots.map((t) => Math.max(0, found.get(id(t)) || 0));
      });
      entry = { at: Date.now(), used: values[0], made: values[1] };
    } catch (err) {
      entry = { at: Date.now(), error: err.message || String(err) };
    }
    this._stats[key] = entry;
    this._render();
  }

  _statsView() {
    const [title, used, made] = CATEGORIES[this._cat];
    const data = this._stats[`${this._cat}-${this._period}`];
    const buttons = Object.entries(PERIODS).map(([k, v]) => `<button data-period="${k}" class="${k === this._period ? "on" : ""}">${v}</button>`).join("");
    let body;
    if (!this._ids[used] || !this._ids[made]) body = `<div class="note">Encje energii dla tej kategorii są wyłączone.</div>`;
    else if (data?.error) body = `<div class="note">Nie udało się pobrać statystyk: ${esc(data.error)}</div>`;
    else if (!data?.used) body = `<div class="note">Wczytuję…</div>`;
    else body = this._chart(data);
    return `<div class="switch"><button data-cat="-1">‹</button><b>${title}</b><button data-cat="1">›</button></div>
      ${body}
      <div class="bar">${buttons}</div>`;
  }

  _chart(data) {
    const { slots, label } = this._range();
    const sum = (a) => a.reduce((x, y) => x + y, 0);
    const u = sum(data.used), p = sum(data.made);
    const max = Math.max(1, ...data.made, ...data.used);
    const step = 300 / slots.length, w = Math.min(14, step * 0.6), H = 170;
    const bar = (x, v, color) => v > 0 ? `<rect x="${x}" y="${H - (v / max) * 150}" width="${w}" height="${(v / max) * 150}" rx="${Math.min(w / 2, 6)}" fill="${color}"/>` : "";
    const bars = slots.map((t, i) => {
      const x = 32 + i * step + (step - w) / 2;
      return `<g><title>${num(data.used[i])} / ${num(data.made[i])} kWh</title>${bar(x, data.made[i], "#80bcff")}${bar(x, data.used[i], "#1672d8")}</g>
        <text x="${x + w / 2}" y="${H + 16}" text-anchor="middle">${label(t)}</text>`;
    }).join("");
    const axis = [0.25, 0.5, 0.75, 1].map((f) => `<text x="28" y="${H - f * 150 + 4}" text-anchor="end">${num(max * f, max < 10 ? 1 : 0)}</text>`).join("");
    return `<div class="chips"><div class="chip">COP<b>${u ? num(p / u, 2) : "—"}</b></div>
      <div class="chip"><span class="dot"></span>Użyto<b>${num(u)} kWh</b></div>
      <div class="chip"><span class="dot p"></span>Wyprodukowano<b>${num(p)} kWh</b></div></div>
      <svg viewBox="0 0 336 192">${axis}${bars}</svg>`;
  }

  _curve() {
    const points = CURVE.map((t, i) => [i, this._state(`curve_${t < 0 ? "m" : "p"}${Math.abs(t)}`)]).filter((p) => p[1] !== null).map(([i, v]) => [i, Number(v)]);
    if (!points.length) return `<div class="note">Brak danych o krzywej.</div>`;
    const values = points.map((p) => p[1]);
    const min = Math.min(...values), span = Math.max(1, Math.max(...values) - min);
    const x = (i) => 20 + i * 37, y = (v) => 150 - ((v - min) / span) * 120;
    return `<svg viewBox="0 0 336 190">
      ${CURVE.map((t, i) => `<line x1="${x(i)}" x2="${x(i)}" y1="10" y2="170" stroke="#3a5a8c" stroke-dasharray="8 6"/><text x="${x(i)}" y="185" text-anchor="middle">${t}</text>`).join("")}
      <polyline fill="none" stroke="#1672d8" stroke-width="2" points="${points.map(([i, v]) => `${x(i)},${y(v)}`).join(" ")}"/>
      ${points.map(([i, v]) => `<circle cx="${x(i)}" cy="${y(v)}" r="4" fill="#1672d8"/><text class="v" x="${x(i) + 2}" y="${y(v) - 8}">${Math.round(v * 10) / 10}</text>`).join("")}
    </svg>`;
  }

  _other() {
    const text = (key, unit = "") => (this._state(key) === null ? "—" : this._state(key) + unit);
    const eco = this._state("eco") === null ? "—" : this._on("eco") ? "Włączony" : "Wyłączony";
    const day = this._state("disinfection_day");
    const disinfection = day === null ? "—" : day === "---" ? "Wyłączona" : `${day}, ${text("disinfection_hour")}:00`;
    return `<div class="rows">${this._row("Tryb ECO", "eco", eco)}
      ${this._row("Źródło ciepła", "heat_type_mode", text("heat_type_mode"))}
      ${this._row("Tryb ciepłej wody", "domestic_hot_water_mode", text("domestic_hot_water_mode"))}
      ${this._row("Czas dezynfekcji", "disinfection_day", disinfection)}</div>`;
  }

  _render() {
    if (!this._hass) return;
    const body = Object.keys(this._ids).length ? this._main() : `<div class="note">Nie znaleziono encji integracji Iglu Aleut.</div>`;
    this.shadowRoot.innerHTML = `<style>${CSS}</style><ha-card>${body}</ha-card>`;
  }

  _call(key, value) {
    const entity_id = this._ids[key];
    if (!entity_id) return;
    const [domain, service, field] = key === "set_mode" ? ["select", "select_option", "option"] : ["number", "set_value", "value"];
    this._hass.callService(domain, service, { entity_id, [field]: value });
  }

  _change(e) {
    const key = e.target.dataset.select;
    if (key) this._call(key, e.target.value);
  }

  _click(e) {
    const summary = e.target.closest("summary");
    if (summary) {
      // stan sekcji trzymamy sami, bo każde odświeżenie rysuje kartę od nowa
      e.preventDefault();
      const key = summary.parentElement.dataset.section;
      this._open.has(key) ? this._open.delete(key) : this._open.add(key);
      this._render();
      if (this._open.has("stats")) this._load();
      return;
    }
    const el = e.target.closest("[data-period],[data-cat],[data-set],[data-pick],[data-more]");
    if (!el) return;
    const { period, cat, set, value, pick, more } = el.dataset;
    if (more) {
      const entityId = this._ids[more];
      if (entityId) this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId }, bubbles: true, composed: true }));
      return;
    }
    if (set) {
      this._call(set, Number(value));
      this._picking = null;
    }
    if (pick) this._picking = this._picking === pick ? null : pick;
    if (period) this._period = period;
    if (cat) this._cat = (this._cat + Number(cat) + CATEGORIES.length) % CATEGORIES.length;
    this._render();
    if (this._open.has("stats")) this._load();
  }
}

customElements.define("iglu-aleut-card", IgluAleutCard);
window.customCards = window.customCards || [];
window.customCards.push({ type: "iglu-aleut-card", name: "Iglu Aleut", description: "Pompa ciepła: odczyty, nastawy, krzywa, statystyki" });

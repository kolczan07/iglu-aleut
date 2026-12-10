/* Karta Lovelace dla integracji Iglu Aleut (tylko odczyt). */
const TABS = { home: ["mdi:home", "Dom"], stats: ["mdi:chart-bar", "Statystyki"], settings: ["mdi:cog", "Ustawienia"] };
const PERIODS = { day: "Dzień", week: "Tydzień", month: "Miesiąc", year: "Rok" };
const CATEGORIES = [
  ["Ogrzewanie domu", "electricity_heating", "energy_heating"],
  ["Ciepła woda", "electricity_hot_water", "energy_hot_water"],
  ["Chłodzenie", "electricity_cooling", "energy_cooling"],
];
const CURVE = [-20, -15, -10, -5, 0, 5, 10, 15, 20];

const CSS = `
:host{display:block}
ha-card{display:block;background:linear-gradient(#0d2e57,#08111f);color:#fff;padding:12px;overflow:hidden}
.box{background:#022658;border:1px solid #05397c;border-radius:20px;margin-bottom:10px;overflow:hidden}
.head{display:flex;align-items:center;gap:12px;padding:14px 16px;font-size:17px}
.badge{width:44px;height:44px;border-radius:50%;background:#e3eefc;color:#1672d8;display:flex;align-items:center;justify-content:center}
.two{display:grid;grid-template-columns:1fr 1fr;border-top:1px solid #05397c;border-bottom:1px solid #05397c}
.tile{padding:20px 16px;cursor:pointer}.tile+.tile{border-left:1px solid #05397c}
.tile ha-icon{color:#1672d8;--mdc-icon-size:36px}
.big{font-size:34px;margin:14px 0 2px;white-space:nowrap}
.rows{padding:12px 16px}.row{display:flex;justify-content:space-between;gap:12px;padding:5px 0;cursor:pointer}
.row b{font-weight:500;text-align:right}
button{font:inherit;color:inherit;background:#022658;border:1px solid #05397c;border-radius:14px;padding:9px 4px;cursor:pointer}
button.on{background:#1672d8;border-color:#1672d8}
.bar{display:flex;gap:6px;margin-bottom:10px}.bar button{flex:1;min-width:0}
.nav{display:flex;margin:0 -12px -12px;border-top:1px solid #1d3355;background:#031632}
.nav button{flex:1;background:none;border:0;border-radius:0;opacity:.55;font-size:12px}
.nav button.on{opacity:1;background:none}.nav ha-icon{display:block;margin:auto}
.switch{display:flex;align-items:center;justify-content:space-between}.switch button{border:0;background:none;font-size:22px;padding:6px 16px}
.chips{display:grid;grid-template-columns:1fr 1.4fr 1.8fr;gap:8px;padding:0 12px 8px}
.chip{background:#044492;border-radius:10px;padding:8px 10px;font-size:13px}.chip b{display:block;font-size:17px}
.dot{display:inline-block;width:9px;height:9px;border-radius:50%;background:#1672d8;margin-right:5px}.dot.p{background:#80bcff}
svg{display:block;width:100%;height:auto}svg text{fill:#c8d6ea;font-size:11px}svg text.v{fill:#3b93f0;font-weight:700;font-size:12px}
summary{padding:16px;cursor:pointer;font-size:17px;text-transform:uppercase}
.body{padding:0 16px 12px}.note{opacity:.7;font-size:13px;padding:8px 16px 14px;text-align:center}
`;

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const num = (v, d = 1) => (v == null || isNaN(v) ? "—" : Number(v).toFixed(d));

class IgluAleutCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._tab = "home";
    this._period = "week";
    this._cat = 0;
    this._open = new Set(["curve"]);
    this._stats = {};
    this.shadowRoot.addEventListener("click", (e) => this._click(e));
  }

  setConfig(config) {
    if (config.view && config.view !== "all" && !TABS[config.view]) throw new Error("view: all, home, stats lub settings");
    this._config = config;
    if (config.view && config.view !== "all") this._tab = config.view;
    this._sig = null;
  }

  getCardSize() { return 8; }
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
    if (this._tab === "stats") this._load();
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
    if (this._on("compressor_on")) return this._on("hot_water_valve_start") ? "Grzeje wodę" : "Pracuje";
    return this._on("ready_ok") ? "Gotowy do pracy" : "Czeka";
  }

  _row(label, key, value) {
    return `<div class="row" data-more="${key}"><span>${label}</span><b>${esc(value)}</b></div>`;
  }

  _home() {
    const tile = (key, icon, label) => `<div class="tile" data-more="${key}"><ha-icon icon="${icon}"></ha-icon>
      <div class="big">${num(this._state(key))} °C</div><div>${label}</div></div>`;
    return `<div class="box"><div class="head"><div class="badge"><ha-icon icon="mdi:heat-pump"></ha-icon></div>
      <div><b>POMPA CIEPŁA</b> ${esc(this._config.name || "")}</div></div>
      <div class="two">${tile("indoor_t", "mdi:home-outline", "Temperatura ogólna")}${tile("boiler_t", "mdi:water-outline", "Temperatura wody")}</div>
      <div class="rows">
        ${this._row("COP", "cop", num(this._state("cop"), 2))}
        ${this._row("Używając", "power_electricity", num(this._state("power_electricity"), 2) + " kW")}
        ${this._row("Produkując", "power_heating", num(this._state("power_heating"), 2) + " kW")}
        ${this._row("Temperatura zewnętrzna", "outdoor_t", num(this._state("outdoor_t")) + " °C")}
        ${this._row("Zasilanie / powrót", "water_out_t", num(this._state("water_out_t")) + " / " + num(this._state("water_in_t")) + " °C")}
        ${this._row("Status", "ready_ok", this._status())}
      </div></div>`;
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
    return `<div class="box switch"><button data-cat="-1">‹</button><b>${title}</b><button data-cat="1">›</button></div>
      <div class="box"><div class="head" style="justify-content:center">POMPA CIEPŁA&nbsp;<b>${esc(this._config.name || "")}</b></div>${body}</div>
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

  _settings() {
    const section = (key, title, body) => `<details class="box" data-section="${key}" ${this._open.has(key) ? "open" : ""}><summary>${title}</summary>${body}</details>`;
    const text = (key, unit = "") => (this._state(key) === null ? "—" : this._state(key) + unit);
    const eco = this._state("eco") === null ? "—" : this._on("eco") ? "Włączony" : "Wyłączony";
    const day = this._state("disinfection_day");
    const disinfection = day === null ? "—" : day === "---" ? "Wyłączona" : `${day}, ${text("disinfection_hour")}:00`;
    return section("curve", "Krzywa grzewcza", this._curve())
      + section("mode", "Tryb pracy", `<div class="body">${this._row("Tryb ECO", "eco", eco)}${this._row("Źródło ciepła", "heat_type_mode", text("heat_type_mode"))}</div>`)
      + section("season", "Kontrola sezonowa", `<div class="body">${this._row("Tryb ogrzewania", "mode", text("mode"))}</div>`)
      + section("water", "Sterowanie ciepłą wodą", `<div class="body">
          ${this._row("Tryb ciepłej wody", "domestic_hot_water_mode", text("domestic_hot_water_mode"))}
          ${this._row("Normalna temperatura", "hot_water_sp", num(this._state("hot_water_sp"), 0) + " °C")}
          ${this._row("Czas dezynfekcji", "disinfection_day", disinfection)}</div>`)
      + `<div class="note">Tylko podgląd, ustawienia zmienisz w aplikacji lub na sterowniku.</div>`;
  }

  _render() {
    if (!this._hass) return;
    const nav = !this._config.view || this._config.view === "all";
    let body;
    if (!Object.keys(this._ids).length) body = `<div class="note">Nie znaleziono encji integracji Iglu Aleut.</div>`;
    else body = { home: () => this._home(), stats: () => this._statsView(), settings: () => this._settings() }[this._tab]();
    this.shadowRoot.innerHTML = `<style>${CSS}</style><ha-card>${body}${nav ? `<div class="nav">${Object.entries(TABS).map(([k, [icon, label]]) =>
      `<button data-tab="${k}" class="${k === this._tab ? "on" : ""}"><ha-icon icon="${icon}"></ha-icon>${label}</button>`).join("")}</div>` : ""}</ha-card>`;
  }

  _click(e) {
    const summary = e.target.closest("summary");
    if (summary) {
      // stan sekcji trzymamy sami, bo każde odświeżenie rysuje kartę od nowa
      e.preventDefault();
      const key = summary.parentElement.dataset.section;
      this._open.has(key) ? this._open.delete(key) : this._open.add(key);
      return this._render();
    }
    const el = e.target.closest("[data-tab],[data-period],[data-cat],[data-more]");
    if (!el) return;
    const { tab, period, cat, more } = el.dataset;
    if (more) {
      const entityId = this._ids[more];
      if (entityId) this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId }, bubbles: true, composed: true }));
      return;
    }
    if (tab) this._tab = tab;
    if (period) this._period = period;
    if (cat) this._cat = (this._cat + Number(cat) + CATEGORIES.length) % CATEGORIES.length;
    this._render();
    if (this._tab === "stats") this._load();
  }
}

customElements.define("iglu-aleut-card", IgluAleutCard);
window.customCards = window.customCards || [];
window.customCards.push({ type: "iglu-aleut-card", name: "Iglu Aleut", description: "Pompa ciepła: dom, statystyki, ustawienia" });

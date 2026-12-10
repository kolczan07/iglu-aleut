/*
 * Karta Lovelace dołączona do integracji Iglu Aleut.
 * Układ i style bez zmian względem karty iglu-pump-card; dane i zapis idą przez encje integracji.
 */
// Wartości to klucze encji integracji. W YAML karty można je zastąpić pełnym ID encji.
const DEFAULTS = {
  name: "",
  indoor: "indoor_t",
  water: "boiler_t",
  water_label: "Temperatura wody",
  outdoor: "outdoor_t",
  cop: "cop",
  power_used: "power_electricity",
  power_produced: "power_heating",
  reset_button: "reset_alarms",
  setpoints: [
    { label: "Temperatura w domu", icon: "home", read: "indoor_sp", write: "set_indoor_sp", step: 0.5, min: 18, max: 25 },
    { label: "Temperatura wody", icon: "drop", read: "hot_water_sp", write: "set_hot_water_sp", step: 0.5, min: 35, max: 65 },
  ],
  selects: [{ entity: "set_mode", label: "Kontrola sezonowa" }],
  details: [
    { entity: "buffer_t", label: "Bufor" },
    { entity: "boiler_t", label: "CWU (boiler)" },
    { entity: "outdoor_t", label: "Zewnętrzna" },
    { entity: "glycol_out_t", label: "Dolne źródło — zasilanie" },
    { entity: "glycol_in_t", label: "Dolne źródło — powrót" },
    { entity: "indoor_sp", label: "Nastawa salon" },
    { entity: "hot_water_sp", label: "Nastawa CWU" },
    { entity: "power_electricity", label: "Pobór mocy" },
    { entity: "power_heating", label: "Moc grzewcza" },
    { entity: "sw_version", label: "Wersja oprogramowania" },
  ],
};

const ICON = {
  pump: "M4 6h16a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zm8 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6zm6 0h-2v1.5h2zm0 3h-2v1.5h2z",
  home: "M12 3 3 10.5V20a1 1 0 0 0 1 1h5v-6h6v6h5a1 1 0 0 0 1-1v-9.5z",
  drop: "M12 2.5c-3.6 4.4-6 7.6-6 10.6a6 6 0 0 0 12 0c0-3-2.4-6.2-6-10.6z",
  alert: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm-1 5h2v7h-2zm0 9h2v2h-2z",
  chev: "M7.4 9.6 12 14.2l4.6-4.6L18 11l-6 6-6-6z",
  refresh: "M17.65 6.35A7.96 7.96 0 0 0 12 4a8 8 0 1 0 7.73 10h-2.08A6 6 0 1 1 12 6c1.66 0 3.14.69 4.22 1.78L13 11h7V4z",
};
const svg = (d, cls = "") => `<svg class="${cls}" viewBox="0 0 24 24"><path d="${d}"/></svg>`;

class IgluAleutCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._open = { set: false, state: false };
    this._sig = "";
    this._showErr = false;
  }

  setConfig(config) {
    this._c = { ...DEFAULTS, ...config };
    this._sig = "";
    this._registry = null;
    if (this._h) this._render();
  }

  set hass(h) {
    this._h = h;
    this._render();
  }

  getCardSize() { return 6; }
  static getStubConfig() { return {}; }

  // Klucz encji integracji -> ID encji (działa też po zmianie nazwy).
  _resolve(id) {
    if (!id || !this._h || id.includes(".")) return id;
    if (this._registry !== this._h.entities) {
      this._registry = this._h.entities;
      this._ids = {};
      for (const e of Object.values(this._h.entities || {})) {
        if (e.platform !== "iglu_aleut" || !e.translation_key) continue;
        if (this._c.device_id && e.device_id !== this._c.device_id) continue;
        this._ids[e.translation_key] ??= e.entity_id;
      }
    }
    return this._ids?.[id] || id;
  }
  _st(id) { return id && this._h ? this._h.states[this._resolve(id)] : undefined; }
  _has(id) { return !!this._st(id); }
  _more(id) { return id && this._has(id) ? ` data-more="${this._resolve(id)}"` : ""; }
  // Wartość nastawy do pokazania: świeżo zapisana, dopóki odczyt z pompy jej nie potwierdzi (maks. 90 s).
  _spShown(i) {
    const p = this._c.setpoints[i];
    const real = this._num(p.read);
    const pend = this._pend && this._pend[i];
    if (pend) {
      if (Date.now() > pend.until || (real !== null && Math.abs(real - pend.val) < 0.05)) delete this._pend[i];
      else return { v: pend.val, pending: true };
    }
    return { v: real, pending: false };
  }
  // Wszystkie wartości do wyboru na jednym bębnie, np. 18.0, 18.5 ... 25.0.
  _vals(p) {
    const st = p.step || 0.5, out = [];
    for (let v = p.min; v <= p.max + 1e-9; v += st) out.push(Math.round(v * 10) / 10);
    return out;
  }
  _num(id) {
    const s = this._st(id);
    if (!s) return null;
    const n = parseFloat(s.state);
    return Number.isFinite(n) ? n : null;
  }
  _fmt(n, d = 1, unit = "") {
    return n === null || n === undefined ? "—" : n.toFixed(d) + (unit ? " " + unit : "");
  }
  _display(id) {
    const s = this._st(id);
    if (!s) return "—";
    if (["unavailable", "unknown"].includes(s.state)) return "—";
    const u = s.attributes.unit_of_measurement || "";
    const n = parseFloat(s.state);
    if (id === "sw_version" && Number.isFinite(n)) return n.toFixed(1);
    if (Number.isFinite(n)) return (Number.isInteger(n) && !u ? String(n) : n.toFixed(1)) + (u ? " " + u : "");
    return s.state;
  }

  _on(key) { return this._st(key)?.state === "on"; }

  _status() {
    const s = this._st("hot_water_rq")?.state;
    if (s !== "on" && s !== "off") return "Offline";
    if (this._on("hot_water_rq")) return "Przygotowanie ciepłej wody";
    if (this._on("heating_rq")) return "Ogrzewanie";
    if (this._on("cooling_rq")) return "Chłodzenie";
    if (this._on("heater_rq")) return "Grzałka";
    return "W gotowości";
  }

  _faults() {
    const list = (this._st("active_alarms")?.attributes.alarmy || [])
      .map((t) => t.replace(/ \[[^\]]*\]$/, "").replace(": ", " --- "));
    return { list, alarm: this._on("alarm"), warning: this._on("warning") };
  }

  _render(force) {
    if (!this._c || !this._h) return;
    if (this._sheet && !force) return; // nie przebudowujemy karty, gdy otwarte jest okno wyboru
    const c = this._c;
    const used = this._num(c.power_used);
    const cop = this._num(c.cop);
    let prod = this._num(c.power_produced);
    if (prod === null && used !== null && cop !== null) prod = used * cop;
    const fl = this._faults();
    const status = this._status();

    // Podpis stanu: nie przebudowujemy DOM, gdy nic się nie zmieniło (zachowuje animacje i klik).
    const sig = JSON.stringify([
      this._num(c.indoor), this._num(c.water), this._num(c.outdoor), cop, used, prod, status,
      fl, this._open, this._showErr,
      c.setpoints.map((p, i) => [this._st(p.read)?.state, this._spShown(i).pending]),
      c.selects.map((p) => this._st(p.entity)?.state),
      c.details.map((p) => this._st(p.entity)?.state),
    ]);
    if (!force && sig === this._sig) return;
    this._sig = sig;

    const bad = fl.list.length > 0 || fl.alarm || fl.warning;
    const out = this._num(c.outdoor);

    const setRows = c.setpoints.map((p, i) => {
      const { v, pending } = this._spShown(i);
      return `<div class="tile ${pending ? "pend" : ""}" data-pick="${i}">
        <span class="tv">${v !== null ? v.toFixed(1) + " °C" : "—"}</span>
        ${svg(ICON[p.icon] || ICON.home, "ti")}
        <span class="tl">${p.label}</span>
        <span class="tb">${pending ? "ZAPISANO…" : "WYBIERZ"}</span></div>`;
    }).join("");

    let sheet = "";
    if (this._sheet) {
      const p = c.setpoints[this._sheet.i];
      sheet = `<div class="back" data-act="close"></div>
        <div class="sheet">
          <div class="sh"><b>${p.label}</b><button class="x" data-act="close">✕</button></div>
          <div class="wheels">
            <div class="band"></div>
            <div class="wheel" data-w="v">${this._vals(p).map((n) => `<div class="it">${n.toFixed(1)}</div>`).join("")}</div>
            <div class="unit">°C</div>
          </div>
          <button class="save" data-act="save">Zapisz</button>
        </div>`;
    }

    const selRows = c.selects.map((p, i) => {
      const ent = this._st(p.entity);
      const names = ent?.attributes.options || [];
      const cur = ent && names.includes(ent.state) ? ent.state : null;
      const opts = names.map((o) => `<option ${o === cur ? "selected" : ""}>${o}</option>`).join("");
      return `<div class="row"><span>${p.label}</span><select data-sel="${i}">${cur ? "" : "<option selected>—</option>"}${opts}</select></div>`;
    }).join("");

    const detRows = c.details.filter((p) => this._has(p.entity)).map(
      (p) => `<div class="row tap"${this._more(p.entity)}><span>${p.label}</span><b>${this._display(p.entity)}</b></div>`).join("");

    this.shadowRoot.innerHTML = `
<style>
  :host { display:block; }
  .wrap { font-family: var(--paper-font-body1_-_font-family, Roboto, sans-serif); color: var(--primary-text-color); }
  .top { display:flex; align-items:center; justify-content:space-between; margin:0 4px 10px; }
  .chip { background: var(--card-background-color, #fff); border-radius: 22px; padding: 6px 14px; font-size: 13px;
          box-shadow: var(--ha-card-box-shadow, 0 1px 3px rgba(0,0,0,.15)); text-align:center; line-height:1.15; }
  .chip small { display:block; letter-spacing: 2px; color: var(--secondary-text-color); font-size: 11px; }
  .chip b { font-size: 17px; }
  .chip svg { width:16px; height:16px; fill:currentColor; vertical-align:middle; margin-right:6px; }
  .card { background: var(--card-background-color, #fff); border-radius: 28px; overflow:hidden;
          border: 1px solid var(--divider-color, #e0e0e0); }
  .head { display:flex; align-items:center; gap:14px; padding: 14px 16px; }
  .ico { width:48px; height:48px; border-radius:50%; background: color-mix(in srgb, var(--primary-color) 14%, transparent);
         display:flex; align-items:center; justify-content:center; flex:none; }
  .ico svg { width:26px; height:26px; fill: var(--primary-color); }
  .title { flex:1; font-size: 19px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .title b { font-weight: 700; }
  .alert { width:40px; height:40px; border-radius:50%; border:0; cursor:pointer; flex:none;
           background: var(--secondary-background-color, #eee); display:flex; align-items:center; justify-content:center; }
  .alert svg { width:24px; height:24px; fill: var(--secondary-text-color); }
  .alert.bad { background: color-mix(in srgb, var(--error-color, #db4437) 16%, transparent); }
  .alert.bad svg { fill: var(--error-color, #db4437); }
  .hr { height:1px; margin:0 18px; background: color-mix(in srgb, var(--primary-text-color, #888) 22%, transparent); }
  .grid { display:flex; }
  .cell { flex:1; padding: 18px; position:relative; }
  .cell + .cell::before { content:""; position:absolute; left:0; top:16px; bottom:16px; width:1px; background: color-mix(in srgb, var(--primary-text-color, #888) 22%, transparent); }
  .cell svg { width:38px; height:38px; fill:none; stroke: var(--primary-color); stroke-width:1.6; }
  .cell svg path { fill: none; }
  .val { font-size: 34px; font-weight: 500; margin-top: 14px; }
  .lbl { font-size: 15px; }
  .stats { display:flex; gap:10px; padding: 14px 16px; }
  .stats div { flex:1; font-size:14px; }
  .stats b { display:block; font-size:18px; font-weight:500; margin-top:2px; }
  .sec { display:flex; justify-content:space-between; align-items:center; padding: 20px 4px 8px; cursor:pointer;
         font-size: 22px; letter-spacing: .5px; text-transform: uppercase; }
  .sec svg { width:28px; height:28px; fill: var(--secondary-text-color); transition: transform .2s; }
  .sec.open svg { transform: rotate(180deg); }
  .body { background: var(--card-background-color, #fff); border-radius: 20px; border:1px solid var(--divider-color,#e0e0e0); padding: 4px 16px; }
  .row { display:flex; justify-content:space-between; align-items:center; padding: 11px 0; font-size:15px; }
  .row + .row { border-top: 1px solid color-mix(in srgb, var(--primary-text-color, #888) 22%, transparent); }
  .step { display:flex; align-items:center; gap:12px; }
  .step button { width:34px; height:34px; border-radius:50%; border:0; font-size:20px; cursor:pointer;
                 background: var(--secondary-background-color, #eee); color: var(--primary-text-color); }
  .tile { display:flex; align-items:center; gap:12px; padding:18px 18px; margin:10px 0; border-radius:22px; cursor:pointer;
          background: var(--card-background-color, #fff); border:1px solid color-mix(in srgb, var(--primary-text-color, #888) 22%, transparent); }
  .tile:active { background: color-mix(in srgb, var(--primary-color) 22%, transparent); }
  .tap[data-more] { cursor:pointer; }
  .tap[data-more]:active { opacity:.7; }
  .tv { font-size:24px; font-weight:600; }
  .tile.pend .tv { opacity:.65; }
  .ti { width:22px; height:22px; fill:none; stroke: var(--primary-text-color); stroke-width:1.6; opacity:.8; }
  .ti path { fill:none; }
  .tl { flex:1; font-size:18px; }
  .tb { font-size:14px; letter-spacing:1.5px; color: var(--secondary-text-color); }
  .back { position:fixed; inset:0; background: rgba(0,0,0,.55); z-index:9; }
  .sheet { position:fixed; left:0; right:0; bottom:0; z-index:10; padding:20px 22px 26px;
           background: var(--card-background-color, #fff); border-radius:28px 28px 0 0; }
  .sh { display:flex; justify-content:space-between; align-items:center; font-size:24px; margin-bottom:6px; }
  .x { width:44px; height:44px; border-radius:50%; border:1px solid var(--primary-color); background:transparent;
       color: var(--primary-text-color); font-size:18px; cursor:pointer; }
  .wheels { position:relative; display:flex; justify-content:center; gap:36px; height:220px; }
  .band { position:absolute; left:0; right:0; top:88px; height:44px; pointer-events:none;
          border-top:1px solid var(--primary-color); border-bottom:1px solid var(--primary-color); }
  .wheel { width:120px; height:220px; overflow-y:auto; scroll-snap-type:y mandatory; padding:88px 0; box-sizing:border-box;
           scrollbar-width:none; text-align:center; font-size:28px;
           -webkit-mask-image: linear-gradient(transparent, #000 35%, #000 65%, transparent);
           mask-image: linear-gradient(transparent, #000 35%, #000 65%, transparent); }
  .wheel::-webkit-scrollbar { display:none; }
  .it { height:44px; line-height:44px; scroll-snap-align:center; }
  .unit { align-self:center; font-size:28px; margin-left:10px; }
  .save { width:100%; margin-top:14px; padding:14px; border:0; border-radius:26px; font-size:17px; cursor:pointer;
          background: var(--primary-color); color:#fff; }
  select { font-size:15px; padding:6px 8px; border-radius:10px; border:1px solid var(--divider-color,#ccc);
           background: var(--card-background-color); color: var(--primary-text-color); }
  .err { padding: 12px 16px; margin-top:10px; border-radius:16px; font-size:14px;
         background: color-mix(in srgb, var(--error-color, #db4437) 12%, transparent); }
  .err button { margin-top:8px; padding:8px 14px; border:0; border-radius:18px; cursor:pointer;
                background: var(--error-color, #db4437); color:#fff; font-size:14px; }
</style>
<div class="wrap">
  <div class="top">
    <div class="chip tap"${this._more(c.outdoor)}><b>${this._fmt(out, 1, "°C")}</b><small>OUT</small></div>
  </div>
  <div class="card">
    <div class="head">
      <div class="ico">${svg(ICON.pump)}</div>
      <div class="title"><b>POMPA CIEPŁA</b> ${c.name}</div>
      <button class="alert ${bad ? "bad" : ""}" data-act="err">${svg(ICON.alert)}</button>
    </div>
    <div class="hr"></div>
    <div class="grid">
      <div class="cell tap"${this._more(c.indoor)}>
        <svg viewBox="0 0 24 24"><path d="${ICON.home}"/></svg>
        <div class="val">${this._fmt(this._num(c.indoor), 1, "°C")}</div>
        <div class="lbl">Temperatura ogólna</div>
      </div>
      <div class="cell tap"${this._more(c.water)}>
        <svg viewBox="0 0 24 24"><path d="${ICON.drop}"/></svg>
        <div class="val">${this._fmt(this._num(c.water), 1, "°C")}</div>
        <div class="lbl">${c.water_label}</div>
      </div>
    </div>
    <div class="hr"></div>
    <div class="stats">
      <div class="tap"${this._more(c.cop)}>COP<b>${this._fmt(cop, 2)}</b></div>
      <div class="tap"${this._more(c.power_used)}>Używając<b>${this._fmt(used, 2, "kW")}</b></div>
      <div class="tap"${this._more(c.power_produced)}>Produkując<b>${this._fmt(prod, 2, "kW")}</b></div>
      <div>Status<b>${status}</b></div>
    </div>
  </div>
  ${this._showErr || bad ? `<div class="err">${
    bad
      ? (fl.alarm ? "<b>ALARM</b><br>" : fl.warning ? "<b>Ostrzeżenie</b><br>" : "") + (fl.list.length ? fl.list.join("<br>") : "")
      : "Brak aktywnych komunikatów."
  }${bad ? `<br><button data-act="reset">Resetuj</button>` : ""}</div>` : ""}
  <div class="sec ${this._open.set ? "open" : ""}" data-sec="set">Punkt ustawienia ${svg(ICON.chev)}</div>
  ${this._open.set ? `${setRows}<div class="body">${selRows}</div>` : ""}
  <div class="sec ${this._open.state ? "open" : ""}" data-sec="state">Stan urządzenia ${svg(ICON.chev)}</div>
  ${this._open.state ? `<div class="body">${detRows}</div>` : ""}
  ${sheet}
</div>`;

    this._bind();
  }

  _bind() {
    const r = this.shadowRoot;
    r.querySelectorAll("[data-more]").forEach((el) => el.addEventListener("click", () => {
      this.dispatchEvent(new CustomEvent("hass-more-info", {
        bubbles: true, composed: true, detail: { entityId: el.dataset.more },
      }));
    }));
    r.querySelectorAll("[data-sec]").forEach((el) => el.addEventListener("click", () => {
      const k = el.dataset.sec;
      this._open = { ...this._open, [k]: !this._open[k] };
      this._sig = "";
      this._render();
    }));
    r.querySelectorAll("[data-act]").forEach((el) => el.addEventListener("click", () => {
      const a = el.dataset.act;
      if (a === "err") { this._showErr = !this._showErr; this._sig = ""; this._render(); }
      else if (a === "reset") {
        this._h.callService("button", "press", { entity_id: this._resolve(this._c.reset_button) });
      } else if (a === "close") {
        this._sheet = null; this._sig = ""; this._render(true);
      } else if (a === "save") {
        const sh = this._sheet, p = this._c.setpoints[sh.i];
        const val = Math.min(p.max, Math.max(p.min, sh.val));
        this._h.callService("number", "set_value", { entity_id: this._resolve(p.write), value: val });
        this._pend = this._pend || {};
        this._pend[sh.i] = { val, until: Date.now() + 90000 };
        setTimeout(() => { this._sig = ""; this._render(true); }, 91000);
        this._sheet = null; this._sig = ""; this._render(true);
      }
    }));
    r.querySelectorAll("[data-pick]").forEach((el) => el.addEventListener("click", () => {
      const i = +el.dataset.pick, p = this._c.setpoints[i];
      const v = this._spShown(i).v;
      const cur = v === null ? p.min : Math.min(p.max, Math.max(p.min, v));
      const vals = this._vals(p);
      const val = vals.reduce((best, x) => (Math.abs(x - cur) < Math.abs(best - cur) ? x : best), vals[0]);
      this._sheet = { i, val };
      this._render(true);
    }));
    if (this._sheet) {
      const sh = this._sheet, p = this._c.setpoints[sh.i];
      const H = 44, vals = this._vals(p);
      const wv = r.querySelector('[data-w="v"]');
      requestAnimationFrame(() => { wv.scrollTop = Math.max(0, vals.indexOf(sh.val)) * H; });
      let t;
      wv.addEventListener("scroll", () => {
        clearTimeout(t);
        t = setTimeout(() => { sh.val = vals[Math.max(0, Math.min(vals.length - 1, Math.round(wv.scrollTop / H)))]; }, 80);
      });
    }
    r.querySelectorAll("[data-sel]").forEach((el) => el.addEventListener("change", () => {
      const p = this._c.selects[+el.dataset.sel];
      this._h.callService("select", "select_option", { entity_id: this._resolve(p.entity), option: el.value });
    }));
  }
}

customElements.define("iglu-aleut-card", IgluAleutCard);
window.customCards = window.customCards || [];
window.customCards.push({
  type: "iglu-aleut-card",
  name: "Iglu Aleut",
  description: "Karta pompy ciepła Iglu Aleut",
});

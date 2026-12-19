// Rakovnicko: mapa zajímavých míst a okruhy od informačního centra.
import { t, z, nastavJazyk, aktualniJazyk, delka, cas, stopaz, prelozStranku } from "./i18n.js";
import { UROVNE, RYCHLOST, naplanuj, geometrie, usek } from "./planovac.js";

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const POHYB = () => !matchMedia("(prefers-reduced-motion: reduce)").matches;
const POCITAC = matchMedia("(min-width: 900px)");
const STYL = "https://tiles.openfreemap.org/styles/positron";
const STRED_MESTA = [13.7318, 50.1042];
const HRANICE = [[13.15, 49.8], [14.35, 50.45]];

const stav = {
  data: null,
  mista: [],
  podleId: new Map(),
  trasy: {},
  oblast: "mesto",
  filtr: null,
  vybrane: null,
  zalozka: "mista",
  pohled: "hlavni",
  navrat: "hlavni",
  rezim: "pesky",
  uroven: 2,
  seminko: 0,
  videne: new Set(),
  okruh: null,
  krok: null,
  poloha: null,
  sledovani: null,
};

let mapa;
const znacky = new Map();
let znackaJa = null;
let znackaStart = null;
let znackaMesto = null;
const panel = $("#panel");
const audio = $("#audio");

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// ---------- start ----------

async function spust() {
  const ulozeny = localStorage.getItem("rakovnicko-jazyk");
  nastavJazyk(ulozeny || ((navigator.language || "").toLowerCase().startsWith("cs") ? "cs" : "en"));
  prelozStranku();
  oznacJazyk();

  const [mista, pesky, kolo] = await Promise.all(
    ["data/mista.json", "data/trasy-pesky.json", "data/trasy-kolo.json"].map((u) => fetch(u).then((r) => r.json()))
  );
  stav.data = mista;
  stav.mista = mista.mista;
  stav.mista.forEach((m) => stav.podleId.set(m.id, m));
  stav.podleId.set("start", { ...mista.start, oblast: "mesto" });
  stav.trasy = { pesky, kolo };
  for (const [rezim, tr] of Object.entries(stav.trasy)) {
    tr.index = new Map(tr.uzly.map((id, i) => [id, i]));
    tr.uzly.forEach((id, i) => {
      const m = stav.podleId.get(id);
      if (m && i > 0) m.odStartu = { rezim, metry: tr.d[0][i] };
    });
  }

  zalozMapu();
  zalozPanel();
  zalozOvladani();
  vykresliOblasti();
  vykresliFiltry();
  vykresliSeznam();
  vykresliUrovne();

  const id = decodeURIComponent(location.hash.slice(1));
  if (stav.podleId.has(id)) otevriMisto(id, { bezHistorie: true });

  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }

  // Kdo už polohu dřív povolil, uvidí vzdálenosti od sebe hned, bez dalšího klepnutí.
  navigator.permissions?.query({ name: "geolocation" })
    .then((p) => { if (p.state === "granted" && stav.sledovani == null) prepniPolohu({ tise: true }); })
    .catch(() => {});
}

// ---------- mapa ----------

function zalozMapu() {
  mapa = new maplibregl.Map({
    container: "mapa",
    style: STYL,
    center: STRED_MESTA,
    zoom: 15.3,
    minZoom: 9,
    maxZoom: 18.5,
    maxBounds: HRANICE,
    attributionControl: false,
    dragRotate: false,
    pitchWithRotate: false,
    touchPitch: false,
  });
  mapa.touchZoomRotate.disableRotation();
  mapa.keyboard.disableRotation();
  mapa.addControl(new maplibregl.AttributionControl({ compact: true }), "top-right");
  mapa.setPadding(okraje());
  mapa.on("load", () => {
    upravStyl();
    pridejVrstvyTrasy();
  });
  mapa.on("zoom", aktualizujOddaleni);
  mapa.on("moveend", rozmistiZnacky);
  mapa.on("click", () => {
    if (stav.pohled === "detail" && !POCITAC.matches) nastavPanel("mini");
  });

  pridejZnacky();
  aktualizujOddaleni();
}

function okraje(poloha = panel.dataset.poloha) {
  if (POCITAC.matches) return { top: 40, bottom: 40, left: 412 + 40, right: 60 };
  // Při panelu přes celou obrazovku počítáme s polovičním, aby cíl byl vidět po jeho stažení.
  const spodek = vyskaPanelu(poloha === "cely" ? "pul" : poloha);
  return { top: 80, bottom: Math.min(spodek + 16, innerHeight - 160), left: 28, right: 28 };
}

function upravStyl() {
  const nastav = (vrstva, vlastnost, hodnota) => {
    if (!mapa.getLayer(vrstva)) return;
    try { mapa.setPaintProperty(vrstva, vlastnost, hodnota); } catch { /* jiný styl */ }
  };
  nastav("background", "background-color", "#f1f2ee");
  nastav("water", "fill-color", "#cadce5");
  nastav("waterway", "line-color", "#b7cfdc");
  nastav("park", "fill-color", "#dfe9d5");
  nastav("landcover_wood", "fill-color", "#d9e4cf");
  nastav("landuse_residential", "fill-color", "#eaece6");
  nastav("building", "fill-color", "#e0e1da");
}

function prazdne() {
  return { type: "FeatureCollection", features: [] };
}

function pridejVrstvyTrasy() {
  const prvniPopisek = mapa.getStyle().layers.find((l) => l.type === "symbol")?.id;
  const cara = { "line-join": "round", "line-cap": "round" };
  mapa.addSource("okruh", { type: "geojson", data: prazdne() });
  mapa.addSource("usek", { type: "geojson", data: prazdne() });
  mapa.addLayer({ id: "okruh-obrys", type: "line", source: "okruh", layout: cara,
    paint: { "line-color": "#ffffff", "line-width": ["interpolate", ["linear"], ["zoom"], 10, 4, 16, 10] } }, prvniPopisek);
  mapa.addLayer({ id: "okruh", type: "line", source: "okruh", layout: cara,
    paint: { "line-color": "#b5362a", "line-width": ["interpolate", ["linear"], ["zoom"], 10, 2, 16, 5] } }, prvniPopisek);
  mapa.addLayer({ id: "usek", type: "line", source: "usek", layout: cara,
    paint: { "line-color": "#2546a8", "line-width": ["interpolate", ["linear"], ["zoom"], 10, 3, 16, 7] } }, prvniPopisek);
  ukazTrasuNaMape({ priblizit: false });
}

// MapLibre dává obalu značky roli tlačítka; tlačítko je ale až uvnitř, tak ji ubereme.
function pripevni(prvek, lnglat) {
  const marker = new maplibregl.Marker({ element: prvek, anchor: "center" }).setLngLat(lnglat).addTo(mapa);
  for (const a of ["role", "aria-label", "tabindex"]) prvek.removeAttribute(a);
  return marker;
}

function vytvorZnacku({ barva, ikona, nazev, trida = "" }) {
  const obal = document.createElement("div");
  obal.className = "znacka-obal";
  const tl = document.createElement("button");
  tl.type = "button";
  tl.className = `znacka ${trida}`;
  tl.style.setProperty("--k", barva);
  tl.innerHTML = `<svg aria-hidden="true"><use href="#${ikona}"/></svg><span class="jmeno"></span>`;
  obal.append(tl);
  nastavJmenoZnacky(tl, nazev);
  return { obal, tl };
}

function nastavJmenoZnacky(tl, nazev) {
  tl.setAttribute("aria-label", nazev);
  tl.querySelector(".jmeno").textContent = nazev;
}

function ikonaMista(m) {
  return `i-${m.kat}`;
}

function pridejZnacky() {
  const s = stav.data.start;
  const start = vytvorZnacku({ barva: "#18202e", ikona: "i-start", nazev: t("infocentrum"), trida: "znacka-start" });
  start.tl.addEventListener("click", (e) => {
    e.stopPropagation();
    otevriMisto("start");
  });
  start.obal.classList.add("start-obal");
  pripevni(start.obal, [s.lon, s.lat]);
  znackaStart = { ...start, lnglat: [s.lon, s.lat], vaha: 4 };

  for (const m of stav.mista) {
    const kat = stav.data.kategorie[m.kat];
    const zn = vytvorZnacku({ barva: kat.barva, ikona: ikonaMista(m), nazev: z(m.nazev) });
    zn.obal.dataset.oblast = m.oblast;
    zn.tl.addEventListener("click", (e) => {
      e.stopPropagation();
      otevriMisto(m.id);
    });
    const marker = pripevni(zn.obal, [m.lon, m.lat]);
    znacky.set(m.id, { ...zn, marker, lnglat: [m.lon, m.lat], vaha: m.vaha, oblast: m.oblast });
  }

  const obal = document.createElement("div");
  obal.className = "znacka-mesto-obal";
  obal.innerHTML = `<button class="znacka-mesto" type="button"><svg viewBox="0 0 64 64" aria-hidden="true"><use href="#brana"/></svg>Rakovník <span></span></button>`;
  obal.querySelector("span").textContent = stav.mista.filter((m) => m.oblast === "mesto").length;
  obal.querySelector("button").addEventListener("click", (e) => {
    e.stopPropagation();
    zvolOblast("mesto");
  });
  znackaMesto = pripevni(obal, STRED_MESTA);
}

function aktualizujOddaleni() {
  $("#mapa").classList.toggle("oddaleno", mapa.getZoom() < 12.6);
}

// Kde se značky překrývají, méně důležité se zmenší na tečku.
function rozmistiZnacky() {
  if (!mapa) return;
  const oddaleno = mapa.getZoom() < 12.6;
  const sTrasou = trasaViditelna();
  $("#mapa").classList.toggle("s-trasou", sTrasou);
  const kandidati = [];
  const pridej = (zn, id, priorita) => kandidati.push({ zn, p: mapa.project(zn.lnglat), priorita, id, naTrase: zn.obal.classList.contains("na-trase") });
  if (!oddaleno || sTrasou) pridej(znackaStart, "start", 900);
  for (const [id, zn] of znacky) {
    if (oddaleno && zn.oblast === "mesto") continue;
    let priorita = zn.vaha * 10;
    if (id === stav.vybrane) priorita += 1000;
    if (zn.obal.classList.contains("na-trase")) priorita += 200;
    if (zn.obal.classList.contains("ztlumena")) priorita -= 100;
    pridej(zn, id, priorita);
  }
  kandidati.sort((a, b) => b.priorita - a.priorita);
  const volne = [];
  for (const k of kandidati) {
    const kolize = volne.some((u) => {
      const mez = u.naTrase && k.naTrase ? 23 : 31;
      return Math.abs(u.p.x - k.p.x) < mez && Math.abs(u.p.y - k.p.y) < mez;
    });
    k.zn.obal.classList.toggle("tecka", kolize && k.id !== "start");
    if (!kolize) volne.push(k);
  }
}

function aktualizujZnacky() {
  const trasa = trasaViditelna();
  const poradi = new Map();
  if (trasa) stav.okruh.ids.slice(1, -1).forEach((id, i) => poradi.set(id, i + 1));
  for (const [id, zn] of znacky) {
    const m = stav.podleId.get(id);
    const naTrase = poradi.has(id);
    zn.obal.classList.toggle("na-trase", naTrase);
    if (naTrase) {
      zn.obal.dataset.poradi = "";
      zn.tl.dataset.cislo = poradi.get(id);
    } else {
      delete zn.obal.dataset.poradi;
      delete zn.tl.dataset.cislo;
    }
    const ztlumit = trasa ? !naTrase : Boolean(stav.filtr && m.kat !== stav.filtr);
    zn.obal.classList.toggle("ztlumena", ztlumit);
    zn.obal.classList.toggle("vybrana", id === stav.vybrane);
  }
  rozmistiZnacky();
}

function trasaViditelna() {
  return Boolean(stav.okruh) && (stav.krok != null || stav.zalozka === "okruhy");
}

function letNa(m, { zoom } = {}) {
  const cil = zoom ?? Math.max(mapa.getZoom(), m.oblast === "mesto" ? 16.6 : 13);
  mapa.flyTo({ center: [m.lon, m.lat], zoom: cil, padding: okraje(), duration: POHYB() ? 900 : 0, essential: false });
}

function prizpusobMape(souradnice, { maxZoom = 17 } = {}) {
  if (!souradnice.length) return;
  const b = new maplibregl.LngLatBounds(souradnice[0], souradnice[0]);
  souradnice.forEach((c) => b.extend(c));
  // Okraje panelu má mapa nastavené trvale (setPadding), fitBounds k nim přičítá jen rezervu.
  srovnejOkraje({ hned: true });
  mapa.fitBounds(b, { padding: 36, maxZoom, duration: POHYB() ? 900 : 0 });
}

// ---------- panel ----------

function vyskaPanelu(poloha) {
  if (POCITAC.matches) return 0;
  const horni = Math.max(10, parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--horni")) || 10);
  return { mini: 150, pul: Math.round(innerHeight * 0.46), cely: innerHeight - horni - 66 }[poloha] ?? Math.round(innerHeight * 0.46);
}

// Mapa počítá střed s ohledem na panel. Při změně panelu se okraje plynule posunou.
function srovnejOkraje({ hned = false } = {}) {
  if (!mapa) return;
  const nove = okraje(), stare = mapa.getPadding();
  if (!["top", "bottom", "left", "right"].some((k) => Math.abs(nove[k] - (stare[k] ?? 0)) > 1)) return;
  if (hned) mapa.setPadding(nove);
  else mapa.easeTo({ padding: nove, duration: POHYB() ? 280 : 0 });
}

function nastavPanel(poloha) {
  panel.dataset.poloha = poloha;
  document.documentElement.dataset.panel = poloha;
  document.documentElement.style.setProperty("--panel-v", `${vyskaPanelu(poloha)}px`);
  srovnejOkraje();
  const tl = $("#uchyt-tl");
  const velky = poloha === "cely";
  tl.dataset.tLabel = velky ? "zmensitPanel" : "zvetsitPanel";
  tl.setAttribute("aria-label", t(tl.dataset.tLabel));
}

function zalozPanel() {
  nastavPanel(POCITAC.matches ? "cely" : "pul");
  const poradi = ["mini", "pul", "cely"];
  let tah = null;
  let potlacitKlik = false;

  const koren = document.documentElement;
  // Pohyb sledujeme na celém okně: myš při rychlém tahu úchyt hned opustí.
  const zacni = (e) => {
    if (POCITAC.matches || tah || (e.pointerType === "mouse" && e.button !== 0)) return;
    tah = { y: e.clientY, v: panel.getBoundingClientRect().height, cas: performance.now(), posun: 0, id: e.pointerId, aktivni: false };
    addEventListener("pointermove", pohni);
    addEventListener("pointerup", skonci);
    addEventListener("pointercancel", skonci);
  };
  const pohni = (e) => {
    if (!tah || e.pointerId !== tah.id) return;
    tah.posun = tah.y - e.clientY;
    if (!tah.aktivni) {
      if (Math.abs(tah.posun) < 6) return;
      tah.aktivni = true;
      koren.classList.add("tahani");
    }
    const v = Math.min(vyskaPanelu("cely"), Math.max(110, tah.v + tah.posun));
    koren.style.setProperty("--panel-v", `${v}px`);
  };
  const skonci = (e) => {
    if (!tah || e.pointerId !== tah.id) return;
    removeEventListener("pointermove", pohni);
    removeEventListener("pointerup", skonci);
    removeEventListener("pointercancel", skonci);
    const byloTahani = tah.aktivni;
    koren.classList.remove("tahani");
    if (byloTahani) {
      potlacitKlik = true;
      setTimeout(() => (potlacitKlik = false), 0);
      const rychlost = tah.posun / Math.max(1, performance.now() - tah.cas);
      const ted = panel.getBoundingClientRect().height;
      let cil;
      if (Math.abs(rychlost) > 0.6) {
        const i = poradi.indexOf(panel.dataset.poloha);
        cil = poradi[Math.max(0, Math.min(2, i + (rychlost > 0 ? 1 : -1)))];
        if (Math.abs(tah.posun) > 260) cil = rychlost > 0 ? "cely" : "mini";
      } else {
        cil = poradi.reduce((a, b) => (Math.abs(vyskaPanelu(b) - ted) < Math.abs(vyskaPanelu(a) - ted) ? b : a));
      }
      nastavPanel(cil);
    }
    tah = null;
  };
  for (const prvek of [$("#uchyt"), $(".zalozky")]) prvek.addEventListener("pointerdown", zacni);
  panel.addEventListener("click", (e) => {
    if (potlacitKlik) { e.preventDefault(); e.stopPropagation(); }
  }, true);
  $("#uchyt-tl").addEventListener("click", () => {
    nastavPanel(panel.dataset.poloha === "cely" ? "pul" : panel.dataset.poloha === "pul" ? "cely" : "pul");
  });

  const zmena = () => nastavPanel(POCITAC.matches ? "cely" : "pul");
  POCITAC.addEventListener("change", zmena);
  addEventListener("resize", () => nastavPanel(panel.dataset.poloha));
}

function ukazPohled(nazev) {
  stav.pohled = nazev;
  for (const p of ["hlavni", "detail", "pruvodce", "info"]) $(`#pohled-${p}`).hidden = p !== nazev;
}

// ---------- ovládání ----------

function zalozOvladani() {
  $$(".jazyky button").forEach((b) => b.addEventListener("click", () => zmenJazyk(b.dataset.jazyk)));
  $(".preskocit").addEventListener("click", (e) => {
    e.preventDefault();
    if (stav.pohled !== "hlavni") zpet();
    prepniZalozku("mista");
    (stav.pohled === "hlavni" ? $("#tab-mista") : panel).focus();
  });
  $("#o-aplikaci").addEventListener("click", otevriInfo);
  $("#poloha").addEventListener("click", prepniPolohu);

  const zalozky = $$('[role="tab"]');
  zalozky.forEach((tab) => {
    tab.addEventListener("click", () => prepniZalozku(tab.id === "tab-okruhy" ? "okruhy" : "mista"));
    tab.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      const dalsi = zalozky[(zalozky.indexOf(tab) + 1) % zalozky.length];
      dalsi.focus();
      dalsi.click();
    });
  });

  $$(".oblasti [data-oblast]").forEach((b) => b.addEventListener("click", () => zvolOblast(b.dataset.oblast)));
  $("#filtry").addEventListener("click", (e) => {
    const b = e.target.closest("[data-kat]");
    if (!b) return;
    stav.filtr = b.dataset.kat || null;
    vykresliFiltry();
    vykresliSeznam();
    aktualizujZnacky();
  });
  $("#seznam").addEventListener("click", (e) => {
    const b = e.target.closest("[data-id]");
    if (b) otevriMisto(b.dataset.id);
  });

  $$(".rezimy [data-rezim]").forEach((b) => b.addEventListener("click", () => {
    stav.rezim = b.dataset.rezim;
    stav.seminko = 0;
    vykresliUrovne();
    spocitejOkruh();
  }));
  $("#urovne").addEventListener("click", (e) => {
    const b = e.target.closest("[data-uroven]");
    if (!b) return;
    stav.uroven = Number(b.dataset.uroven);
    stav.seminko = 0;
    vykresliUrovne();
    spocitejOkruh();
  });
  $("#vysledek").addEventListener("click", (e) => {
    const b = e.target.closest("[data-akce], [data-id]");
    if (!b) return;
    if (b.dataset.akce === "varianta") {
      spocitejOkruh({ varianta: true });
    } else if (b.dataset.akce === "pruvodce") {
      spustPruvodce();
    } else if (b.dataset.id) {
      otevriMisto(b.dataset.id);
    }
  });

  for (const id of ["pohled-detail", "pohled-pruvodce", "pohled-info"]) {
    $(`#${id}`).addEventListener("click", obsluhaAkci);
  }

  audio.addEventListener("timeupdate", aktualizujPrehravac);
  audio.addEventListener("play", aktualizujPrehravac);
  audio.addEventListener("pause", aktualizujPrehravac);
  audio.addEventListener("ended", () => { audio.currentTime = 0; aktualizujPrehravac(); });

  addEventListener("keydown", (e) => {
    if (e.key === "Escape" && (stav.pohled === "detail" || stav.pohled === "info")) zpet();
  });
  addEventListener("popstate", () => {
    const id = decodeURIComponent(location.hash.slice(1));
    if (stav.podleId.has(id)) otevriMisto(id, { bezHistorie: true });
    else if (stav.pohled === "detail" || stav.pohled === "info") zavriPohled();
  });
}

function obsluhaAkci(e) {
  const b = e.target.closest("[data-akce]");
  if (!b) return;
  const akce = b.dataset.akce;
  if (akce === "zpet") zpet();
  else if (akce === "prehrat") prehraj(b.dataset.id);
  else if (akce === "na-mape") {
    const m = stav.podleId.get(stav.vybrane);
    if (!POCITAC.matches) nastavPanel("mini");
    letNa(m, { zoom: m.oblast === "mesto" ? 17.2 : 14 });
  } else if (akce === "detail") otevriMisto(b.dataset.id, { zPruvodce: true });
  else if (akce === "dalsi") posunKrok(1);
  else if (akce === "predchozi") posunKrok(-1);
  else if (akce === "ukoncit") ukonciPruvodce();
}

function prepniZalozku(nazev) {
  stav.zalozka = nazev;
  $("#tab-mista").setAttribute("aria-selected", nazev === "mista");
  $("#tab-okruhy").setAttribute("aria-selected", nazev === "okruhy");
  $("#tab-mista").tabIndex = nazev === "mista" ? 0 : -1;
  $("#tab-okruhy").tabIndex = nazev === "okruhy" ? 0 : -1;
  $("#karta-mista").hidden = nazev !== "mista";
  $("#karta-okruhy").hidden = nazev !== "okruhy";
  if (nazev === "okruhy") {
    if (!stav.okruh) spocitejOkruh();
    else ukazTrasuNaMape();
  } else {
    ukazTrasuNaMape();
  }
}

function zvolOblast(oblast) {
  stav.oblast = oblast;
  vykresliOblasti();
  vykresliFiltry();
  vykresliSeznam();
  aktualizujZnacky();
  if (stav.zalozka !== "mista") prepniZalozku("mista");
  if (stav.pohled !== "hlavni") zavriPohled();
  if (oblast === "mesto") {
    mapa.flyTo({ center: STRED_MESTA, zoom: 15.3, padding: okraje(), duration: POHYB() ? 900 : 0 });
  } else {
    prizpusobMape(stav.mista.filter((m) => m.oblast === "okoli").map((m) => [m.lon, m.lat]), { maxZoom: 11 });
  }
}

// ---------- seznam míst ----------

function vykresliOblasti() {
  $$(".oblasti [data-oblast]").forEach((b) => {
    b.setAttribute("aria-checked", b.dataset.oblast === stav.oblast);
    b.querySelector(".pocet").textContent = stav.mista.filter((m) => m.oblast === b.dataset.oblast).length;
  });
}

function vykresliFiltry() {
  const pritomne = new Set(stav.mista.filter((m) => m.oblast === stav.oblast).map((m) => m.kat));
  if (stav.filtr && !pritomne.has(stav.filtr)) stav.filtr = null;
  const tlacitka = [`<button class="chip" type="button" data-kat="" aria-pressed="${!stav.filtr}">${esc(t("vse"))}</button>`];
  for (const [id, kat] of Object.entries(stav.data.kategorie)) {
    if (!pritomne.has(id)) continue;
    tlacitka.push(`<button class="chip" type="button" data-kat="${id}" aria-pressed="${stav.filtr === id}"><i class="dlazdicka" style="--k:${kat.barva}"></i>${esc(z(kat))}</button>`);
  }
  $("#filtry").innerHTML = tlacitka.join("");
}

function vzdalenostOdMe(m) {
  if (!stav.poloha) return null;
  const [lon, lat] = stav.poloha;
  const r = Math.PI / 180;
  const x = (m.lon - lon) * r * Math.cos(((m.lat + lat) / 2) * r);
  const y = (m.lat - lat) * r;
  return Math.sqrt(x * x + y * y) * 6371000;
}

function blizko() {
  if (!stav.poloha) return false;
  return vzdalenostOdMe(stav.data.start) < 30000;
}

function poradiVzdalenosti(m) {
  if (stav.poloha) return vzdalenostOdMe(m);
  return odStartu(m)?.metry ?? 0;
}

// Vzdálenost od infocentra: z tabulky tras, a kde chybí, odhad vzdušnou čarou s přirážkou na zatáčky.
function odStartu(m) {
  if (m.odStartu) return m.odStartu;
  const s = stav.data.start, r = Math.PI / 180;
  const x = (m.lon - s.lon) * r * Math.cos(((m.lat + s.lat) / 2) * r), y = (m.lat - s.lat) * r;
  const metry = Math.sqrt(x * x + y * y) * 6371000 * 1.3;
  return { rezim: m.oblast === "mesto" ? "pesky" : "kolo", metry };
}

function textVzdalenosti(m, dlouhy = false) {
  if (stav.poloha) {
    const d = delka(vzdalenostOdMe(m));
    return dlouhy ? t("odVasDelka", d) : d;
  }
  const o = odStartu(m);
  const d = delka(o.metry);
  return dlouhy ? t("odStartu", d, o.rezim === "kolo") : d;
}

function vykresliSeznam() {
  const vyber = stav.mista
    .filter((m) => m.oblast === stav.oblast && (!stav.filtr || m.kat === stav.filtr))
    .sort((a, b) => (a.poradi ?? 999) - (b.poradi ?? 999) || poradiVzdalenosti(a) - poradiVzdalenosti(b));
  if (!vyber.length) {
    $("#seznam").innerHTML = `<li class="prazdno">${esc(t("nicNenalezeno"))}</li>`;
    return;
  }
  $("#seznam").innerHTML = vyber.map((m) => {
    const kat = stav.data.kategorie[m.kat];
    const zvuk = m.audio ? `<svg role="img" aria-label="${esc(t("maZvuk"))}"><title>${esc(t("maZvuk"))}</title><use href="#i-sluchatka"/></svg>` : "";
    return `<li><button class="polozka" type="button" data-id="${m.id}">
      <img src="${nahledMista(m)}" alt="" width="64" height="64" loading="lazy" decoding="async">
      <span><span class="polozka-nazev">${esc(z(m.nazev))}</span>
      <span class="polozka-meta"><i class="dlazdicka" style="--k:${kat.barva}"></i>${esc(z(kat))}${zvuk}</span></span>
      <span class="polozka-vzdal">${esc(textVzdalenosti(m))}</span>
    </button></li>`;
  }).join("");
}

// ---------- detail místa ----------

function otevriMisto(id, { bezHistorie = false, zPruvodce = false } = {}) {
  const m = stav.podleId.get(id);
  if (!m) return;
  if (stav.pohled === "hlavni" || stav.pohled === "pruvodce") stav.navrat = stav.pohled;
  if (zPruvodce) stav.navrat = "pruvodce";
  stav.vybrane = id;
  vykresliDetail(m);
  ukazPohled("detail");
  aktualizujZnacky();
  if (!POCITAC.matches && panel.dataset.poloha === "mini") nastavPanel("pul");
  letNa(m);
  if (!bezHistorie && decodeURIComponent(location.hash.slice(1)) !== id) {
    history.pushState({ misto: id }, "", `#${id}`);
  }
  requestAnimationFrame(() => $("#detail-nazev")?.focus({ preventScroll: true }));
}

function navigaceUrl(m) {
  const rezim = m.oblast === "mesto" ? "walking" : "bicycling";
  return `https://www.google.com/maps/dir/?api=1&destination=${m.lat},${m.lon}&travelmode=${rezim}`;
}

// Náhled v seznamu ukazuje stejnou fotku jako detail místa.
function nahledMista(m) {
  return m.kdysi ? `media/kdysi/${m.kdysi.soubor}-dnes-s.webp` : `media/foto/${m.foto.soubor}-s.webp`;
}

function nazevZdroje(url) {
  const host = new URL(url).hostname;
  if (host.includes("infocentrum-rakovnik")) return "Infocentrum Rakovník";
  if (host.includes("pamatkovykatalog")) return aktualniJazyk() === "cs" ? "Památkový katalog NPÚ" : "NPÚ heritage catalogue";
  if (host.includes("wikipedia")) return aktualniJazyk() === "cs" ? "Wikipedie" : "Wikipedia";
  return host.replace(/^www\./, "");
}

function prehravacHtml(m) {
  const a = m.audio?.cs;
  if (!a) return "";
  const popis = aktualniJazyk() === "cs" ? t("poslechnout") : t("poslechnoutCesky");
  return `<button class="prehravac" type="button" data-akce="prehrat" data-id="${m.id}" aria-pressed="false">
      <span class="kolo"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.2v13.6L19 12z"/></svg></span>
      <span><span class="prehravac-popis"><span>${esc(popis)}</span><span class="prehravac-cas" data-delka="${a.delka}">${stopaz(a.delka)}</span></span>
      <span class="prehravac-prubeh"><i></i></span></span>
    </button>${aktualniJazyk() === "cs" ? "" : `<p class="poznamka">${esc(t("zvukJenCesky"))}</p>`}`;
}

function vykresliStart(m) {
  const f = m.foto;
  $("#pohled-detail").innerHTML = `<article class="posuvnik" aria-labelledby="detail-nazev">
    ${f ? `<div class="detail-foto">
      <img src="media/foto/${f.soubor}.webp" alt="${esc(z(m.nazev))}" decoding="async">
      ${zpetHtml()}
    </div>` : ""}
    <div class="detail-telo">
      ${f ? "" : `<button class="tlacitko maly" type="button" data-akce="zpet"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5 8 12l6.5 6.5"/></svg>${esc(t("zpet"))}</button>`}
      <h2 id="detail-nazev" tabindex="-1">${esc(z(m.nazev))}</h2>
      <ul class="stitky"><li class="stitek">${esc(m.adresa)}</li></ul>
      <p class="detail-text">${esc(z(m.text))}</p>
      <div class="detail-akce">
        <a class="tlacitko hlavni" href="${navigaceUrl(m)}" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11.5 20 4l-7.5 16-1.8-6.7z"/></svg>${esc(t("navigovat"))}</a>
        <button class="tlacitko" type="button" data-akce="na-mape">${esc(t("naMape"))}</button>
      </div>
      ${f ? `<p class="zdroj">${esc(t("foto"))}: ${kreditFotky(f)}.</p>` : ""}
    </div>
  </article>`;
}

function vykresliDetail(m) {
  if (m.id === "start") return vykresliStart(m);
  const kat = stav.data.kategorie[m.kat];
  const f = m.foto;
  const zdroje = m.zdroje.map((u) => `<a href="${u}" target="_blank" rel="noopener">${esc(nazevZdroje(u))}</a>`).join(", ");
  $("#pohled-detail").innerHTML = `<article class="posuvnik" aria-labelledby="detail-nazev">
    ${m.kdysi ? srovnaniHtml(m) : `<div class="detail-foto">
      <img src="media/foto/${f.soubor}.webp" alt="${esc(z(m.nazev))}" decoding="async">
      ${zpetHtml()}
    </div>`}
    <div class="detail-telo">
      <h2 id="detail-nazev" tabindex="-1">${esc(z(m.nazev))}</h2>
      <ul class="stitky">
        <li class="stitek"><i class="dlazdicka" style="--k:${kat.barva}"></i>${esc(z(kat))}</li>
        <li class="stitek">${esc(textVzdalenosti(m, true))}</li>
      </ul>
      ${prehravacHtml(m)}
      <p class="detail-text">${esc(z(m.text))}</p>
      <div class="detail-akce">
        <a class="tlacitko hlavni" href="${navigaceUrl(m)}" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11.5 20 4l-7.5 16-1.8-6.7z"/></svg>${esc(t("navigovat"))}</a>
        <button class="tlacitko" type="button" data-akce="na-mape">${esc(t("naMape"))}</button>
      </div>
      <p class="zdroj">${m.kdysi ? kreditySrovnani(m.kdysi) : `${esc(t("foto"))}: ${kreditFotky(f)}.`} ${esc(t("zdroje"))}: ${zdroje}.</p>
    </div>
  </article>`;
  if (m.kdysi) zalozSrovnani($("#pohled-detail .srovnani"));
  aktualizujPrehravac();
}

// ---------- kdysi a dnes ----------

function zpetHtml() {
  return `<button class="kulate vlevo" type="button" data-akce="zpet" aria-label="${esc(t("zpet"))}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5 8 12l6.5 6.5"/></svg></button>`;
}

function licenceHtml(f) {
  if (!f.licence) return "";
  return f.licenceUrl ? `<a href="${f.licenceUrl}" target="_blank" rel="noopener">${esc(f.licence)}</a>` : esc(f.licence);
}

function odkazAutora(f) {
  return f.zdroj ? `<a href="${f.zdroj}" target="_blank" rel="noopener">${esc(f.autor)}</a>` : esc(f.autor);
}

function zCommons(f) {
  return f.zdroj && f.zdroj.includes("wikimedia.org") ? "Wikimedia Commons" : "";
}

function kreditFotky(f) {
  return [odkazAutora(f), licenceHtml(f), zCommons(f)].filter(Boolean).join(", ");
}

function kreditySrovnani(k) {
  const stary = [odkazAutora(k.stary), k.stary.rok, licenceHtml(k.stary)].filter(Boolean).join(", ");
  const dnes = [odkazAutora(k.dnes), k.dnes.rok, licenceHtml(k.dnes), zCommons(k.dnes)].filter(Boolean).join(", ");
  return `${esc(t("historickySnimek"))}: ${stary}. ${esc(t("dnesniSnimek"))}: ${dnes}.`;
}

function srovnaniHtml(m) {
  const k = m.kdysi;
  // Snímek se ukazuje celý, v přesném poměru stran. Výšku hlídá CSS.
  const pomer = k.w / k.h;
  const nazev = esc(z(m.nazev));
  return `<figure class="srovnani-obal">
    <div class="detail-foto srovnani" style="--ar:${pomer.toFixed(4)};--p:50%">
      <img class="sr-dnes" src="media/kdysi/${k.soubor}-dnes.webp" alt="${nazev}, ${esc(t("dnes").toLowerCase())}" decoding="async" draggable="false">
      <img class="sr-kdysi" src="media/kdysi/${k.soubor}-kdysi.webp" alt="${nazev}, ${esc(z(k.obdobi))}" decoding="async" draggable="false">
      <div class="sr-cara" aria-hidden="true"></div>
      <div class="sr-jezdec" role="slider" tabindex="0" aria-label="${esc(t("srovnani"))}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50" aria-valuetext="${esc(t("srovnaniHodnota", 50))}">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l-6 6 6 6M15 6l6 6-6 6"/></svg>
      </div>
      ${zpetHtml()}
    </div>
    <figcaption class="sr-obdobi"><strong>${esc(t("historickySnimek"))}:</strong> ${esc(z(k.obdobi))}</figcaption>
  </figure>`;
}

function zalozSrovnani(sr) {
  if (!sr) return;
  const jezdec = sr.querySelector(".sr-jezdec");
  const klidne = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let p = 50, animace = 0, tah = null;
  const nastav = (v) => {
    p = Math.max(0, Math.min(100, v));
    sr.style.setProperty("--p", `${p}%`);
    const r = Math.round(p);
    jezdec.setAttribute("aria-valuenow", r);
    jezdec.setAttribute("aria-valuetext", t("srovnaniHodnota", r));
  };
  const jed = (cil, ms = 300) => {
    cancelAnimationFrame(animace);
    if (klidne) return nastav(cil);
    const od = p, t0 = performance.now();
    const krok = (ted) => {
      const k = Math.min(1, (ted - t0) / ms), e = k < 0.5 ? 2 * k * k : 1 - ((2 - 2 * k) ** 2) / 2;
      nastav(od + (cil - od) * e);
      if (k < 1) animace = requestAnimationFrame(krok);
    };
    animace = requestAnimationFrame(krok);
  };
  const zX = (x) => { const r = sr.getBoundingClientRect(); return ((x - r.left) / r.width) * 100; };
  sr.addEventListener("pointerdown", (e) => {
    if (e.target.closest("button") || (e.pointerType === "mouse" && e.button !== 0)) return;
    cancelAnimationFrame(animace);
    tah = { id: e.pointerId, x: e.clientX, y: e.clientY, aktivni: e.pointerType !== "touch" };
    if (tah.aktivni) { sr.setPointerCapture(e.pointerId); nastav(zX(e.clientX)); }
  });
  sr.addEventListener("pointermove", (e) => {
    if (!tah || tah.id !== e.pointerId) return;
    if (!tah.aktivni) {
      // Na dotyku rozhodne směr: vodorovně posuvník, svisle se stránka posouvá dál.
      const dx = Math.abs(e.clientX - tah.x), dy = Math.abs(e.clientY - tah.y);
      if (dx < 6 && dy < 6) return;
      if (dy > dx) { tah = null; return; }
      tah.aktivni = true;
      sr.setPointerCapture(e.pointerId);
    }
    nastav(zX(e.clientX));
  });
  const konec = (e) => {
    if (!tah || tah.id !== e.pointerId) return;
    if (!tah.aktivni && e.type === "pointerup") jed(zX(e.clientX));
    tah = null;
  };
  sr.addEventListener("pointerup", konec);
  sr.addEventListener("pointercancel", konec);
  jezdec.addEventListener("keydown", (e) => {
    const s = e.shiftKey ? 10 : 2;
    const cil = { ArrowLeft: p - s, ArrowDown: p - s, ArrowRight: p + s, ArrowUp: p + s, PageDown: p - 10, PageUp: p + 10, Home: 0, End: 100 }[e.key];
    if (cil === undefined) return;
    e.preventDefault();
    cancelAnimationFrame(animace);
    nastav(cil);
  });
  nastav(50);
}

// Zpět vede vždy na seznam míst (z průvodce okruhem zpět do průvodce), ne na předchozí místo.
function zpet() {
  zavriPohled();
  if (stav.pohled === "hlavni" && stav.zalozka !== "mista") prepniZalozku("mista");
}

function zavriPohled() {
  stav.vybrane = stav.krok != null ? stav.okruh.ids[Math.min(stav.krok, stav.okruh.ids.length - 2)] : null;
  if (stav.krok != null && stav.navrat === "pruvodce") {
    ukazPohled("pruvodce");
    vykresliPruvodce({ letet: false });
  } else {
    ukazPohled("hlavni");
  }
  aktualizujZnacky();
  if (location.hash) history.replaceState(null, "", location.pathname + location.search);
}

// ---------- zvuk ----------

function prehraj(id) {
  const m = stav.podleId.get(id);
  const soubor = m?.audio?.cs?.soubor;
  if (!soubor) return;
  if (audio.dataset.id !== id) {
    audio.src = soubor;
    audio.dataset.id = id;
  }
  if (audio.paused) audio.play().catch(() => zprava(t("zvukNejde")));
  else audio.pause();
}

function aktualizujPrehravac() {
  const hraje = !audio.paused && !audio.ended;
  $$(".prehravac").forEach((tl) => {
    const tento = tl.dataset.id === audio.dataset.id;
    const aktivni = tento && hraje;
    tl.setAttribute("aria-pressed", aktivni);
    tl.querySelector(".kolo").innerHTML = aktivni
      ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.6v14H7zm6.4 0H17v14h-3.6z"/></svg>'
      : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.2v13.6L19 12z"/></svg>';
    const delkaZvuku = Number(tl.querySelector(".prehravac-cas").dataset.delka);
    const celkem = tento && audio.duration ? audio.duration : delkaZvuku;
    const ted = tento ? audio.currentTime : 0;
    tl.style.setProperty("--p", `${celkem ? (ted / celkem) * 100 : 0}%`);
    tl.querySelector(".prehravac-prubeh i").style.width = `${celkem ? (ted / celkem) * 100 : 0}%`;
    tl.querySelector(".prehravac-cas").textContent = tento && ted > 0 ? `${stopaz(ted)} / ${stopaz(celkem)}` : stopaz(delkaZvuku);
  });
}

// ---------- okruhy ----------

function vykresliUrovne() {
  $$(".rezimy [data-rezim]").forEach((b) => b.setAttribute("aria-checked", b.dataset.rezim === stav.rezim));
  $("#urovne").innerHTML = UROVNE[stav.rezim].map((u) => `<button type="button" role="radio" class="uroven" data-uroven="${u.id}" aria-checked="${u.id === stav.uroven}">
      <b>${esc(t(u.nazev))}</b><span>${esc(z(u.popis))}</span></button>`).join("");
}

function vypocitej(seminko) {
  const tr = stav.trasy[stav.rezim];
  const u = UROVNE[stav.rezim].find((x) => x.id === stav.uroven);
  const vahy = tr.uzly.map((id, i) => (i === 0 ? 0 : stav.podleId.get(id)?.vaha ?? 1));
  return naplanuj({ D: tr.d, vahy, min: u.min, max: u.max, maxZastavek: u.maxZastavek, seminko });
}

// Podpis okruhu = množina zastávek bez ohledu na pořadí a směr.
const podpis = (v) => v.poradi.slice(1, -1).sort((a, b) => a - b).join(",");

// Jiná varianta hledá okruh s jinými zastávkami, než jaké už uživatel viděl.
// Když žádný další není, začne znovu od nejlepšího.
function spocitejOkruh({ varianta = false } = {}) {
  const tr = stav.trasy[stav.rezim];
  let v = null;
  if (varianta) {
    for (let i = 1; i <= 40 && !v; i++) {
      const kandidat = vypocitej(stav.seminko + i);
      if (kandidat && !stav.videne.has(podpis(kandidat))) {
        v = kandidat;
        stav.seminko += i;
      }
    }
  }
  if (!v) {
    stav.videne.clear();
    stav.seminko = 0;
    v = vypocitej(0);
  }
  if (v) stav.videne.add(podpis(v));
  if (!v) {
    stav.okruh = null;
    $("#vysledek").innerHTML = `<p class="prazdno">${esc(t("okruhNejde"))}</p>`;
    ukazTrasuNaMape();
    return;
  }
  const ids = v.poradi.map((i) => tr.uzly[i]);
  const zastavky = ids.slice(1, -1);
  stav.okruh = {
    rezim: stav.rezim,
    poradi: v.poradi,
    ids,
    delka: v.delka,
    pohyb: v.delka / RYCHLOST[stav.rezim],
    prohlidky: zastavky.reduce((s, id) => s + (stav.podleId.get(id)?.zastavka ?? 5), 0),
    souradnice: geometrie(v.poradi, tr.g),
  };
  vykresliVysledek();
  ukazTrasuNaMape();
}

function vykresliVysledek() {
  const o = stav.okruh;
  if (!o) return;
  const tr = stav.trasy[o.rezim];
  const kolo = o.rezim === "kolo";
  const radky = o.ids.map((id, i) => {
    const posledni = i === o.ids.length - 1;
    const useky = i === 0 ? t("start") : `+ ${delka(tr.d[o.poradi[i - 1]][o.poradi[i]])}`;
    if (id === "start") {
      return `<li><button class="zastavka" type="button" data-id="start"><span class="cislo start"><svg aria-hidden="true"><use href="#i-start"/></svg></span>
        <span class="zastavka-nazev">${esc(posledni ? t("navratKInfocentru") : t("infocentrum"))}</span><span class="zastavka-usek">${esc(useky)}</span></button></li>`;
    }
    const m = stav.podleId.get(id);
    return `<li><button class="zastavka" type="button" data-id="${id}"><span class="cislo">${i}</span>
      <span class="zastavka-nazev">${esc(z(m.nazev))}</span><span class="zastavka-usek">${esc(useky)}</span></button></li>`;
  });
  $("#hlaseni").textContent = `${delka(o.delka)}, ${t("zastavek", o.ids.length - 2)}. ${t("souhrnCasu", cas(o.pohyb), cas(o.pohyb + o.prohlidky), kolo)}`;
  $("#vysledek").innerHTML = `
    <div class="souhrn"><span class="km">${esc(delka(o.delka))}</span>
      <span class="cas">${esc(t("souhrnCasu", cas(o.pohyb), cas(o.pohyb + o.prohlidky), kolo))}</span></div>
    <ol class="zastavky" aria-label="${esc(t("zastavek", o.ids.length - 2))}">${radky.join("")}</ol>
    <div class="akce-okruhu">
      <button class="tlacitko" type="button" data-akce="varianta">${esc(t("jinaVarianta"))}</button>
      <button class="tlacitko hlavni" type="button" data-akce="pruvodce">${esc(t("spustitPruvodce"))}</button>
    </div>`;
}

// Čáry kreslíme, až má mapa načtený styl (jinak to udělá událost load);
// přiblížení na okruh funguje i bez něj.
function ukazTrasuNaMape({ priblizit = true } = {}) {
  aktualizujZnacky();
  const vidim = trasaViditelna();
  const zdroj = mapa?.getSource("okruh");
  if (zdroj) {
    zdroj.setData(vidim
      ? { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: stav.okruh.souradnice } }
      : prazdne());
    if (!vidim || stav.krok == null) mapa.getSource("usek").setData(prazdne());
  }
  if (vidim && stav.krok == null && priblizit) prizpusobMape(stav.okruh.souradnice);
}

// ---------- průvodce po okruhu ----------

function spustPruvodce() {
  if (!stav.okruh) return;
  stav.krok = 1;
  stav.navrat = "pruvodce";
  ukazPohled("pruvodce");
  if (!POCITAC.matches) nastavPanel("pul");
  vykresliPruvodce();
}

function posunKrok(o) {
  const n = stav.okruh.ids.length - 2;
  stav.krok = Math.max(1, Math.min(n + 1, stav.krok + o));
  vykresliPruvodce();
}

function ukonciPruvodce() {
  stav.krok = null;
  stav.vybrane = null;
  ukazPohled("hlavni");
  prepniZalozku("okruhy");
  if (audio.dataset.id && !audio.paused) audio.pause();
}

function vykresliPruvodce({ letet = true } = {}) {
  const o = stav.okruh;
  const tr = stav.trasy[o.rezim];
  const n = o.ids.length - 2;
  const k = stav.krok;
  const kolo = o.rezim === "kolo";
  const prubeh = Array.from({ length: n }, (_, i) => `<i class="${i + 1 < k ? "hotovo" : i + 1 === k ? "ted" : ""}"></i>`).join("");
  const a = o.poradi[k - 1], b = o.poradi[k];
  const vzdalenost = delka(tr.d[a][b]);
  const cast = usek(tr.g, a, b);
  mapa.getSource("usek")?.setData({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: cast } });

  let obsah;
  if (k > n) {
    stav.vybrane = null;
    obsah = `<p class="konec">${esc(t("hotovo"))}</p>
      <p class="poznamka">${esc(t("zpetKInfocentru", vzdalenost, kolo))}</p>
      <div class="pruvodce-nav">
        <button class="tlacitko" type="button" data-akce="predchozi">${esc(t("predchozi"))}</button>
        <button class="tlacitko hlavni" type="button" data-akce="ukoncit">${esc(t("ukoncit"))}</button>
      </div>`;
  } else {
    const m = stav.podleId.get(o.ids[k]);
    stav.vybrane = m.id;
    obsah = `<button class="pruvodce-karta" type="button" data-akce="detail" data-id="${m.id}">
        <img src="${nahledMista(m)}" alt="" width="96" height="96">
        <span><span class="pruvodce-nazev">${esc(z(m.nazev))}</span><span class="pruvodce-usek">${esc(t("odPredchozi", vzdalenost, kolo, k === 1))}</span></span>
      </button>
      ${prehravacHtml(m)}
      <p class="detail-text">${esc(z(m.text))}</p>
      <div class="pruvodce-nav">
        <button class="tlacitko" type="button" data-akce="predchozi" ${k === 1 ? "disabled" : ""}>${esc(t("predchozi"))}</button>
        <button class="tlacitko hlavni" type="button" data-akce="dalsi">${esc(k < n ? t("dalsiZastavka") : t("kCili"))}</button>
      </div>`;
  }
  $("#pohled-pruvodce").innerHTML = `<div class="pruvodce">
    <div class="pruvodce-hlava"><span class="pruvodce-krok">${esc(k > n ? t("cil") : t("zastavkaZ", k, n))}</span>
      <button class="odkaz-tl" type="button" data-akce="ukoncit">${esc(t("ukoncit"))}</button></div>
    <div class="prubeh" aria-hidden="true">${prubeh}</div>
    ${obsah}
  </div>`;
  aktualizujZnacky();
  aktualizujPrehravac();
  if (letet && cast.length) prizpusobMape(cast, { maxZoom: kolo ? 14 : 17.4 });
}

// ---------- o aplikaci ----------

function otevriInfo() {
  if (stav.pohled === "hlavni" || stav.pohled === "pruvodce") stav.navrat = stav.pohled;
  vykresliInfo();
  ukazPohled("info");
  if (!POCITAC.matches) nastavPanel("cely");
  if (!history.state?.info) history.pushState({ info: true }, "", "#o-aplikaci");
  requestAnimationFrame(() => $("#info-nazev")?.focus({ preventScroll: true }));
}

function vykresliInfo() {
  const fotky = stav.mista.map((m) => `<li>${esc(z(m.nazev))}: ${kreditFotky(m.foto)}${m.kdysi ? `; ${kreditySrovnani(m.kdysi)}` : ""}</li>`).join("");
  $("#pohled-info").innerHTML = `<div class="posuvnik"><div class="info">
    <button class="tlacitko" type="button" data-akce="zpet"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5 8 12l6.5 6.5"/></svg>${esc(t("zpet"))}</button>
    <h2 id="info-nazev" tabindex="-1">${esc(t("oAplikaciNadpis"))}</h2>
    <p>${esc(t("oAplikaciText"))}</p>
    <p>${esc(t("mapovaData"))} ${esc(t("zvukInfo"))}</p>
    <h3>${esc(t("autoriFotek"))}</h3>
    <ul>${fotky}</ul>
  </div></div>`;
}

// ---------- poloha ----------

function prepniPolohu({ tise = false } = {}) {
  const tl = $("#poloha");
  if (stav.sledovani != null) {
    navigator.geolocation.clearWatch(stav.sledovani);
    stav.sledovani = null;
    stav.poloha = null;
    znackaJa?.remove();
    znackaJa = null;
    tl.setAttribute("aria-pressed", "false");
    vykresliSeznam();
    return;
  }
  if (!("geolocation" in navigator)) return zprava(t("polohaNejde"));
  tl.setAttribute("aria-pressed", "true");
  let prvni = true;
  stav.sledovani = navigator.geolocation.watchPosition(
    (p) => {
      stav.poloha = [p.coords.longitude, p.coords.latitude];
      if (!znackaJa) {
        const el = document.createElement("div");
        el.className = "ja";
        znackaJa = pripevni(el, stav.poloha);
      } else {
        znackaJa.setLngLat(stav.poloha);
      }
      if (prvni) {
        prvni = false;
        if (tise) { /* poloha zapnutá sama při startu, mapa zůstane, kde je */ }
        else if (blizko()) mapa.flyTo({ center: stav.poloha, zoom: Math.max(mapa.getZoom(), 15), padding: okraje(), duration: POHYB() ? 900 : 0 });
        else zprava(t("polohaDaleko"));
      }
      vykresliSeznam();
    },
    () => {
      tl.setAttribute("aria-pressed", "false");
      stav.sledovani = null;
      zprava(t("polohaNejde"));
    },
    { enableHighAccuracy: true, maximumAge: 15000, timeout: 20000 }
  );
}

// ---------- jazyk a drobnosti ----------

function oznacJazyk() {
  $$(".jazyky button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.jazyk === aktualniJazyk()));
}

function zmenJazyk(j) {
  nastavJazyk(j);
  localStorage.setItem("rakovnicko-jazyk", j);
  prelozStranku();
  oznacJazyk();
  nastavPanel(panel.dataset.poloha);
  nastavJmenoZnacky(znackaStart.tl, t("infocentrum"));
  for (const [id, zn] of znacky) nastavJmenoZnacky(zn.tl, z(stav.podleId.get(id).nazev));
  vykresliOblasti();
  vykresliFiltry();
  vykresliSeznam();
  vykresliUrovne();
  if (stav.okruh) vykresliVysledek();
  if (stav.pohled === "detail") vykresliDetail(stav.podleId.get(stav.vybrane));
  if (stav.pohled === "pruvodce") vykresliPruvodce({ letet: false });
  if (stav.pohled === "info") vykresliInfo();
}

let casovacZpravy;
function zprava(text, trvani = 4500) {
  let el = $(".zprava");
  if (!el) {
    el = document.createElement("div");
    el.className = "zprava";
    el.setAttribute("role", "status");
    document.body.append(el);
  }
  el.textContent = text;
  el.hidden = false;
  clearTimeout(casovacZpravy);
  casovacZpravy = setTimeout(() => (el.hidden = true), trvani);
}

spust().catch((chyba) => {
  console.error(chyba);
  zprava(t("nacteniSelhalo"), 15000);
});

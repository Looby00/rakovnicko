// Offline režim. Kód a data: nejdřív síť, při výpadku mezipaměť.
// Fotky, knihovny a písmo: nejdřív mezipaměť. Mapové dlaždice: mezipaměť s horním limitem.
// Zvuk se neukládá: přehrávač posílá dotazy na rozsah (Range) a ty mezipaměť neumí.
// GitHub Pages posílá soubory s platností 10 minut. Kód a data se proto vždy ověřují
// u serveru (cache: no-cache), jinak by se nová verze objevila až po té době.

const VERZE = "rakovnicko-1";
const APLIKACE = `${VERZE}-aplikace`;
const MEDIA = `${VERZE}-media`;
const MAPA = "rakovnicko-mapa";
const LIMIT_DLAZDIC = 1500;

const ZAKLAD = [
  "./",
  "index.html",
  "css/app.css",
  "js/app.js",
  "js/i18n.js",
  "js/planovac.js",
  "data/mista.json",
  "data/trasy-pesky.json",
  "data/trasy-kolo.json",
  "lib/maplibre/maplibre-gl.js",
  "lib/maplibre/maplibre-gl.css",
  "fonts/literata-latin.woff2",
  "fonts/literata-latin-ext.woff2",
  "img/ikona.svg",
  "manifest.webmanifest",
];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(APLIKACE)
      .then((c) => c.addAll(ZAKLAD.map((u) => new Request(u, { cache: "reload" }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((klice) => Promise.all(klice.filter((k) => k !== APLIKACE && k !== MEDIA && k !== MAPA).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function nejdrivSit(pozadavek) {
  const cache = await caches.open(APLIKACE);
  try {
    const odpoved = await fetch(pozadavek.url, { cache: "no-cache" });
    if (odpoved.ok) cache.put(pozadavek, odpoved.clone());
    return odpoved;
  } catch (chyba) {
    const ulozena = await cache.match(pozadavek, { ignoreSearch: true });
    if (ulozena) return ulozena;
    if (pozadavek.mode === "navigate") return cache.match("index.html");
    throw chyba;
  }
}

async function nejdrivCache(pozadavek, nazev) {
  const cache = await caches.open(nazev);
  const ulozena = await cache.match(pozadavek);
  if (ulozena) return ulozena;
  const odpoved = await fetch(pozadavek);
  if (odpoved.ok) cache.put(pozadavek, odpoved.clone());
  return odpoved;
}

let ulozenoOdKontroly = 0;
async function dlazdice(pozadavek) {
  const cache = await caches.open(MAPA);
  const ulozena = await cache.match(pozadavek);
  if (ulozena) return ulozena;
  const odpoved = await fetch(pozadavek);
  if (odpoved.ok) {
    await cache.put(pozadavek, odpoved.clone());
    if (++ulozenoOdKontroly >= 100) {
      ulozenoOdKontroly = 0;
      const klice = await cache.keys();
      for (const k of klice.slice(0, Math.max(0, klice.length - LIMIT_DLAZDIC))) await cache.delete(k);
    }
  }
  return odpoved;
}

self.addEventListener("fetch", (e) => {
  const pozadavek = e.request;
  if (pozadavek.method !== "GET" || pozadavek.headers.has("range")) return;
  const url = new URL(pozadavek.url);

  if (url.origin === location.origin) {
    if (url.pathname.includes("/media/audio/")) return;
    if (/\/(media|lib|fonts|img)\//.test(url.pathname)) {
      e.respondWith(nejdrivCache(pozadavek, MEDIA));
    } else {
      e.respondWith(nejdrivSit(pozadavek));
    }
    return;
  }

  if (url.hostname === "tiles.openfreemap.org") {
    // Styl a popis dlaždic se mění s novou verzí mapy, proto nejdřív síť.
    if (url.pathname.startsWith("/styles/") || /^\/planet\/?$/.test(url.pathname)) {
      e.respondWith(
        fetch(pozadavek)
          .then((odpoved) => {
            if (odpoved.ok) {
              const kopie = odpoved.clone();
              caches.open(MAPA).then((c) => c.put(pozadavek, kopie));
            }
            return odpoved;
          })
          .catch(() => caches.match(pozadavek))
      );
    } else {
      e.respondWith(dlazdice(pozadavek));
    }
  }
});

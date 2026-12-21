// Aplikace je na https://rakovnicko.github.io/. Tento soubor jen odstraní starou offline verzi.
// Maže pouze mezipaměti Rakovnicka, na stejné doméně běží i jiné aplikace.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((klice) => Promise.all(klice.filter((k) => k.startsWith("rakovnicko-")).map((k) => caches.delete(k))))
      .then(() => self.registration.unregister())
  );
});

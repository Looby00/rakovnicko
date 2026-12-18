// Plánovač okruhů. Data tras jsou předpočítaná (skripty/trasy.py):
// {uzly: ["start", id…], d: matice metrů, t: matice sekund, g: {"i-j": zakódovaná čára}}.
// Okruh začíná i končí v uzlu 0 (informační centrum). Hledáme pořadí míst, které má co
// největší součet vah a délku v pásmu [min, max]: vkládání podle poměru váha / prodloužení,
// po každém vložení 2-opt. Varianty vznikají náhodným rozkolísáním vah podle semínka.

export const UROVNE = {
  pesky: [
    { id: 1, min: 600, max: 1400, maxZastavek: 7, nazev: "kratky", popis: { cs: "asi 1 km", en: "about 1 km" } },
    { id: 2, min: 2000, max: 3000, maxZastavek: 12, nazev: "stredni", popis: { cs: "2 až 3 km", en: "2 to 3 km" } },
    { id: 3, min: 3300, max: 6500, maxZastavek: 25, nazev: "dlouhy", popis: { cs: "3 km a víc", en: "3 km or more" } },
  ],
  kolo: [
    { id: 1, min: 12000, max: 22000, maxZastavek: 3, nazev: "kratky", popis: { cs: "15 až 20 km", en: "15 to 20 km" } },
    { id: 2, min: 30000, max: 45000, maxZastavek: 5, nazev: "stredni", popis: { cs: "35 až 45 km", en: "35 to 45 km" } },
    { id: 3, min: 55000, max: 85000, maxZastavek: 8, nazev: "dlouhy", popis: { cs: "60 km a víc", en: "60 km or more" } },
  ],
};

// Rychlost v metrech za minutu: chůze 4,5 km/h, kolo 15 km/h.
export const RYCHLOST = { pesky: 75, kolo: 250 };

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function delkaTrasy(trasa, D) {
  let s = 0;
  for (let k = 0; k < trasa.length - 1; k++) s += D[trasa[k]][trasa[k + 1]];
  return s;
}

// 2-opt pro uzavřený okruh s pevným začátkem a koncem (uzel 0).
function dvaOpt(trasa, D) {
  let zlepseni = true;
  while (zlepseni) {
    zlepseni = false;
    for (let i = 1; i < trasa.length - 2; i++) {
      for (let j = i + 1; j < trasa.length - 1; j++) {
        const a = trasa[i - 1], b = trasa[i], c = trasa[j], d = trasa[j + 1];
        const zmena = D[a][c] + D[b][d] - D[a][b] - D[c][d];
        if (zmena < -0.5) {
          trasa.splice(i, j - i + 1, ...trasa.slice(i, j + 1).reverse());
          zlepseni = true;
        }
      }
    }
  }
  return delkaTrasy(trasa, D);
}

function nejlepsiVlozeni(trasa, volne, D, delka, max, skore) {
  let nej = null;
  for (const p of volne) {
    for (let i = 0; i < trasa.length - 1; i++) {
      const a = trasa[i], b = trasa[i + 1];
      const prid = D[a][p] + D[p][b] - D[a][b];
      if (delka + prid > max) continue;
      const s = skore(p, prid);
      if (!nej || s > nej.s) nej = { p, i, prid, s };
    }
  }
  return nej;
}

/**
 * @param {object} o
 * @param {number[][]} o.D matice vzdáleností (uzel 0 = start)
 * @param {number[]} o.vahy váha každého uzlu (index 0 se nepoužije)
 * @param {number} o.min, o.max pásmo délky v metrech
 * @param {number} o.maxZastavek kolik nejvýš zastávek vybrat podle hodnoty (pak už jen do min)
 * @param {number} o.semínko 0 = nejlepší okruh, další čísla = varianty
 * @returns {{poradi:number[], delka:number}|null}
 */
export function naplanuj({ D, vahy, min, max, maxZastavek = Infinity, seminko = 0 }) {
  const n = D.length;
  const nahoda = mulberry32(seminko * 7919 + 13);
  const w = vahy.map((v, i) => (i === 0 ? 0 : Math.pow(v, 1.6) * (seminko ? 0.45 + nahoda() * 1.1 : 1)));
  const trasa = [0, 0];
  const volne = new Set();
  for (let i = 1; i < n; i++) volne.add(i);
  let delka = 0;
  // Tlumení vzdálenosti: bez něj by vyhrávala místa hned u startu, i když jsou méně zajímavá.
  const tlumeni = max * 0.15;

  // 1. Nejvíc „váhy“ za metr navíc, dokud se vejdeme do max a do počtu zastávek.
  while (trasa.length - 2 < maxZastavek) {
    const v = nejlepsiVlozeni(trasa, volne, D, delka, max, (p, prid) => w[p] / (prid + tlumeni));
    if (!v) break;
    trasa.splice(v.i + 1, 0, v.p);
    volne.delete(v.p);
    delka = dvaOpt(trasa, D);
  }
  // 2. Když je okruh moc krátký, přidáváme nejbližší místa, dokud nedosáhne min.
  while (delka < min) {
    const v = nejlepsiVlozeni(trasa, volne, D, delka, max * 1.15, (p, prid) => -prid);
    if (!v) break;
    trasa.splice(v.i + 1, 0, v.p);
    volne.delete(v.p);
    delka = dvaOpt(trasa, D);
  }
  if (trasa.length < 3) return null;
  return { poradi: trasa, delka };
}

// Dekódování lomené čáry (Google polyline, přesnost 5) na [lon, lat].
export function dekoduj(retezec) {
  const body = [];
  let i = 0, lat = 0, lon = 0;
  while (i < retezec.length) {
    for (const k of [0, 1]) {
      let posun = 0, vysledek = 0, b;
      do {
        b = retezec.charCodeAt(i++) - 63;
        vysledek |= (b & 0x1f) << posun;
        posun += 5;
      } while (b >= 0x20);
      const d = vysledek & 1 ? ~(vysledek >> 1) : vysledek >> 1;
      if (k === 0) lat += d; else lon += d;
    }
    body.push([lon / 1e5, lat / 1e5]);
  }
  return body;
}

export function usek(G, a, b) {
  const klic = a < b ? `${a}-${b}` : `${b}-${a}`;
  const body = G[klic] ? dekoduj(G[klic]) : [];
  return a < b ? body : body.reverse();
}

export function geometrie(poradi, G) {
  const vse = [];
  for (let k = 0; k < poradi.length - 1; k++) {
    const body = usek(G, poradi[k], poradi[k + 1]);
    vse.push(...(vse.length ? body.slice(1) : body));
  }
  return vse;
}

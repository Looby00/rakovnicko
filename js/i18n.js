// Texty rozhraní v češtině a angličtině. Popisky míst jsou v data/mista.json.

const TEXTY = {
  cs: {
    preskocit: "Přeskočit na seznam míst",
    oAplikaci: "O aplikaci",
    mapa: "Mapa zajímavých míst",
    mojePoloha: "Ukázat moji polohu",
    polohaNejde: "Polohu se nepodařilo zjistit.",
    polohaDaleko: "Jste mimo Rakovnicko, vzdálenosti počítám od informačního centra.",
    zvetsitPanel: "Zvětšit panel",
    zmensitPanel: "Zmenšit panel",
    mista: "Místa",
    okruhy: "Okruhy",
    castiPruvodce: "Části průvodce",
    vRakovniku: "V Rakovníku",
    naRakovnicku: "Na Rakovnicku",
    oblast: "Oblast",
    kategorie: "Kategorie",
    vse: "Vše",
    zpet: "Zpět",
    zavrit: "Zavřít",
    pesky: "Pěšky",
    naKole: "Na kole",
    zpusob: "Způsob",
    delkaOkruhu: "Délka okruhu",
    okruhyUvod: "Okruh začíná a končí u informačního centra na Husově náměstí. Vyberte, jak a jak daleko chcete jít.",
    kratky: "Krátký",
    stredni: "Střední",
    dlouhy: "Dlouhý",
    odInfocentra: "od infocentra",
    odVas: "od vás",
    peskyKratce: "pěšky",
    naKoleKratce: "na kole",
    poslechnout: "Poslechnout",
    poslechnoutCesky: "Poslechnout česky",
    pozastavit: "Pozastavit",
    zvukJenCesky: "Zvukový průvodce je zatím jen v češtině.",
    maZvuk: "Má zvukového průvodce",
    navigovat: "Navigovat",
    naMape: "Ukázat na mapě",
    foto: "Foto",
    zdroje: "Zdroje",
    kdysi: "Kdysi",
    dnes: "Dnes",
    srovnani: "Posuvník kdysi a dnes",
    srovnaniHodnota: (k) => `Kdysi ${k} %, dnes ${100 - k} %`,
    historickySnimek: "Historický snímek",
    dnesniSnimek: "Dnešní snímek",
    srovnaniNapoveda: "Táhněte posuvníkem a porovnejte minulost se současností.",
    zastavek: (n) => `${n} ${n === 1 ? "zastávka" : n < 5 ? "zastávky" : "zastávek"}`,
    naCeste: "na cestě",
    sProhlidkami: "i s prohlídkami",
    jinaVarianta: "Jiná varianta",
    spustitPruvodce: "Spustit průvodce",
    ukoncit: "Ukončit",
    predchozi: "Předchozí",
    dalsi: "Další",
    zastavkaZ: (i, n) => `Zastávka ${i} z ${n}`,
    navratKInfocentru: "Návrat k infocentru",
    cil: "Cíl",
    hotovo: "Okruh je u konce. Děkujeme za návštěvu Rakovníka.",
    nicNenalezeno: "V téhle kategorii tu nic není.",
    okruhNejde: "Pro tuhle délku se okruh nepodařilo sestavit.",
    nacitam: "Načítám…",
    infocentrum: "Informační centrum",
    start: "Start",
    oAplikaciNadpis: "O aplikaci",
    oAplikaciText: "Rakovnicko je neoficiální prototyp průvodce po Rakovníku a okolí. Popisky vycházejí z materiálů Městského informačního centra Rakovník a z Wikipedie. Fotografie jsou z Wikimedia Commons pod volnými licencemi, pro aplikaci jsou zmenšené.",
    mapovaData: "Mapa: © přispěvatelé OpenStreetMap, OpenFreeMap. Trasy: OSRM (FOSSGIS). Písmo: Literata (TypeTogether).",
    zvukInfo: "Hlas zvukového průvodce: ElevenLabs.",
    autoriFotek: "Autoři fotografií",
    odVasDelka: (d) => `${d} od vás`,
    odStartu: (d, kolo) => `${d} ${kolo ? "na kole" : "pěšky"} od infocentra`,
    odPredchozi: (d, kolo, prvni) => `${d} ${kolo ? "na kole" : "pěšky"} ${prvni ? "od infocentra" : "od předchozí zastávky"}`,
    zpetKInfocentru: (d, kolo) => `Zpátky k infocentru je to ${d} ${kolo ? "na kole" : "pěšky"}.`,
    souhrnCasu: (pohyb, celkem, kolo) => `${pohyb} ${kolo ? "jízdy" : "chůze"}, ${celkem} i s prohlídkami`,
    dalsiZastavka: "Další zastávka",
    kCili: "Do cíle",
    zvukNejde: "Zvuk se nepodařilo přehrát.",
    adresa: "Adresa",
    oteviraciDoba: "Kde začít",
    nacteniSelhalo: "Aplikaci se nepodařilo načíst. Zkuste stránku obnovit.",
  },
  en: {
    preskocit: "Skip to the list of places",
    oAplikaci: "About",
    mapa: "Map of places of interest",
    mojePoloha: "Show my location",
    polohaNejde: "Your location could not be found.",
    polohaDaleko: "You are outside the Rakovník area, so distances are measured from the information centre.",
    zvetsitPanel: "Expand panel",
    zmensitPanel: "Collapse panel",
    mista: "Places",
    okruhy: "Routes",
    castiPruvodce: "Guide sections",
    vRakovniku: "In Rakovník",
    naRakovnicku: "Around Rakovník",
    oblast: "Area",
    kategorie: "Category",
    vse: "All",
    zpet: "Back",
    zavrit: "Close",
    pesky: "On foot",
    naKole: "By bike",
    zpusob: "Mode",
    delkaOkruhu: "Route length",
    okruhyUvod: "Routes start and end at the information centre on Husovo náměstí. Choose how and how far you want to go.",
    kratky: "Short",
    stredni: "Medium",
    dlouhy: "Long",
    odInfocentra: "from the info centre",
    odVas: "from you",
    peskyKratce: "on foot",
    naKoleKratce: "by bike",
    poslechnout: "Listen",
    poslechnoutCesky: "Listen in Czech",
    pozastavit: "Pause",
    zvukJenCesky: "The audio guide is only in Czech for now.",
    maZvuk: "Has an audio guide",
    navigovat: "Directions",
    naMape: "Show on map",
    foto: "Photo",
    zdroje: "Sources",
    kdysi: "Then",
    dnes: "Now",
    srovnani: "Then and now slider",
    srovnaniHodnota: (k) => `Then ${k} %, now ${100 - k} %`,
    historickySnimek: "Historical image",
    dnesniSnimek: "Today's photo",
    srovnaniNapoveda: "Drag the slider to compare the past with today.",
    zastavek: (n) => `${n} ${n === 1 ? "stop" : "stops"}`,
    naCeste: "on the move",
    sProhlidkami: "including visits",
    jinaVarianta: "Another option",
    spustitPruvodce: "Start the guide",
    ukoncit: "End",
    predchozi: "Previous",
    dalsi: "Next",
    zastavkaZ: (i, n) => `Stop ${i} of ${n}`,
    navratKInfocentru: "Back to the info centre",
    cil: "Finish",
    hotovo: "That's the end of the route. Thank you for visiting Rakovník.",
    nicNenalezeno: "Nothing in this category here.",
    okruhNejde: "No route could be put together for this length.",
    nacitam: "Loading…",
    infocentrum: "Information centre",
    start: "Start",
    oAplikaciNadpis: "About this app",
    oAplikaciText: "Rakovnicko is an unofficial prototype guide to Rakovník and its surroundings. The texts draw on material from the Rakovník Town Information Centre and Wikipedia. Photos come from Wikimedia Commons under free licences and have been resized for the app.",
    mapovaData: "Map: © OpenStreetMap contributors, OpenFreeMap. Routing: OSRM (FOSSGIS). Typeface: Literata (TypeTogether).",
    zvukInfo: "Audio guide voice: ElevenLabs.",
    autoriFotek: "Photo credits",
    odVasDelka: (d) => `${d} from you`,
    odStartu: (d, kolo) => `${d} ${kolo ? "ride" : "walk"} from the info centre`,
    odPredchozi: (d, kolo, prvni) => `${d} ${kolo ? "by bike" : "on foot"} from ${prvni ? "the info centre" : "the previous stop"}`,
    zpetKInfocentru: (d, kolo) => `It's ${d} ${kolo ? "by bike" : "on foot"} back to the info centre.`,
    souhrnCasu: (pohyb, celkem, kolo) => `${pohyb} ${kolo ? "riding" : "walking"}, ${celkem} with visits`,
    dalsiZastavka: "Next stop",
    kCili: "To the finish",
    zvukNejde: "The audio could not be played.",
    adresa: "Address",
    oteviraciDoba: "Where to start",
    nacteniSelhalo: "The app could not load. Please try refreshing the page.",
  },
};

let jazyk = "cs";

export function nastavJazyk(j) {
  jazyk = TEXTY[j] ? j : "cs";
  document.documentElement.lang = jazyk;
  return jazyk;
}

export function aktualniJazyk() {
  return jazyk;
}

export function t(klic, ...args) {
  const hodnota = TEXTY[jazyk][klic] ?? TEXTY.cs[klic] ?? klic;
  return typeof hodnota === "function" ? hodnota(...args) : hodnota;
}

// Text z dat míst: {cs, en} s návratem k češtině.
export function z(obj) {
  if (!obj) return "";
  return obj[jazyk] ?? obj.cs ?? "";
}

export function delka(metry) {
  const f = new Intl.NumberFormat(jazyk === "cs" ? "cs-CZ" : "en-GB", { maximumFractionDigits: 1 });
  if (metry < 950) return `${Math.max(10, Math.round(metry / 10) * 10)} m`;
  return `${f.format(metry < 9950 ? Math.round(metry / 100) / 10 : Math.round(metry / 1000))} km`;
}

export function cas(minuty) {
  const m = Math.max(5, Math.round(minuty / 5) * 5);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60), zbytek = m % 60;
  return zbytek ? `${h} h ${zbytek} min` : `${h} h`;
}

export function stopaz(sekundy) {
  const s = Math.max(0, Math.round(sekundy));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

// Přeloží prvky s data-t (text) a data-t-label (aria-label).
export function prelozStranku(koren = document) {
  koren.querySelectorAll("[data-t]").forEach((el) => { el.textContent = t(el.dataset.t); });
  koren.querySelectorAll("[data-t-label]").forEach((el) => { el.setAttribute("aria-label", t(el.dataset.tLabel)); });
}

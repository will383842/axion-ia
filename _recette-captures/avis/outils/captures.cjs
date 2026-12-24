/**
 * Captures et mesures de la recette « avis » (site LOCAL seulement).
 *   BASE=http://localhost:3000 BASE_VIDE=http://localhost:3001 URLS=/tmp/urls.json node captures.cjs
 * Pendant la passe, vider le Redis LOCAL en boucle (`redis-cli -p 6390 flushall`) : 60 visites en une minute depuis
 * la même adresse dépassent la limite de débit de /api/utm-consent et ajouteraient de fausses erreurs 429.
 * Toute requête vers un autre hôte que localhost est bloquée et comptée.
 */
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");

const BASE = process.env.BASE ?? "http://localhost:3000";
const VIDE = process.env.BASE_VIDE ?? "http://localhost:3001";
for (const b of [BASE, VIDE])
  if (new URL(b).hostname !== "localhost") throw new Error("Hôte refusé : " + b);
const SORTIE = path.resolve(__dirname, "..");
const j = JSON.parse(fs.readFileSync(process.env.URLS, "utf8"));
const filtre = process.env.SEULEMENT ? new RegExp(process.env.SEULEMENT) : null;

const PAGES = [
  ["avis-hub", BASE + "/fr/avis"],
  ["avis-hub-page-2", BASE + "/fr/avis?page=2"],
  ["avis-hub-filtre-sans-resultat", BASE + "/fr/avis?note=1"],
  ["avis-hub-vide", VIDE + "/fr/avis"],
  ["avis-fiche", BASE + "/fr/avis/recette-avis-1"],
  ["avis-fiche-titre-long", BASE + "/fr/avis/recette-avis-2"],
  ["avis-fiche-minimale", BASE + "/fr/avis/recette-avis-5"],
  ["avis-fiche-introuvable", BASE + "/fr/avis/recette-en-attente"],
  ["avis-ville", BASE + "/fr/avis/ville/lyon"],
  ["avis-ville-sous-seuil", BASE + "/fr/avis/ville/bordeaux"],
  ["avis-secteur", BASE + "/fr/avis/secteur/artisanat_services"],
  ["avis-secteur-sous-seuil", BASE + "/fr/avis/secteur/juridique"],
  ["avis-service", BASE + "/fr/avis/service/journee-ia"],
  ["avis-service-sous-seuil", BASE + "/fr/avis/service/site-web"],
  ["avis-departement", BASE + "/fr/avis/departement/69"],
  ["avis-departement-sous-seuil", BASE + "/fr/avis/departement/33"],
  ...Object.entries(j).map(([n, u]) => ["avis-" + n, BASE + u]),
].filter(([n]) => !filtre || filtre.test(n));

const ECRANS = [
  { l: 1440, opt: { viewport: { width: 1440, height: 900 } } },
  { l: 390, opt: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } },
];

/** Exécuté dans la page. */
function mesurer() {
  const INTERDITS = {
    "Diagnostic IA": /diagnostic ia/i,
    garanti: /garanti/i,
    offert: /\boffert/i,
    Qualiopi: /qualiopi/i,
    certifié: /certifi/i,
    "Axion-IA sans .com": /axion[-\u2011 ]?ia(?!\.com|[ -]?\.com| SAS)/i,
    Grenoble: /grenoble/i,
    ETI: /\bETI\b/,
    "grands groupes": /grands? groupes?/i,
    "interlocuteur unique": /interlocuteur unique|un seul interlocuteur/i,
    "boîte 53": /bo[iî]te 53/i,
    "prix public": /prix publics?|tarifs? publics?/i,
    "vrais dossiers/cas": /vrais (dossiers|cas)/i,
    patron: /\bpatron(ne)?s?\b/i,
    "start-up": /start-?up/i,
    "Tour France IA": /tour france ia/i,
    "nombre de l'équipe": /\d+\s+(collaborat\w+|experts|formateurs|salariés|personnes dans l)/i,
    "date de création": /(depuis|créée? en|fondée? en|née? en)\s+(20|19)\d\d/i,
  };
  const zones = { page: document.querySelector("main") ?? document.body };
  for (const s of ["header", "footer"]) {
    const e = [...document.querySelectorAll(s)].find((x) => !zones.page.contains(x));
    if (e) zones[s] = e;
  }
  const mots = [];
  for (const [zone, e] of Object.entries(zones))
    for (const [nom, re] of Object.entries(INTERDITS)) {
      const t = e.innerText.replace(/\s+/g, " ");
      const m = re.exec(t);
      if (m) mots.push({ zone, nom, extrait: t.slice(Math.max(0, m.index - 50), m.index + 60) });
    }
  const cibles = [];
  for (const e of document.querySelectorAll(
    "a[href],button,input:not([type=hidden]),select,textarea,summary",
  )) {
    if (
      !e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) ||
      e.closest("[aria-hidden=true]")
    )
      continue;
    if (getComputedStyle(e).clipPath === "inset(50%)") continue; // lien d'évitement, visible au focus seulement
    let r = e.getBoundingClientRect();
    if (e.matches("input[type=checkbox],input[type=radio],input[type=file]")) {
      const lab = e.closest("label") ?? (e.id && document.querySelector(`label[for="${e.id}"]`));
      if (lab) r = lab.getBoundingClientRect();
    }
    if (r.width <= 2 || r.height <= 2 || r.right <= 0 || r.bottom + scrollY <= 0) continue;
    // Lien au fil d'une phrase : exception de la norme (WCAG 2.5.8).
    const dansPhrase =
      e.tagName === "A" &&
      getComputedStyle(e).display === "inline" &&
      (e.parentElement?.innerText.trim().length ?? 0) > e.innerText.trim().length + 15;
    cibles.push({
      l: Math.round(r.width),
      h: Math.round(r.height),
      dansPhrase,
      balise: e.tagName.toLowerCase(),
      zone: e.closest("footer") ? "footer" : e.closest("header") ? "header" : "page",
      texte: (e.innerText || e.getAttribute("aria-label") || e.name || e.className || "")
        .toString()
        .trim()
        .slice(0, 40),
    });
  }
  const utiles = cibles
    .filter((c) => !c.dansPhrase)
    .sort((a, b) => Math.min(a.l, a.h) - Math.min(b.l, b.h));
  const petits = [...zones.page.querySelectorAll("*")].filter(
    (e) =>
      [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) &&
      e.checkVisibility() &&
      parseFloat(getComputedStyle(e).fontSize) < 14,
  );
  return {
    debordement: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    h1: [...document.querySelectorAll("h1")].map((h) => h.innerText.replace(/\s+/g, " ")),
    imagesCassees: [...document.images]
      .filter((i) => i.complete && i.naturalWidth === 0 && i.currentSrc)
      .map((i) => i.currentSrc),
    plusPetiteCible: utiles[0] ?? null,
    plusPetiteCiblePage: utiles.find((c) => c.zone === "page") ?? null,
    ciblesPageSous44: utiles
      .filter((c) => c.zone === "page" && Math.min(c.l, c.h) < 44)
      .slice(0, 12),
    ciblesAutresSous44: utiles.filter((c) => c.zone !== "page" && Math.min(c.l, c.h) < 44).length,
    textesSous14px: petits.length,
    exempleTexteSous14: petits[0]?.innerText.slice(0, 60) ?? null,
    hauteur: document.documentElement.scrollHeight,
    mots,
    robots: document.querySelector("meta[name=robots]")?.content ?? null,
    titre: document.title,
  };
}

(async () => {
  const nav = await chromium.launch({
    executablePath: process.env.CHROMIUM ?? "/opt/pw-browsers/chromium",
  });
  const taches = PAGES.flatMap((p) => ECRANS.map((e) => [p, e]));
  const res = [];
  async function ouvrier() {
    for (let t; (t = taches.shift());) {
      const [[nom, url], ecran] = t;
      const ctx = await nav.newContext({ ...ecran.opt, locale: "fr-FR", reducedMotion: "reduce" });
      const bloquees = new Set(),
        consoleErr = [],
        http = [];
      await ctx.route("**/*", (r) => {
        const u = new URL(r.request().url());
        if (["localhost", ""].includes(u.hostname)) return r.continue();
        bloquees.add(u.hostname);
        return r.abort();
      });
      const page = await ctx.newPage();
      page.on(
        "console",
        (m) =>
          m.type() === "error" &&
          consoleErr.push(m.text().slice(0, 300) + " @ " + m.location().url.slice(0, 120)),
      );
      page.on("pageerror", (e) => consoleErr.push("EXCEPTION " + String(e).slice(0, 300)));
      page.on(
        "response",
        (r) => r.status() >= 400 && http.push(r.status() + " " + r.url().slice(0, 140)),
      );
      const ligne = { nom, largeur: ecran.l };
      try {
        const rep = await page.goto(url, { waitUntil: "load", timeout: 60000 });
        ligne.http = rep.status();
        const refus = page.getByRole("button", { name: "Refuser", exact: true });
        ligne.cookies = await refus
          .first()
          .click({ timeout: 6000 })
          .then(
            () => "refusé",
            () => "bandeau absent",
          );
        await page.evaluate(async () => {
          for (let y = 0; y < document.documentElement.scrollHeight; y += 700) {
            scrollTo(0, y);
            await new Promise((r) => setTimeout(r, 60));
          }
          scrollTo(0, 0);
          await document.fonts.ready;
        });
        await page.mouse.move(1, 1); // sinon le survol laissé par le clic « Refuser » soulève une carte
        // Les sections hors écran (content-visibility) doivent être rendues pour lire leur texte.
        await page.addStyleTag({ content: "*{content-visibility:visible!important}" });
        await page.waitForTimeout(700);
        Object.assign(ligne, await page.evaluate(mesurer));
        await page.screenshot({
          path: path.join(SORTIE, `${nom}-${ecran.l}.jpg`),
          type: "jpeg",
          quality: 70,
          fullPage: true,
        });
      } catch (e) {
        ligne.echec = String(e).slice(0, 300);
      }
      Object.assign(ligne, { consoleErr, http400: http, bloquees: [...bloquees] });
      res.push(ligne);
      console.log(
        nom,
        ecran.l,
        ligne.http,
        "déb",
        ligne.debordement,
        "h1",
        ligne.h1?.length,
        "err",
        consoleErr.length,
        ligne.echec ?? "",
      );
      await ctx.close();
    }
  }
  await Promise.all([ouvrier(), ouvrier(), ouvrier()]);
  await nav.close();
  const f = path.join(__dirname, "mesures.json");
  const anciens =
    filtre && fs.existsSync(f)
      ? JSON.parse(fs.readFileSync(f)).filter(
          (a) => !res.some((r) => r.nom === a.nom && r.largeur === a.largeur),
        )
      : [];
  const ordre = (r) => r.nom + (9999 - r.largeur);
  fs.writeFileSync(
    f,
    JSON.stringify(
      [...anciens, ...res].sort((a, b) => ordre(a).localeCompare(ordre(b))),
      null,
      1,
    ),
  );
})();

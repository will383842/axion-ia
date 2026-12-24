/**
 * Recette à l'écran « divers » : captures et mesures. Aucune requête hors de localhost (bloquées et comptées).
 *   node _recette-captures/divers/outils/capturer.mjs <vide|donnees|parlent-vide|parlent|parlent-ferme|temoin> [adresse]
 * Écrit les JPEG à côté du rapport et les mesures dans `outils/mesures-<phase>.json`.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const ICI = dirname(fileURLToPath(import.meta.url));
const SORTIE = join(ICI, "..");
const phase = process.argv[2] ?? "donnees";
const BASE = process.argv[3] ?? "http://localhost:3000";
const FILTRE = process.argv[4] ? new RegExp(process.argv[4]) : null;
const axe = readFileSync(
  join(ICI, "../../../node_modules/.pnpm/node_modules/axe-core/axe.min.js"),
  "utf8",
);

const J = (c) => c.repeat(64);
const GABARITS = [
  "analyse",
  "guide",
  "comparatif",
  "selection",
  "cas",
  "definition",
  "faq",
  "chiffres",
];
const CAS = {
  vide: [
    ["presse--vide", "/fr/presse"],
    ["widget--vide-clair", "/fr/carrieres/widget"],
    ["widget--vide-sombre", "/fr/carrieres/widget?theme=dark"],
  ],
  donnees: [
    ["presse--normal", "/fr/presse"],
    ["presse-communique--normal-texte", "/fr/presse/communique-fictif-texte"],
    ["presse-communique--normal-pdf", "/fr/presse/communique-fictif-pdf"],
    ["presse-communique--erreur-inconnu", "/fr/presse/communique-inconnu"],
    ["presse-communique--retire", "/fr/presse/methode-axionia-quatre-etapes"],
    ["attestation--normal-valide", `/fr/verifier-attestation/${J("a")}`],
    ["attestation--normal-remplacee", `/fr/verifier-attestation/${J("b")}`],
    ["attestation--normal-annulee", `/fr/verifier-attestation/${J("c")}`],
    ["attestation--erreur-introuvable", `/fr/verifier-attestation/${J("d")}`],
    ["attestation--erreur-jeton-invalide", "/fr/verifier-attestation/pas-un-jeton"],
    ...GABARITS.map((g) => [`gabarit-${g}--normal`, `/fr/blog/apercu-gabarit/${g}`]),
    ["gabarit--erreur-inconnu", "/fr/blog/apercu-gabarit/gabarit-inconnu"],
    ["actualite--normal-complete", "/fr/actualites/actualite-fictive-complete"],
    ["actualite--normal-minimale", "/fr/actualites/actualite-fictive-minimale"],
    ["actualite--retiree", "/fr/actualites/actualite-fictive-retiree"],
    ["actualite--erreur-inconnue", "/fr/actualites/actualite-inconnue"],
    ["offre--normal-complete", "/fr/carrieres/offre-fictive-animation"],
    ["offre--normal-minimale", "/fr/carrieres/offre-fictive-developpement"],
    ["offre--pourvue", "/fr/carrieres/offre-fictive-pourvue"],
    ["offre--erreur-inconnue", "/fr/carrieres/offre-inconnue"],
    ["offre--erreur-archivee", "/fr/carrieres/offre-fictive-archivee"],
    ["widget--normal-clair", "/fr/carrieres/widget"],
    ["widget--normal-sombre", "/fr/carrieres/widget?theme=dark"],
    ["widget--compact-clair", "/fr/carrieres/widget?variant=compact"],
    ["widget--compact-sombre", "/fr/carrieres/widget?variant=compact&theme=dark"],
  ],
  // Témoin : article de blog réel du semis local, pour comparer l'aperçu des gabarits à ce que voit le public.
  temoin: [["temoin-article-blog--normal", "/fr/blog/pourquoi-auditer-avant-implementer"]],
  "parlent-ferme": [
    ["parlent--ferme-404", "/fr/ils-parlent-de-nous"],
    ["parlent-fiche--erreur-inconnue", "/fr/ils-parlent-de-nous/fiche-inconnue"],
  ],
  "parlent-vide": [["parlent--vide-apercu", "/fr/ils-parlent-de-nous"]],
  parlent: [
    ["parlent--normal", "/fr/ils-parlent-de-nous"],
    ["parlent-fiche--normal-video", "/fr/ils-parlent-de-nous/entretien-fictif"],
    ["parlent-fiche--normal-podcast", "/fr/ils-parlent-de-nous/episode-fictif"],
  ],
};

/** Tourne DANS la page. */
function mesurer() {
  const visible = (e) => {
    const r = e.getBoundingClientRect();
    const s = getComputedStyle(e);
    return (
      r.width > 1 &&
      r.height > 1 &&
      s.visibility !== "hidden" &&
      s.display !== "none" &&
      e.checkVisibility({ checkOpacity: true })
    );
  };
  const doc = document.documentElement;
  const zone = (e) =>
    e.closest("main")
      ? "main"
      : e.closest("header")
        ? "entete"
        : e.closest("footer")
          ? "pied"
          : "autre";
  const cibles = [
    ...document.querySelectorAll(
      "a[href],button,summary,select,textarea,input:not([type=hidden]),[role=button]",
    ),
  ]
    .filter(visible)
    // Lien dans une phrase : exempté (WCAG 2.5.8, « inline »).
    .filter(
      (e) =>
        !(
          e.tagName === "A" &&
          getComputedStyle(e).display === "inline" &&
          e.closest("p,li,dd,td,blockquote") &&
          (e.closest("p,li,dd,td,blockquote").innerText ?? "").trim().length >
            (e.innerText ?? "").trim().length + 3
        ),
    )
    .map((e) => {
      const r = e.getBoundingClientRect();
      return {
        l: Math.round(r.width),
        h: Math.round(r.height),
        t: (e.innerText || e.getAttribute("aria-label") || e.tagName).trim().slice(0, 40),
        z: zone(e),
        c: String(e.className).slice(0, 40),
      };
    })
    .sort((a, b) => Math.min(a.l, a.h) - Math.min(b.l, b.h));
  const types = new Set();
  const invalides = [];
  const parcourir = (n) => {
    if (Array.isArray(n)) n.forEach(parcourir);
    else if (n && typeof n === "object") {
      if (n["@type"]) [n["@type"]].flat().forEach((t) => types.add(t));
      if (n["@graph"]) parcourir(n["@graph"]);
    }
  };
  document.querySelectorAll('script[type="application/ld+json"]').forEach((s) => {
    try {
      parcourir(JSON.parse(s.textContent));
    } catch {
      invalides.push(s.textContent.slice(0, 80));
    }
  });
  const debordants = [...document.querySelectorAll("body *")]
    .filter((e) => visible(e) && e.getBoundingClientRect().right > doc.clientWidth + 1)
    .slice(0, 5)
    .map((e) => `${e.tagName.toLowerCase()}.${String(e.className).slice(0, 40)}`);

  // Texte visible (blocs repliés compris), par zone, sans script ni style.
  const textes = { main: "", entete: "", pied: "", autre: "" };
  const m = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let bloc = null;
  for (let n = m.nextNode(); n; n = m.nextNode()) {
    const p = n.parentElement;
    if (!p || p.closest("script,style,noscript,template")) continue;
    const b = p.closest("p,li,h1,h2,h3,h4,td,th,dt,dd,summary,a,button,div,section");
    const z = zone(p);
    textes[z] += (b === bloc ? "" : "\n") + n.textContent;
    bloc = b;
  }
  const MOTS = {
    "Diagnostic IA": /diagnostic\s+ia\b/gi,
    garanti: /garanti\p{L}*/giu,
    offert: /(?<!\p{L})offert(e|s|es)?(?!\p{L})/giu,
    Qualiopi: /qualiopi/gi,
    certifié: /certifi\p{L}*/giu,
    "Axion-IA sans .com": /Axion[-\s\u2011]?IA(?!\.com)/g,
    Grenoble: /grenoble/gi,
    ETI: /(?<!\p{L})ETI(?!\p{L})/gu,
    "grands groupes": /grands?\s+groupes?/gi,
    "interlocuteur unique": /interlocuteur\s+unique|un\s+seul\s+interlocuteur/gi,
    "boîte 53": /bo[iî]te\s+53/gi,
    "prix/tarifs publics": /prix\s+publics?|tarifs?\s+publics?/gi,
    "vrais dossiers/cas": /vrais\s+(dossiers|cas)/gi,
    patron: /(?<!\p{L})patron(ne)?s?(?!\p{L})/giu,
    "start-up": /start-?up/gi,
    "Tour France IA": /tour\s+(de\s+)?france\s+(de\s+l.)?ia/gi,
    "effectif de l'équipe":
      /(?<!\p{L})(\d+|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|quinze|vingt)\s+(personnes|collabora\p{L}+|salari\p{L}+|membres|experts|consultants|formateurs)/giu,
    "date de création": /(créée?|fondée?|lancée?|née)\s+en\s+(\p{L}+\s+)?20\d\d|depuis\s+20\d\d/giu,
  };
  const mots = [];
  for (const [z, brut] of Object.entries(textes)) {
    const t = brut.replace(/[\u00a0\u202f]/g, " ");
    for (const [nom, re] of Object.entries(MOTS)) {
      const vus = new Set();
      for (const x of t.matchAll(re)) {
        const ctx = t
          .slice(Math.max(0, x.index - 45), x.index + x[0].length + 45)
          .replace(/\s+/g, " ")
          .trim();
        if (!vus.has(ctx)) mots.push({ mot: nom, zone: z, contexte: ctx });
        vus.add(ctx);
      }
    }
  }
  return {
    debordement: doc.scrollWidth - doc.clientWidth,
    debordants,
    h1: [...document.querySelectorAll("h1")].map((h) => h.innerText.trim().slice(0, 90)),
    imagesCassees: [...document.images]
      .filter((i) => i.complete && i.naturalWidth === 0 && i.currentSrc)
      .map((i) => i.currentSrc),
    images: [...document.images].filter(visible).length,
    svgMain: [...document.querySelectorAll("main svg")].filter(
      (s) => visible(s) && s.getBoundingClientRect().width >= 60,
    ).length,
    imagesMain: [...document.querySelectorAll("main img")].filter(visible).length,
    cible: cibles.find((c) => c.z === "main") ?? cibles[0] ?? null,
    cibleGlobale: cibles[0] ?? null,
    ciblesSous44: cibles.filter(
      (c) => c.z !== "entete" && c.z !== "pied" && Math.min(c.l, c.h) < 44,
    ),
    ciblesSous24: cibles.filter((c) => Math.min(c.l, c.h) < 24).length,
    jsonld: [...types],
    jsonldInvalides: invalides,
    gabarit2027: !!document.querySelector(".p27"),
    robots: [...document.querySelectorAll('meta[name="robots"]')].map((x) => x.content).join(" | "),
    titre: document.title,
    motsMain: textes.main.split(/\s+/).filter(Boolean).length,
    mots,
    hauteur: doc.scrollHeight,
  };
}

async function voir(navigateur, [nom, chemin], [largeur, contexteOptions]) {
  const contexte = await navigateur.newContext({
    locale: "fr-FR",
    reducedMotion: "reduce",
    ...contexteOptions,
  });
  const page = await contexte.newPage();
  const erreurs = [];
  const externes = new Set();
  await contexte.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (["localhost", "127.0.0.1"].includes(u.hostname) || !u.protocol.startsWith("http"))
      return route.continue();
    externes.add(u.hostname);
    return route.abort();
  });
  // Points limités en débit par adresse IP : sous la recette ils répondraient 429 (faux défaut).
  await contexte.route(/\/api\/(vitals|funnel|utm-consent)/, (r) => r.fulfill({ status: 204 }));
  page.on(
    "console",
    (m) => m.type() === "error" && erreurs.push(`${m.text()} @ ${m.location().url}`.slice(0, 260)),
  );
  page.on("pageerror", (e) => erreurs.push(`exception : ${e.message}`.slice(0, 260)));
  const rep = await page.goto(BASE + chemin, { waitUntil: "load", timeout: 90_000 });
  const refuser = page.locator('button[data-consent="declined"]');
  let bandeau = "absent";
  try {
    await refuser.waitFor({ state: "visible", timeout: 4_000 });
    await refuser.click();
    await refuser.waitFor({ state: "hidden", timeout: 5_000 });
    bandeau = "refusé";
  } catch (e) {
    if (await refuser.isVisible()) bandeau = `non fermé : ${e.message.slice(0, 80)}`;
  }
  // `content-visibility: auto` ne peint pas ce qui est hors écran : une capture en pleine page montrerait un pied vide.
  await page.addStyleTag({
    content: "*{content-visibility:visible !important} nextjs-portal{display:none !important}",
  });
  await page.evaluate(async () => {
    await document.fonts.ready;
    document.querySelectorAll("img[loading=lazy]").forEach((i) => (i.loading = "eager"));
    for (let y = 0; y < document.documentElement.scrollHeight; y += 400) {
      window.scrollTo({ top: y, behavior: "instant" });
      await new Promise((r) => setTimeout(r, 25));
    }
    window.scrollTo({ top: 0, behavior: "instant" });
    const fin = Promise.all(
      [...document.images].map((i) =>
        i.complete ? 0 : new Promise((r) => (i.onload = i.onerror = r)),
      ),
    );
    await Promise.race([fin, new Promise((r) => setTimeout(r, 8000))]);
  });
  await page.waitForTimeout(400);
  const mesures = await page.evaluate(mesurer);
  await page.evaluate(axe);
  const contrastes = await page.evaluate(async () => {
    const r = await window.axe.run(document, { runOnly: ["color-contrast"] });
    return r.violations.flatMap((v) =>
      v.nodes.map((n) => `${n.target.join(" ")} : ${(n.any[0]?.message ?? "").slice(0, 150)}`),
    );
  });
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  const fichier = `${nom}--${largeur}.jpg`;
  await page.screenshot({
    path: join(SORTIE, fichier),
    fullPage: true,
    type: "jpeg",
    quality: 70,
    scale: mesures.hauteur > 7_500 ? "css" : "device",
  });
  await contexte.close();
  const adresse = new URL(page.url() || BASE + chemin);
  return {
    nom,
    chemin,
    largeur,
    fichier,
    http: rep?.status() ?? 0,
    arrivee: rep ? new URL(rep.url()).pathname : adresse.pathname,
    bandeau,
    erreurs,
    externes: [...externes],
    contrastes,
    ...mesures,
  };
}

const LARGEURS = [
  ["pc-1440", { viewport: { width: 1440, height: 900 } }],
  [
    "mobile-390",
    { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  ],
];
mkdirSync(SORTIE, { recursive: true });
const navigateur = await chromium.launch(
  process.env["PW_CHROMIUM_PATH"]
    ? { executablePath: process.env["PW_CHROMIUM_PATH"], args: ["--no-sandbox"] }
    : {},
);
const travaux = CAS[phase]
  .filter(([n]) => !FILTRE || FILTRE.test(n))
  .flatMap((c) => LARGEURS.map((l) => [c, l]));
const resultats = [];
let suivant = 0;
await Promise.all(
  Array.from({ length: Number(process.env["OUVRIERS"] ?? 3) }, async () => {
    while (suivant < travaux.length) {
      const i = suivant++;
      try {
        resultats[i] = await voir(navigateur, ...travaux[i]);
      } catch (e) {
        resultats[i] = {
          nom: travaux[i][0][0],
          chemin: travaux[i][0][1],
          largeur: travaux[i][1][0],
          echec: e.message.slice(0, 300),
        };
      }
      const r = resultats[i];
      process.stdout.write(
        `${r.nom} ${r.largeur} ${r.echec ?? `${r.http} débord=${r.debordement} h1=${r.h1.length} p27=${r.gabarit2027} err=${r.erreurs.length} ctr=${r.contrastes.length} cible=${r.cible?.l}x${r.cible?.h}`}\n`,
      );
    }
  }),
);
await navigateur.close();
if (!FILTRE)
  writeFileSync(join(ICI, `mesures-${phase}.json`), `${JSON.stringify(resultats, null, 1)}\n`);

#!/usr/bin/env node
// G9-11e : contrôle en ligne des fiches de la galerie, en LECTURE SEULE (GET uniquement).
//
//   node scripts/image-bank/controle-en-ligne.mjs [--base=https://axion-ia.com] [--delai=1000] [--limite=N]
//
// Lit les plans du site, visite chaque /fr/galerie/<slug> une à une, puis rend
// 0 si tout passe, 1 si un contrôle échoue, 2 si le script lui-même échoue.
// Aucune dépendance.

import { pathToFileURL } from "node:url";

const BASE_PAR_DEFAUT = "https://axion-ia.com";
const DELAI_PAR_DEFAUT_MS = 1000;
const DELAI_MINIMAL_MS = 200;
const ATTENTE_MAX_MS = 30_000;

const ENTITES = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " ", euro: "€" };

function decoder(texte) {
  return texte.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (entier, code) => {
    if (code[0] !== "#") return ENTITES[code.toLowerCase()] ?? entier;
    const n = /^#x/i.test(code) ? parseInt(code.slice(2), 16) : Number(code.slice(1));
    return n <= 0x10ffff ? String.fromCodePoint(n) : entier;
  });
}

/** Adresses des `<loc>` d'un plan du site (les `<image:loc>` ne sont pas des pages). */
export function extraireLocs(xml) {
  return [...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].map((m) => decoder(m[1]));
}

export function estUneFiche(url, base) {
  const prefixe = `${base}/fr/galerie/`;
  return url.startsWith(prefixe) && /^[^/?#]+$/.test(url.slice(prefixe.length));
}

function attribut(balise, nom) {
  const m = balise.match(new RegExp(`\\s${nom}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i"));
  return m ? (m[1] ?? m[2]) : null;
}

function lireJsonLd(html) {
  const noeuds = [];
  let illisibles = 0;
  const parcourir = (valeur) => {
    if (!valeur || typeof valeur !== "object") return;
    if (!Array.isArray(valeur)) noeuds.push(valeur);
    Object.values(valeur).forEach(parcourir);
  };
  for (const [, attributs, corps] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (attribut(attributs, "type") !== "application/ld+json") continue;
    try {
      parcourir(JSON.parse(corps));
    } catch {
      illisibles += 1;
    }
  }
  return { noeuds, illisibles };
}

/** Ce qu'un visiteur ou un moteur lit : texte, attributs parlants, textes du JSON-LD. */
function texteLisible(html, noeuds) {
  const page = html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, " ");
  const attributs = [...page.matchAll(/\s(?:content|alt|title|aria-label)="([^"]*)"/gi)].map(
    (m) => m[1],
  );
  const visible = page
    .replace(/<\/(?:p|li|div|h[1-6]|td|th|dt|dd|section|a|button)>/gi, " | ")
    .replace(/<[^>]*>/g, " ");
  const donnees = noeuds.flatMap((noeud) =>
    Object.values(noeud)
      .flat()
      .filter((v) => typeof v === "string" && !/^https?:\/\//.test(v)),
  );
  return decoder([visible, ...attributs, ...donnees].join(" | "))
    .replace(/’/g, "'")
    .replace(/\s+/g, " ");
}

// « 490 € » seul : « 1 490 € » (la Journée IA) n'est pas visé.
const PRIX_490 =
  /(?<![\d.,])(?<!\d )490(?:[.,]00)? ?(?:€|euros?(?!\p{L})|EUR(?!\p{L}))|€ ?490(?!\d|[ .,]\d)/iu;

const OUTIL_IA = "(?:(?:une |l')?(?:IA|intelligence artificielle)|ChatGPT|Midjourney)(?!\\p{L})";
const PAR_AVEC = "(?:par|avec|via|grâce à)";
// « généré par IA » partout ; « créé, réalisé… avec l'IA » seulement s'il s'agit de l'image.
const MENTION_IA = new RegExp(
  `générée?s? (?:\\p{L}+ment )?${PAR_AVEC} ${OUTIL_IA}` +
    `|(?:image|illustration|visuel|bannière|schéma|photo|affiche|infographie|dessin)s? ` +
    `(?:créée?|réalisée?|produite?|dessinée?|conçue?|fabriquée?|illustrée?)s? ${PAR_AVEC} ${OUTIL_IA}`,
  "iu",
);

function estEnNoindex(html, robotsEnTete) {
  const interdit = /\b(?:noindex|none)\b/i;
  if (robotsEnTete && /\bnoindex\b/i.test(robotsEnTete)) return true;
  return [...html.replace(/<script\b[\s\S]*?<\/script>/gi, "").matchAll(/<meta\b[^>]*>/gi)].some(
    ([balise]) =>
      /^(?:robots|googlebot)$/i.test(attribut(balise, "name") ?? "") &&
      interdit.test(attribut(balise, "content") ?? ""),
  );
}

function aUneFaqVisible(html) {
  const propre = html.replace(/<!--[\s\S]*?-->/g, "");
  const titre = /<h2\b[^>]*>\s*Questions fréquentes\s*<\/h2>/i.exec(propre);
  if (titre === null) return false;
  const suite = propre.slice(titre.index + titre[0].length);
  const liste = /^\s*<dl\b[^>]*>([\s\S]*?)<\/dl>/i.exec(suite);
  if (liste !== null) return /<dt\b/i.test(liste[1]);
  // Maquette en ligne : une suite de <details><summary>question</summary>…
  return /^\s*(?:<div\b[^>]*>\s*)?<details\b[^>]*>\s*<summary\b/i.test(suite);
}

/** Analyse pure d'une réponse. Rend la liste des problèmes (vide = fiche saine). */
export function analyserFiche({ url, statut, robotsEnTete, html }) {
  const problemes = [];
  const noter = (code, detail) => problemes.push({ code, detail });

  if (statut !== 200) {
    noter("statut", `HTTP ${statut} au lieu de 200`);
    return problemes;
  }

  const { noeuds, illisibles } = lireJsonLd(html);
  const texte = texteLisible(html, noeuds);
  const extrait = (m) => texte.slice(Math.max(0, m.index - 40), m.index + m[0].length + 20).trim();
  const deType = (type) => noeuds.filter((n) => [n["@type"]].flat().includes(type));

  const prix = texte.match(PRIX_490);
  if (prix) noter("prix-490", `« ${extrait(prix)} »`);
  const mention = texte.match(MENTION_IA);
  if (mention) noter("mention-ia", `« ${extrait(mention)} »`);
  // Grenoble reste permis sur sa propre fiche (même règle que la réécriture des fiches).
  const grenoble = texte.match(/grenobl/i);
  if (grenoble && !/grenoble/i.test(new URL(url).pathname)) {
    noter("grenoble", `« ${extrait(grenoble)} »`);
  }

  if (illisibles > 0) noter("json-ld", `${illisibles} bloc(s) JSON-LD illisible(s)`);
  // Le logo est aussi un ImageObject : on exige celui de la fiche elle-même.
  if (!deType("ImageObject").some((n) => n["@id"] === `${url}#image` && n.contentUrl)) {
    noter("image-object", "pas d'ImageObject de la fiche (@id …#image avec contentUrl)");
  }
  const faqPages = deType("FAQPage").length;
  if (faqPages > 1) noter("faqpage-multiple", `${faqPages} FAQPage`);
  if (!aUneFaqVisible(html)) noter("faq-absente", "pas de FAQ visible avec une question");
  // Toute fiche annoncée par un plan du site doit être indexable.
  if (estEnNoindex(html, robotsEnTete)) noter("noindex", "noindex sur une page du plan du site");

  return problemes;
}

/** Parcours complet. `fetch` et `journal` sont injectables pour les tests. */
export async function controler({
  base = BASE_PAR_DEFAUT,
  delaiMs = DELAI_PAR_DEFAUT_MS,
  limite = Infinity,
  fetch = globalThis.fetch,
  journal = console.log,
} = {}) {
  const echecs = [];
  let premiere = true;

  async function lire(url) {
    if (!premiere) await new Promise((suite) => setTimeout(suite, delaiMs));
    premiere = false;
    const reponse = await fetch(url, {
      method: "GET",
      redirect: "manual",
      headers: { "user-agent": "controle-galerie/1.0" },
      signal: AbortSignal.timeout(ATTENTE_MAX_MS),
    });
    return {
      statut: reponse.status,
      robotsEnTete: reponse.headers.get("x-robots-tag"),
      html: await reponse.text(),
    };
  }

  const echec = (url, problemes) => {
    echecs.push({ url, problemes });
    journal(`ÉCHEC ${url}`);
    for (const p of problemes) journal(`  - ${p.code} : ${p.detail}`);
  };

  async function lirePlan(url) {
    try {
      const { statut, html } = await lire(url);
      if (statut === 200) return extraireLocs(html);
      echec(url, [{ code: "plan-du-site", detail: `HTTP ${statut}` }]);
    } catch (erreur) {
      echec(url, [{ code: "plan-du-site", detail: String(erreur?.message ?? erreur) }]);
    }
    return [];
  }

  const fiches = new Set();
  for (const plan of await lirePlan(`${base}/sitemap-index.xml`)) {
    for (const url of await lirePlan(plan)) {
      if (estUneFiche(url, base)) fiches.add(url);
    }
  }

  // Zéro fiche trouvée ne vaut pas « tout va bien ».
  if (fiches.size === 0) {
    echec(base, [{ code: "aucune-fiche", detail: "aucune fiche dans les plans du site" }]);
  }

  const aVisiter = [...fiches].slice(0, limite);
  for (const url of aVisiter) {
    try {
      const problemes = analyserFiche({ url, ...(await lire(url)) });
      if (problemes.length > 0) echec(url, problemes);
    } catch (erreur) {
      echec(url, [{ code: "reseau", detail: String(erreur?.message ?? erreur) }]);
    }
  }

  const parCode = {};
  for (const { problemes } of echecs) {
    for (const { code } of problemes) parCode[code] = (parCode[code] ?? 0) + 1;
  }
  journal(
    `\n${aVisiter.length} fiche(s) visitée(s) sur ${fiches.size}, ${echecs.length} échec(s).`,
  );
  if (aVisiter.length < fiches.size) journal("Contrôle PARTIEL (--limite).");
  for (const [code, nombre] of Object.entries(parCode)) journal(`  ${code} : ${nombre}`);

  return { code: echecs.length > 0 ? 1 : 0, visitees: aVisiter.length, echecs };
}

function lireOptions(arguments_) {
  const options = {};
  for (const argument of arguments_) {
    const [, nom, valeur] = argument.match(/^--(base|delai|limite)=(.+)$/) ?? [];
    if (!nom) throw new Error(`argument inconnu : ${argument}`);
    if (nom === "base") options.base = valeur.replace(/\/+$/, "");
    else if (!/^\d+$/.test(valeur) || Number(valeur) === 0) {
      throw new Error(`--${nom} attend un entier positif`);
    } else if (nom === "delai") options.delaiMs = Math.max(DELAI_MINIMAL_MS, Number(valeur));
    else options.limite = Number(valeur);
  }
  return options;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    process.exitCode = (await controler(lireOptions(process.argv.slice(2)))).code;
  } catch (erreur) {
    console.error(`Contrôle impossible : ${erreur?.message ?? erreur}`);
    process.exitCode = 2;
  }
}

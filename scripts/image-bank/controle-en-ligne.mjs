#!/usr/bin/env node
// G9-11e : contrôle en ligne de la galerie, en LECTURE SEULE (GET uniquement).
//
//   node scripts/image-bank/controle-en-ligne.mjs [--base=https://axion-ia.com] [--portee=galerie|tout]
//                                                 [--delai=1000] [--parallele=4] [--limite=N]
//
// Lit les plans du site, puis visite chaque adresse annoncée :
//   - toutes : statut 200, un seul h1, canonique vers elle-même, pas de noindex, données
//     structurées lisibles, accès des robots d'IA (robots.txt et directives de la page) ;
//   - les fiches /fr/galerie/<slug> : en plus, les règles de texte, la FAQ, l'ImageObject et
//     le fichier de l'image (servi, complet jusqu'au dernier octet, aux dimensions déclarées).
// Portée `galerie` (défaut) : l'accueil de la galerie, ses vues et ses fiches. `tout` : chaque
// adresse de tous les plans du site.
//
// Rend 0 si tout passe, 1 si un contrôle échoue, 2 si le script lui-même échoue. Un avertissement
// ne change pas le code de sortie. Aucune dépendance.

import { pathToFileURL } from "node:url";

const BASE_PAR_DEFAUT = "https://axion-ia.com";
const DELAI_PAR_DEFAUT_MS = 1000;
const DELAI_MINIMAL_MS = 200;
const ATTENTE_MAX_MS = 30_000;
const PARALLELE_PAR_DEFAUT = 4;
const PARALLELE_MAX = 6;
const AGENT = "controle-galerie/1.0";

/**
 * Robots d'IA qui doivent pouvoir lire la galerie. Recopie de `AGENTS_IA_AUTORISES`
 * (src/lib/seo/robots-agents.ts), que ce script sans dépendance ne peut pas importer :
 * le test `controle-en-ligne.spec.ts` rougit si les deux listes divergent.
 */
export const ROBOTS_IA = [
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "ClaudeBot",
  "Claude-Web",
  "Claude-SearchBot",
  "anthropic-ai",
  "Google-Extended",
  "Applebot-Extended",
  "PerplexityBot",
  "CCBot",
  "Bingbot",
];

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

/** Entrées `<url>` d'un plan du site : adresse, date et images annoncées. */
export function extraireEntrees(xml) {
  return [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)].flatMap(([, bloc]) => {
    const [loc] = extraireLocs(bloc);
    if (!loc) return [];
    const lastmod = bloc.match(/<lastmod>\s*([^<]+?)\s*<\/lastmod>/)?.[1];
    const images = [...bloc.matchAll(/<image:loc>\s*([^<]+?)\s*<\/image:loc>/g)].map((m) =>
      decoder(m[1]),
    );
    return [{ loc, images, ...(lastmod ? { lastmod } : {}) }];
  });
}

/** L'accueil de la galerie, une de ses vues (`?module=…`) ou une fiche. */
export function estDeLaGalerie(url, base) {
  const hub = `${base}/fr/galerie`;
  return url === hub || url.startsWith(`${hub}?`) || estUneFiche(url, base);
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
  // Le siège légal figure dans le nœud de l'entreprise (décision du 20/12/2026) : ce n'est pas
  // un texte de la fiche. Toute autre adresse reste lue.
  const sieges = new Set(
    noeuds.filter((n) => /\/#organization$/.test(n["@id"] ?? "")).map((n) => n.address),
  );
  const donnees = noeuds
    .filter((noeud) => !sieges.has(noeud))
    .flatMap((noeud) =>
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

const sansCode = (html) =>
  html.replace(/<!--[\s\S]*?-->/g, "").replace(/<(script|style|template)\b[\s\S]*?<\/\1>/gi, "");

/**
 * Directives d'indexation : `[{ robot, directive }]`, `robot` valant « * » pour tous.
 * Balises `<meta name="robots">` (ou au nom d'un robot) et en-tête `X-Robots-Tag`.
 */
function lireDirectives(html, robotsEnTete) {
  const connus = ["robots", "googlebot", "googlebot-image", ...ROBOTS_IA].map((r) =>
    r.toLowerCase(),
  );
  const directives = [];
  const ajouter = (robot, liste) => {
    for (const brut of liste.split(",")) {
      const directive = brut.trim().toLowerCase();
      if (directive) directives.push({ robot: robot === "robots" ? "*" : robot, directive });
    }
  };
  for (const [balise] of sansCode(html).matchAll(/<meta\b[^>]*>/gi)) {
    const nom = (attribut(balise, "name") ?? "").toLowerCase();
    if (connus.includes(nom)) ajouter(nom, decoder(attribut(balise, "content") ?? ""));
  }
  // « noindex, nofollow » vaut pour tous ; « gptbot: noindex, nofollow » pour un seul robot,
  // jusqu'au prochain nom. « max-image-preview: none » n'est pas un nom de robot.
  let robot = "robots";
  for (const morceau of (robotsEnTete ?? "").split(",")) {
    const [, nom, reste] = morceau.match(/^\s*([\w-]+)\s*:\s*(.*)$/) ?? [];
    if (nom && connus.includes(nom.toLowerCase())) robot = nom.toLowerCase();
    ajouter(robot, nom && connus.includes(nom.toLowerCase()) ? reste : morceau);
  }
  return directives;
}

const INTERDIT = ["noindex", "none"];
const INTERDIT_IA = [...INTERDIT, "noai", "noimageai"];

/** Groupes d'un robots.txt : `[{ agents, regles: [{ permis, motif }] }]`. */
export function lireRobotsTxt(texte) {
  const groupes = [];
  let courant = null;
  let enTete = false;
  for (const ligne of texte.replace(/^\uFEFF/, "").split(/\r\n|\r|\n/)) {
    const [, champ, valeur] = ligne.replace(/#.*$/, "").match(/^\s*([\w-]+)\s*:\s*(.*?)\s*$/) ?? [];
    if (!champ) continue;
    const nom = champ.toLowerCase();
    if (nom === "user-agent") {
      if (!enTete) groupes.push((courant = { agents: [], regles: [] }));
      courant.agents.push(valeur.toLowerCase());
      enTete = true;
    } else if (nom === "allow" || nom === "disallow") {
      enTete = false;
      // « Disallow: » vide n'interdit rien.
      if (courant && valeur) courant.regles.push({ permis: nom === "allow", motif: valeur });
    }
  }
  return groupes;
}

/**
 * Règle de la RFC 9309 : les groupes au nom du robot, sinon ceux de « * » ; le motif le plus
 * long l'emporte, et « Allow » gagne à égalité.
 */
export function robotAutorise(groupes, robot, chemin) {
  const nommes = groupes.filter((g) => g.agents.includes(robot.toLowerCase()));
  const retenus = nommes.length > 0 ? nommes : groupes.filter((g) => g.agents.includes("*"));
  let meilleure = null;
  for (const regle of retenus.flatMap((g) => g.regles)) {
    const ancre = regle.motif.endsWith("$");
    const corps = (ancre ? regle.motif.slice(0, -1) : regle.motif)
      .split("*")
      .map((m) => m.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
      .join(".*");
    if (!new RegExp(`^${corps}${ancre ? "$" : ""}`).test(chemin)) continue;
    const longueur = regle.motif.length;
    if (
      meilleure === null ||
      longueur > meilleure.longueur ||
      (longueur === meilleure.longueur && regle.permis)
    ) {
      meilleure = { longueur, permis: regle.permis };
    }
  }
  return meilleure?.permis ?? true;
}

function robotsRefuses(groupes, url) {
  const { pathname, search } = new URL(url);
  return ROBOTS_IA.filter((robot) => !robotAutorise(groupes, robot, pathname + search));
}

/**
 * Lit un fichier image sans le décoder : format, dimensions, et preuve qu'il est complet (la
 * taille écrite dans le fichier ou sa marque de fin). `null` si ce n'est pas une image connue.
 */
export function lireImage(octets) {
  const o = Buffer.from(octets);
  const mot = (debut) => o.toString("latin1", debut, debut + 4);

  if (o.length >= 30 && mot(0) === "RIFF" && mot(8) === "WEBP") {
    const complet = o.length >= o.readUInt32LE(4) + 8;
    const type = mot(12);
    if (type === "VP8X") {
      return {
        format: "webp",
        complet,
        largeur: 1 + o.readUIntLE(24, 3),
        hauteur: 1 + o.readUIntLE(27, 3),
      };
    }
    if (type === "VP8L" && o[20] === 0x2f) {
      const bits = o.readUInt32LE(21);
      return {
        format: "webp",
        complet,
        largeur: 1 + (bits & 0x3fff),
        hauteur: 1 + ((bits >>> 14) & 0x3fff),
      };
    }
    if (type === "VP8 " && o.readUIntBE(23, 3) === 0x9d012a) {
      return {
        format: "webp",
        complet,
        largeur: o.readUInt16LE(26) & 0x3fff,
        hauteur: o.readUInt16LE(28) & 0x3fff,
      };
    }
    return null;
  }
  if (o.length >= 24 && o.readUInt32BE(0) === 0x89504e47) {
    return {
      format: "png",
      complet: o.includes("IEND", o.length - 12, "latin1"),
      largeur: o.readUInt32BE(16),
      hauteur: o.readUInt32BE(20),
    };
  }
  if (o.length >= 4 && o.readUInt16BE(0) === 0xffd8) {
    let i = 2;
    while (i + 9 < o.length && o[i] === 0xff) {
      const marque = o[i + 1];
      if (marque >= 0xc0 && marque <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marque)) {
        return {
          format: "jpeg",
          complet: o.includes(Buffer.from([0xff, 0xd9]), Math.max(0, o.length - 64)),
          largeur: o.readUInt16BE(i + 7),
          hauteur: o.readUInt16BE(i + 5),
        };
      }
      i += 2 + o.readUInt16BE(i + 2);
    }
  }
  return null;
}

/** Analyse pure du fichier d'une image. `attendu` : dimensions déclarées par la fiche. */
export function analyserImage({ url, statut, type, octets, attendu, robotsEnTete = null }) {
  const problemes = [];
  const noter = (code, detail) => problemes.push({ code, detail: `${detail} (${url})` });
  if (statut !== 200) {
    noter("image-statut", `HTTP ${statut} au lieu de 200`);
    return problemes;
  }
  // Un en-tête posé sur le fichier retire l'image des moteurs, même si sa page est saine.
  const refus = lireDirectives("", robotsEnTete).filter((d) => INTERDIT_IA.includes(d.directive));
  if (refus.length > 0) {
    noter("image-noindex", refus.map((d) => `${d.robot} : ${d.directive}`).join(", "));
  }
  if (!/^image\//i.test(type ?? "")) noter("image-type", `servie en « ${type ?? "sans type"} »`);
  const lue = lireImage(octets);
  if (lue === null) {
    noter("image-illisible", "ni WebP, ni PNG, ni JPEG lisible");
    return problemes;
  }
  if (!lue.complet) noter("image-tronquee", `fichier ${lue.format} incomplet`);
  if (
    attendu?.largeur > 0 &&
    attendu?.hauteur > 0 &&
    (attendu.largeur !== lue.largeur || attendu.hauteur !== lue.hauteur)
  ) {
    noter(
      "image-dimensions",
      `${lue.largeur} × ${lue.hauteur} dans le fichier, ` +
        `${attendu.largeur} × ${attendu.hauteur} dans la fiche`,
    );
  }
  return problemes;
}

const nombre = (valeur) => Number(valeur?.value ?? valeur) || 0;

/** L'ImageObject de la fiche elle-même (le logo du site est aussi un ImageObject). */
function imageDeFiche(url, noeuds) {
  return noeuds.find(
    (n) =>
      [n["@type"]].flat().includes("ImageObject") && n["@id"] === `${url}#image` && n.contentUrl,
  );
}

/** Fichier et dimensions déclarés par la fiche, ou `null`. */
export function lireImageDeclaree(url, html) {
  const image = imageDeFiche(url, lireJsonLd(html).noeuds);
  return image
    ? {
        url: String(image.contentUrl),
        largeur: nombre(image.width),
        hauteur: nombre(image.height),
      }
    : null;
}

/** Ce que toute page annoncée par un plan du site doit respecter. */
export function analyserPage({ url, statut, robotsEnTete, html, robotsTxt = null }) {
  const problemes = [];
  const noter = (code, detail) => problemes.push({ code, detail });

  if (statut !== 200) {
    noter("statut", `HTTP ${statut} au lieu de 200`);
    return problemes;
  }
  const propre = sansCode(html);

  const titres = [...propre.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)].map((m) =>
    decoder(m[1].replace(/<[^>]*>/g, " ")).trim(),
  );
  if (titres.length !== 1) noter("h1", `${titres.length} h1 au lieu d'un seul`);
  else if (titres[0] === "") noter("h1", "h1 vide");

  const canoniques = [...propre.matchAll(/<link\b[^>]*>/gi)]
    .map(([balise]) => balise)
    .filter((balise) => /^canonical$/i.test(attribut(balise, "rel") ?? ""))
    .map((balise) => decoder(attribut(balise, "href") ?? ""));
  if (canoniques.length !== 1) {
    noter("canonique", `${canoniques.length} canonique(s) au lieu d'une seule`);
  } else if (canoniques[0] !== url) {
    noter("canonique", `pointe vers « ${canoniques[0]} »`);
  }

  // Toute page annoncée par un plan du site doit être indexable.
  const directives = lireDirectives(html, robotsEnTete);
  const ia = ROBOTS_IA.map((r) => r.toLowerCase());
  if (directives.some((d) => !ia.includes(d.robot) && INTERDIT.includes(d.directive))) {
    noter("noindex", "noindex sur une page du plan du site");
  }
  const refus = directives.filter(
    (d) =>
      (ia.includes(d.robot) && INTERDIT_IA.includes(d.directive)) ||
      /^no(?:image)?ai$/.test(d.directive),
  );
  if (refus.length > 0) {
    noter("robots-ia", refus.map((d) => `${d.robot} : ${d.directive}`).join(", "));
  }
  if (robotsTxt !== null) {
    const bloques = robotsRefuses(robotsTxt, url);
    if (bloques.length > 0) {
      noter("robots-ia", `robots.txt interdit la page à ${bloques.join(", ")}`);
    }
  }

  const { noeuds, illisibles } = lireJsonLd(html);
  if (illisibles > 0) noter("json-ld", `${illisibles} bloc(s) JSON-LD illisible(s)`);
  else if (noeuds.length === 0) noter("json-ld", "aucune donnée structurée");

  return problemes;
}

/** Une question au moins sous le titre « Questions fréquentes » (`<dl>` ou `<details>`). */
function aUneFaqVisible(html) {
  const propre = sansCode(html);
  for (const titre of propre.matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>/gi)) {
    const texte = decoder(titre[1].replace(/<[^>]*>/g, ""))
      .replace(/\s+/g, " ")
      .trim();
    if (!/^questions fréquentes$/i.test(texte)) continue;
    const [section] = propre.slice(titre.index + titre[0].length).split(/<\/section>|<h2\b/i, 1);
    return [...section.matchAll(/<(dt|summary)\b[^>]*>([\s\S]*?)<\/\1>/gi)].some(
      ([, , question]) => question.replace(/<[^>]*>/g, "").trim() !== "",
    );
  }
  return false;
}

/** Champs sans lesquels l'image de la fiche est mal décrite aux moteurs. */
const CHAMPS_IMAGE = ["name", "description", "width", "height", "creator", "copyrightNotice"];

/**
 * Analyse pure d'une fiche : les règles de toute page, puis celles de la galerie. Rend la liste
 * des problèmes (vide = fiche saine). `imagesDuPlan` : les `<image:loc>` annoncées pour elle.
 */
export function analyserFiche({ url, statut, robotsEnTete, html, robotsTxt, imagesDuPlan = [] }) {
  const problemes = analyserPage({ url, statut, robotsEnTete, html, robotsTxt });
  const noter = (code, detail) => problemes.push({ code, detail });
  if (statut !== 200) return problemes;

  const { noeuds } = lireJsonLd(html);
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

  const image = imageDeFiche(url, noeuds);
  if (!image) {
    noter("image-object", "pas d'ImageObject de la fiche (@id …#image avec contentUrl)");
  } else {
    // Image faite par IA : aucune licence annoncée, donc aucun « © » à exiger.
    const sansLicence =
      !image.license && String(image.digitalSourceType ?? "").endsWith("trainedAlgorithmicMedia");
    const absents = CHAMPS_IMAGE.filter(
      (champ) => !image[champ] && !(sansLicence && champ === "copyrightNotice"),
    );
    if (absents.length > 0) noter("image-object", `champ(s) absent(s) : ${absents.join(", ")}`);
    // Google demande les deux ensemble ; une image réservée n'a ni l'un ni l'autre.
    if (Boolean(image.license) !== Boolean(image.acquireLicensePage)) {
      noter("licence", "license et acquireLicensePage doivent aller ensemble");
    }
    if (imagesDuPlan.length > 0 && !imagesDuPlan.includes(image.contentUrl)) {
      noter("image-plan-du-site", `le plan du site annonce « ${imagesDuPlan.join(", ")} »`);
    }
    if (robotsTxt && new URL(image.contentUrl, url).origin === new URL(url).origin) {
      const bloques = robotsRefuses(robotsTxt, new URL(image.contentUrl, url));
      if (bloques.length > 0) {
        noter("robots-ia", `robots.txt interdit l'image à ${bloques.join(", ")}`);
      }
    }
  }
  if (deType("BreadcrumbList").length === 0) noter("fil-ariane", "pas de BreadcrumbList");
  const faqPages = deType("FAQPage").length;
  if (faqPages > 1) noter("faqpage-multiple", `${faqPages} FAQPage`);
  if (!aUneFaqVisible(html)) noter("faq-absente", "pas de FAQ visible avec une question");

  return problemes;
}

/** Lecteur HTTP : GET seulement, `delaiMs` d'attente entre deux requêtes d'une même file. */
function creerLecteur({ fetch, delaiMs }) {
  return function ouvrirFile() {
    let premiere = true;
    return async function lire(url, { corps = "texte", agent = AGENT } = {}) {
      if (!premiere) await new Promise((suite) => setTimeout(suite, delaiMs));
      premiere = false;
      const reponse = await fetch(url, {
        method: "GET",
        redirect: "manual",
        headers: { "user-agent": agent },
        signal: AbortSignal.timeout(ATTENTE_MAX_MS),
      });
      const commun = {
        statut: reponse.status,
        robotsEnTete: reponse.headers.get("x-robots-tag"),
        type: reponse.headers.get("content-type"),
      };
      return corps === "octets"
        ? { ...commun, octets: new Uint8Array(await reponse.arrayBuffer()) }
        : { ...commun, html: await reponse.text() };
    };
  };
}

const messageDe = (erreur) => String(erreur?.message ?? erreur);

/**
 * Toutes les entrées des plans du site, sans doublon (dates et images réunies).
 * `echec(url, problemes)` est appelé pour chaque plan illisible.
 *
 * @param {{
 *   base?: string,
 *   delaiMs?: number,
 *   fetch?: typeof globalThis.fetch,
 *   echec?: (url: string, problemes: { code: string, detail: string }[]) => void,
 * }} [options]
 * @returns {Promise<{ loc: string, lastmod?: string, images: string[] }[]>}
 */
export async function lirePlans({
  base = BASE_PAR_DEFAUT,
  delaiMs = DELAI_PAR_DEFAUT_MS,
  fetch = globalThis.fetch,
  echec = () => {},
} = {}) {
  const lire = creerLecteur({ fetch, delaiMs })();
  async function lirePlan(url) {
    try {
      const { statut, html } = await lire(url);
      if (statut === 200) return html;
      echec(url, [{ code: "plan-du-site", detail: `HTTP ${statut}` }]);
    } catch (erreur) {
      echec(url, [{ code: "plan-du-site", detail: messageDe(erreur) }]);
    }
    return "";
  }

  const entrees = new Map();
  for (const plan of extraireLocs(await lirePlan(`${base}/sitemap-index.xml`))) {
    for (const entree of extraireEntrees(await lirePlan(plan))) {
      const connue = entrees.get(entree.loc);
      if (!connue) entrees.set(entree.loc, entree);
      else {
        connue.images = [...new Set([...connue.images, ...entree.images])];
        connue.lastmod ??= entree.lastmod;
      }
    }
  }
  return [...entrees.values()];
}

/**
 * Parcours complet. `fetch` et `journal` sont injectables pour les tests. `entrees` : liste déjà
 * lue (sinon les plans du site sont lus). Rend aussi `saines`, les adresses sans aucun problème.
 *
 * @param {{
 *   base?: string,
 *   portee?: "galerie" | "tout",
 *   delaiMs?: number,
 *   parallele?: number,
 *   limite?: number,
 *   entrees?: ReadonlyArray<{ loc: string, images?: string[] }> | null,
 *   fetch?: typeof globalThis.fetch,
 *   journal?: (ligne: string) => void,
 * }} [options]
 */
export async function controler({
  base = BASE_PAR_DEFAUT,
  portee = "galerie",
  delaiMs = DELAI_PAR_DEFAUT_MS,
  parallele = PARALLELE_PAR_DEFAUT,
  limite = Infinity,
  entrees = null,
  fetch = globalThis.fetch,
  journal = console.log,
} = {}) {
  const echecs = [];
  const avertissements = [];
  const saines = [];
  const ouvrirFile = creerLecteur({ fetch, delaiMs });
  const lire = ouvrirFile();

  const echec = (url, problemes) => {
    echecs.push({ url, problemes });
    journal(`ÉCHEC ${url}`);
    for (const p of problemes) journal(`  - ${p.code} : ${p.detail}`);
  };

  let robotsTxt = null;
  try {
    const { statut, html } = await lire(`${base}/robots.txt`);
    if (statut === 200) robotsTxt = lireRobotsTxt(html);
    else echec(`${base}/robots.txt`, [{ code: "robots-txt", detail: `HTTP ${statut}` }]);
  } catch (erreur) {
    echec(`${base}/robots.txt`, [{ code: "robots-txt", detail: messageDe(erreur) }]);
  }

  const annoncees = entrees ?? (await lirePlans({ base, delaiMs, fetch, echec }));
  const retenues =
    portee === "tout" ? annoncees : annoncees.filter((e) => estDeLaGalerie(e.loc, base));

  // Zéro fiche trouvée ne vaut pas « tout va bien » (une liste fournie peut n'en avoir aucune).
  if (entrees === null && !retenues.some((e) => estUneFiche(e.loc, base))) {
    echec(base, [{ code: "aucune-fiche", detail: "aucune fiche dans les plans du site" }]);
  }

  const aVisiter = retenues.slice(0, limite);
  let images = 0;
  let temoin = null;

  async function visiter({ loc: url, images: imagesDuPlan }, lireDansLaFile) {
    try {
      const reponse = await lireDansLaFile(url);
      if (!estUneFiche(url, base)) {
        return analyserPage({ url, robotsTxt, ...reponse });
      }
      const problemes = analyserFiche({ url, robotsTxt, imagesDuPlan, ...reponse });
      const declaree = reponse.statut === 200 ? lireImageDeclaree(url, reponse.html) : null;
      if (declaree) {
        const fichier = new URL(declaree.url, url).href;
        images += 1;
        try {
          const lue = await lireDansLaFile(fichier, { corps: "octets" });
          problemes.push(...analyserImage({ url: fichier, attendu: declaree, ...lue }));
        } catch (erreur) {
          problemes.push({ code: "image-reseau", detail: `${messageDe(erreur)} (${fichier})` });
        }
        if (problemes.length === 0) temoin ??= { page: url, image: fichier };
      }
      return problemes;
    } catch (erreur) {
      return [{ code: "reseau", detail: messageDe(erreur) }];
    }
  }

  let suivante = 0;
  async function file() {
    const lireDansLaFile = ouvrirFile();
    while (suivante < aVisiter.length) {
      const entree = aVisiter[suivante++];
      const problemes = await visiter(entree, lireDansLaFile);
      if (problemes.length > 0) echec(entree.loc, problemes);
      else saines.push(entree.loc);
    }
  }
  await Promise.all(Array.from({ length: Math.min(parallele, aVisiter.length) }, file));

  // robots.txt peut autoriser un robot que le pare-feu refuse : on relit UNE fiche et son image
  // sous le nom de chaque robot. Un pare-feu a le droit de refuser un faux robot (nous) : c'est
  // donc un avertissement à vérifier, pas un échec.
  if (temoin !== null) {
    for (const robot of ROBOTS_IA) {
      for (const url of [temoin.page, temoin.image]) {
        try {
          const { statut } = await lire(url, {
            corps: "octets",
            agent: `Mozilla/5.0 (compatible; ${robot}/1.0)`,
          });
          if (statut !== 200) avertissements.push({ robot, url, detail: `HTTP ${statut}` });
        } catch (erreur) {
          avertissements.push({ robot, url, detail: messageDe(erreur) });
        }
      }
    }
    for (const a of avertissements) journal(`À VÉRIFIER ${a.robot} : ${a.detail} sur ${a.url}`);
  }

  const parCode = {};
  for (const { problemes } of echecs) {
    for (const code of new Set(problemes.map((p) => p.code))) {
      parCode[code] = (parCode[code] ?? 0) + 1;
    }
  }
  journal(
    `\n${aVisiter.length} page(s) visitée(s) sur ${retenues.length}, ${images} image(s) lue(s), ` +
      `${echecs.length} échec(s), ${avertissements.length} avertissement(s).`,
  );
  if (aVisiter.length < retenues.length) journal("Contrôle PARTIEL (--limite).");
  if (temoin === null) journal("Robots d'IA NON essayés un par un : aucune fiche saine.");
  for (const [code, total] of Object.entries(parCode)) journal(`  ${code} : ${total}`);

  return {
    code: echecs.length > 0 ? 1 : 0,
    visitees: aVisiter.length,
    images,
    saines,
    echecs,
    avertissements,
  };
}

function lireOptions(arguments_) {
  const options = {};
  for (const argument of arguments_) {
    const [, nom, valeur] = argument.match(/^--(base|portee|delai|parallele|limite)=(.+)$/) ?? [];
    if (!nom) throw new Error(`argument inconnu : ${argument}`);
    if (nom === "base") options.base = valeur.replace(/\/+$/, "");
    else if (nom === "portee") {
      if (valeur !== "galerie" && valeur !== "tout") {
        throw new Error("--portee attend « galerie » ou « tout »");
      }
      options.portee = valeur;
    } else if (!/^\d+$/.test(valeur) || Number(valeur) === 0) {
      throw new Error(`--${nom} attend un entier positif`);
    } else if (nom === "delai") options.delaiMs = Math.max(DELAI_MINIMAL_MS, Number(valeur));
    else if (nom === "parallele") options.parallele = Math.min(PARALLELE_MAX, Number(valeur));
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

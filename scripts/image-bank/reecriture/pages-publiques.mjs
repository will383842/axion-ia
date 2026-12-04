// G9-11 (PR-3) : lecture des PAGES PUBLIQUES de la galerie (aucun accès base).

import { REDIRECTIONS_DOUBLONS } from "../../../src/lib/galerie/redirections-g9-3.ts";
import { getVilleCore } from "../../../src/content/villes/core.ts";
import { MODULES } from "../../../src/server/image-bank/taxonomy.ts";

import { ORIGINE_SITE, attendre, enParallele, texteImageDe } from "./commun.mjs";

export const SITEMAP_IMAGES_FR = `${ORIGINE_SITE}/sitemaps/images-fr.xml`;
const AGENT = "axion-galerie-reecriture";

/** Seul le site est lu : toute autre adresse est refusée. */
export async function telecharger(url, { accept = "text/html", essais = 3 } = {}) {
  const adresse = new URL(url, ORIGINE_SITE);
  if (adresse.origin !== ORIGINE_SITE) throw new Error(`Adresse hors du site : ${adresse.host}`);
  let derniere = null;
  for (let essai = 0; essai < essais; essai++) {
    try {
      const reponse = await fetch(adresse, {
        headers: { accept, "user-agent": AGENT },
        signal: AbortSignal.timeout(60_000),
      });
      if (reponse.ok) return reponse;
      derniere = new Error(`HTTP ${reponse.status} sur ${adresse.pathname}`);
      if (reponse.status === 404) break;
    } catch (erreur) {
      derniere = erreur;
    }
    await attendre(3_000 * (essai + 1));
  }
  throw derniere;
}

/** Les slugs des fiches FR du plan du site, sans les doublons redirigés (G9-3). */
export function slugsDuSitemap(xml) {
  const trouves = [...xml.matchAll(/<loc>\s*https:\/\/axion-ia\.com\/fr\/galerie\/([^<\s/]+)/g)];
  return [...new Set(trouves.map((m) => m[1]))]
    .filter((slug) => !Object.hasOwn(REDIRECTIONS_DOUBLONS, slug))
    .sort();
}

const ENTITES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

export function decoder(texte) {
  return String(texte ?? "").replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (tout, code) => {
    if (code[0] !== "#") return ENTITES[code.toLowerCase()] ?? tout;
    const hexa = code[1].toLowerCase() === "x";
    return String.fromCodePoint(parseInt(code.slice(hexa ? 2 : 1), hexa ? 16 : 10));
  });
}

export const texteSeul = (html) =>
  decoder(
    String(html ?? "")
      .replace(/<!--[\s\S]*?-->/g, "")
      .replace(/<(script|style)[\s\S]*?<\/\1>/g, " ")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/\s+/g, " ")
    .trim();

const premier = (html, motif) => texteSeul(motif.exec(html)?.[1] ?? "");

/** La valeur d'une balise `<meta>` repérée par `name` ou `property`. */
function meta(html, cle) {
  const motif = new RegExp(`<meta (?:name|property)="${cle}" content="([^"]*)"`);
  return decoder(motif.exec(html)?.[1] ?? "");
}

/** Tous les nœuds JSON-LD ; un script illisible lève. */
export function noeudsJsonLd(html) {
  const scripts = html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g);
  return [...scripts].flatMap((m) => {
    const donnees = JSON.parse(m[1]);
    return donnees["@graph"] ?? [donnees];
  });
}

export const noeudImage = (noeuds) =>
  noeuds.find((n) => n["@type"] === "ImageObject" && String(n["@id"] ?? "").endsWith("#image"));

export function faqVisible(html) {
  const paires = html.matchAll(/<dt[^>]*>([\s\S]*?)<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/g);
  const questions = [];
  for (const [, question, reponse] of paires) {
    const q = texteSeul(question);
    if (q.endsWith("?")) questions.push({ question: q, reponse: texteSeul(reponse) });
  }
  return questions;
}

const enSlug = (texte) =>
  texte
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** La ville de l'image : son lieu déclaré, sinon son slug pour le module « ville ». */
export function trouverVille(slug, module, lieu) {
  const declaree = enSlug(String(lieu ?? "").split(",")[0]);
  if (declaree && getVilleCore(declaree)) return declaree;
  if (module !== "ville") return null;
  const mots = slug.split("-");
  let meilleure = null;
  for (let debut = 0; debut < mots.length; debut++) {
    for (let fin = mots.length; fin > debut; fin--) {
      const candidat = mots.slice(debut, fin).join("-");
      if (candidat.length > (meilleure?.length ?? 3) && getVilleCore(candidat))
        meilleure = candidat;
    }
  }
  return meilleure;
}

export function analyserPage(slug, html) {
  const noeud = noeudImage(noeudsJsonLd(html)) ?? {};
  const categorie = meta(html, "category");
  const moduleImage = MODULES.includes(categorie) ? categorie : "graphique";
  const lieu = noeud.contentLocation?.name ?? "";
  const hero = /<picture>[\s\S]*?<img([^>]*)>/.exec(html)?.[1] ?? "";
  const attribut = (nom) => decoder(new RegExp(` ${nom}="([^"]*)"`).exec(hero)?.[1] ?? "");
  return {
    slug,
    module: moduleImage,
    villeSlug: trouverVille(slug, moduleImage, lieu),
    lieu,
    imageUrl: attribut("src"),
    texteImage: texteImageDe({ texteImage: noeud.text }),
    actuel: {
      title: premier(html, /<h1[^>]*>([\s\S]*?)<\/h1>/),
      alt: attribut("alt"),
      caption: premier(html, /<figcaption[^>]*>([\s\S]*?)<\/figcaption>/),
      description: premier(html, /<p class="image-description[^"]*">([\s\S]*?)<\/p>/),
      aiSummary: premier(html, /<p class="image-about[^"]*">([\s\S]*?)<\/p>/),
      metaTitle: premier(html, /<title>([\s\S]*?)<\/title>/),
      metaDescription: meta(html, "description"),
      motsCles: meta(html, "keywords"),
      faq: faqVisible(html),
    },
  };
}

/** L'inventaire des fiches publiées, lu sur le site. */
export async function inventorier({ parallele = 4 } = {}) {
  const sitemap = await (await telecharger(SITEMAP_IMAGES_FR, { accept: "text/xml" })).text();
  const slugs = slugsDuSitemap(sitemap);
  if (slugs.length === 0) throw new Error("Aucune fiche dans le plan du site d'images");
  const fiches = [];
  const illisibles = [];
  await enParallele(slugs, parallele, async (slug) => {
    try {
      const html = await (await telecharger(`/fr/galerie/${slug}`)).text();
      fiches.push(analyserPage(slug, html));
    } catch (erreur) {
      illisibles.push({ slug, erreur: String(erreur.message ?? erreur) });
    }
  });
  fiches.sort((a, b) => a.slug.localeCompare(b.slug));
  return { fiches, illisibles, attendues: slugs.length };
}

const TYPES_IMAGE = ["image/webp", "image/jpeg", "image/png", "image/gif"];
const OCTETS_MAX = 3_500_000;

/**
 * L'image publique en bloc « image » de l'API (réduite si elle est trop lourde).
 * `largeur` : demande d'emblée une vignette (le pilote en reçoit jusqu'à 30).
 */
export async function blocImage(fiche, { largeur } = {}) {
  const source = new URL(fiche.imageUrl, ORIGINE_SITE);
  const reduite = (w) =>
    `/_next/image?url=${encodeURIComponent(source.pathname + source.search)}&w=${w}&q=75`;
  let reponse = await telecharger(largeur ? reduite(largeur) : source.href, {
    accept: "image/webp",
  });
  let octets = Buffer.from(await reponse.arrayBuffer());
  if (octets.length > OCTETS_MAX) {
    reponse = await telecharger(reduite(1200), { accept: "image/webp" });
    octets = Buffer.from(await reponse.arrayBuffer());
  }
  const type = (reponse.headers.get("content-type") ?? "").split(";")[0];
  if (!TYPES_IMAGE.includes(type)) throw new Error(`Type d'image refusé : ${type}`);
  return {
    type: "image",
    source: { type: "base64", media_type: type, data: octets.toString("base64") },
  };
}

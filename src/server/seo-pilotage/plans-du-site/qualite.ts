/**
 * Qualité du contenu des plans (P-sitemap-7) : détecteurs PURS (aucun réseau, base ni variable d'environnement).
 * Des chemins de plans publics, des adresses publiques et des nombres seulement.
 *
 * Défauts cherchés : adresse présente dans deux plans de pages ; `hreflang` composé (`fr-FR`) au lieu de `fr` ;
 * image hors de nos hôtes ou servie par l'optimiseur `/_next/image` ; plus de 1 000 images pour une même page ;
 * `loc` non canonique (hôte `www`, barre finale, requête, ancre, http, majuscule, plus de 2 048 caractères) ;
 * balises ignorées par Google encore émises (`image:caption`, `image:title`, `image:license`,
 * `image:geo_location`, `changefreq`, `priority`).
 */
import { decoderEntites, normaliserUrl } from "../coherence-plan/analyser";

export const IMAGES_PAR_PAGE_MAX = 1_000;
export const LOC_LONGUEUR_MAX = 2_048;
const HOTES_NOS = new Set(["axion-ia.com", "www.axion-ia.com"]);
/** Images des offres d'emploi (carrières) : comptées à part, sans alerte, tant que leur retrait n'est pas décidé. */
const HOTES_UNSPLASH = /(^|\.)unsplash\.com$/i;
/** Balises que Google ignore (poids seulement) ; leur retrait est porté par un autre chantier : compté, sans alerte. */
const BALISES_IGNOREES =
  /<(image:caption|image:title|image:license|image:geo_location|changefreq|priority)\b/gi;

export type MotifQualite =
  | "doublon_entre_plans"
  | "hreflang_compose"
  | "image_hors_hote"
  | "image_unsplash"
  | "balise_ignoree"
  | "image_via_optimiseur"
  | "trop_d_images"
  | "loc_non_canonique";

export interface DefautQualite {
  readonly motif: MotifQualite;
  readonly chemin: string;
  /** Adresse publique ou valeur en cause (jamais de donnée perso). */
  readonly exemple: string;
  readonly nombre: number;
}

const bloc = (xml: string) => [...xml.matchAll(/<url\b[\s\S]*?<\/url>/gi)].map((m) => m[0]);
const locDe = (b: string) => {
  const m = /<loc>\s*([^<]+?)\s*<\/loc>/i.exec(b);
  return m?.[1] ? decoderEntites(m[1]) : null;
};
const imagesDe = (b: string) =>
  [...b.matchAll(/<image:loc>\s*([^<]+?)\s*<\/image:loc>/gi)].map((m) => decoderEntites(m[1]!));

/** `loc` canonique : https, hôte nu `axion-ia.com`, sans ancre ni requête, barre finale seulement à la racine. */
export function locEstCanonique(loc: string): boolean {
  let u: URL;
  try {
    u = new URL(loc);
  } catch {
    return false;
  }
  if (u.protocol !== "https:" || u.hostname !== "axion-ia.com" || u.port) return false;
  if (u.hash || u.search) return false;
  if (loc.length > LOC_LONGUEUR_MAX || /[A-Z]/.test(u.pathname)) return false;
  return u.pathname === "/" || !u.pathname.endsWith("/");
}

/** Défauts d'UN plan (hors doublons entre plans). */
export function defautsDUnPlan(chemin: string, xml: string): DefautQualite[] {
  const out: DefautQualite[] = [];
  const compte = new Map<MotifQualite, { exemple: string; n: number }>();
  const noter = (motif: MotifQualite, exemple: string) => {
    const c = compte.get(motif);
    if (c) c.n += 1;
    else compte.set(motif, { exemple, n: 1 });
  };
  for (const b of bloc(xml)) {
    const loc = locDe(b);
    if (loc && !locEstCanonique(loc)) noter("loc_non_canonique", loc);
    const images = imagesDe(b);
    if (images.length > IMAGES_PAR_PAGE_MAX) noter("trop_d_images", loc ?? "(sans loc)");
    for (const src of images) {
      let u: URL | null = null;
      try {
        u = new URL(src);
      } catch {
        noter("image_hors_hote", src);
        continue;
      }
      if (HOTES_UNSPLASH.test(u.hostname)) noter("image_unsplash", `${u.hostname}${u.pathname}`);
      else if (!HOTES_NOS.has(u.hostname)) noter("image_hors_hote", `${u.hostname}${u.pathname}`);
      else if (u.pathname.startsWith("/_next/image")) noter("image_via_optimiseur", u.pathname);
    }
  }
  for (const m of xml.matchAll(/hreflang="([^"]+)"/gi)) {
    if (/^[a-z]{2}-[A-Za-z]{2}$/.test(m[1]!)) noter("hreflang_compose", m[1]!);
  }
  for (const m of xml.matchAll(BALISES_IGNOREES)) noter("balise_ignoree", m[1]!);
  for (const [motif, c] of compte) out.push({ motif, chemin, exemple: c.exemple, nombre: c.n });
  return out;
}

/** Adresses présentes dans plus d'un plan DE PAGES (les plans d'images répètent les pages par construction). */
export function doublonsEntrePlans(
  plansDePages: ReadonlyArray<{ readonly chemin: string; readonly xml: string }>,
): DefautQualite[] {
  const vuDans = new Map<string, Set<string>>();
  for (const p of plansDePages) {
    for (const b of bloc(p.xml)) {
      const loc = locDe(b);
      const n = loc ? normaliserUrl(loc) : null;
      if (!n) continue;
      const s = vuDans.get(n) ?? new Set<string>();
      s.add(p.chemin);
      vuDans.set(n, s);
    }
  }
  const parPaire = new Map<string, { exemple: string; n: number }>();
  for (const [adresse, plans] of vuDans) {
    if (plans.size < 2) continue;
    const cle = [...plans].sort().join(" + ");
    const c = parPaire.get(cle);
    if (c) c.n += 1;
    else parPaire.set(cle, { exemple: adresse, n: 1 });
  }
  return [...parPaire].map(([chemin, c]) => ({
    motif: "doublon_entre_plans" as const,
    chemin,
    exemple: c.exemple,
    nombre: c.n,
  }));
}

/**
 * Plan d'images = plan dédié (`images` dans son chemin), qui répète les pages par construction. Un plan de pages
 * qui annote des images (carrières, avis) reste un plan de pages : `/fr/carrieres` en double entre `pages.xml` et
 * `sitemap-carrieres.xml` doit être vu.
 */
export function estPlanDePages(chemin: string): boolean {
  return !/images/i.test(chemin);
}

/**
 * Défauts relevés mais sans alerte : l'optimiseur `/_next/image` est un choix assumé du plan d'images du blog
 * (GEO-101, essai réel en production : 200, image/jpeg). Il reste compté et lisible dans le résumé.
 */
export const MOTIFS_INFO: ReadonlySet<MotifQualite> = new Set([
  "image_via_optimiseur",
  "image_unsplash",
  "balise_ignoree",
]);

export function libelleQualite(m: MotifQualite): string {
  switch (m) {
    case "doublon_entre_plans":
      return "adresses présentes dans deux plans";
    case "hreflang_compose":
      return "hreflang composé (fr-FR au lieu de fr)";
    case "image_hors_hote":
      return "images hors de nos hôtes";
    case "image_unsplash":
      return "images Unsplash (comptées à part, sans alerte tant que leur retrait n'est pas décidé)";
    case "balise_ignoree":
      return "balises ignorées par Google encore émises (image:caption, changefreq…)";
    case "image_via_optimiseur":
      return "images servies par l'optimiseur /_next/image";
    case "trop_d_images":
      return "plus de 1 000 images pour une même page";
    case "loc_non_canonique":
      return "adresses non canoniques dans le plan";
  }
}

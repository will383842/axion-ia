/**
 * Contrôle du balisage SEO réellement servi (audit SEO/GEO § 6, contrôles 1, 2, 4, 5, 6, 14, 15).
 *
 * Fonction pure sur le HTML d'une page d'article : title, méta-description, robots, H1, H2,
 * JSON-LD (champs exigés) et balises de partage. Complète `analyserPageServie` (canonique, image
 * unique, JSON-LD présent) sans la modifier. Lecture seule : rend des écarts, ne bloque rien.
 */
import type { Ecart } from "./controle-page-servie";

export const TITRE_SERVI_MIN = 30;
export const TITRE_SERVI_MAX = 70;
export const DESCRIPTION_SERVIE_MIN = 110;
export const DESCRIPTION_SERVIE_MAX = 160;
export const H2_SERVIS_MIN = 3;
export const H2_SERVIS_MAX = 8;

const MARQUE = "Axion-IA.com";
const TYPES_ARTICLE = new Set(["BlogPosting", "NewsArticle", "Article"]);

function texte(h: string): string {
  return h
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#x27;|&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();
}

function metaContenu(html: string, cle: "name" | "property", valeur: string): string[] {
  const out: string[] = [];
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    const b = m[0];
    const k = new RegExp(`\\b${cle}\\s*=\\s*["']${valeur}["']`, "i").test(b);
    if (!k) continue;
    const c = /\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(b);
    out.push(texte(c?.[1] ?? c?.[2] ?? ""));
  }
  return out;
}

function noeudsJsonLd(html: string): Record<string, unknown>[] {
  const sortie: Record<string, unknown>[] = [];
  const aplatir = (n: unknown): void => {
    if (Array.isArray(n)) return n.forEach(aplatir);
    if (n && typeof n === "object") {
      const o = n as Record<string, unknown>;
      sortie.push(o);
      if (o["@graph"]) aplatir(o["@graph"]);
    }
  };
  for (const m of html.matchAll(
    /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  )) {
    try {
      aplatir(JSON.parse(m[1]!));
    } catch {
      /* illisible : déjà signalé par analyserPageServie */
    }
  }
  return sortie;
}

function aType(n: Record<string, unknown>, types: ReadonlySet<string> | string): boolean {
  const t = n["@type"];
  return (Array.isArray(t) ? t : [t]).some(
    (x) => typeof x === "string" && (typeof types === "string" ? x === types : types.has(x)),
  );
}

const TITRES_HORS_COMPTE = /^(sources?|faq|questions? fréquentes|foire aux questions)\b/i;

/** Écarts de balisage de la page servie. Liste vide = conforme. */
export function analyserBalisageServi(html: string): Ecart[] {
  const ecarts: Ecart[] = [];
  const ajouter = (code: Ecart["code"], detail: string) => ecarts.push({ code, detail });

  // 1. <title>
  const titre = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const t = texte(titre?.[1] ?? "");
  if (!t) ajouter("titre-invalide", "title absent ou vide");
  else {
    if (t.length < TITRE_SERVI_MIN || t.length > TITRE_SERVI_MAX)
      ajouter(
        "titre-invalide",
        `title de ${t.length} caractères (${TITRE_SERVI_MIN}-${TITRE_SERVI_MAX})`,
      );
    if (t.split(MARQUE).length - 1 > 1) ajouter("titre-invalide", "marque en double dans le title");
  }

  // 2. méta-description
  const d = metaContenu(html, "name", "description")[0] ?? "";
  if (!d) ajouter("description-invalide", "méta-description absente ou vide");
  else if (d.length < DESCRIPTION_SERVIE_MIN || d.length > DESCRIPTION_SERVIE_MAX)
    ajouter(
      "description-invalide",
      `méta-description de ${d.length} caractères (${DESCRIPTION_SERVIE_MIN}-${DESCRIPTION_SERVIE_MAX})`,
    );

  // 4. robots : une page de la liste des sitemaps doit être indexable et en grand aperçu
  const robots = (metaContenu(html, "name", "robots")[0] ?? "").toLowerCase();
  if (/noindex|nofollow/.test(robots)) ajouter("robots-invalide", `robots « ${robots} »`);
  else if (!robots.includes("max-image-preview:large"))
    ajouter("robots-invalide", "max-image-preview:large absent");

  // 5. un seul H1
  const h1 = [...html.matchAll(/<h1\b/gi)].length;
  if (h1 !== 1) ajouter("h1-invalide", `${h1} H1`);

  // 6. H2 (hors « Sources » et « FAQ »)
  const h2 = [...html.matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>/gi)]
    .map((m) => texte(m[1]!))
    .filter((x) => x !== "" && !TITRES_HORS_COMPTE.test(x));
  if (h2.length < H2_SERVIS_MIN || h2.length > H2_SERVIS_MAX)
    ajouter("h2-invalide", `${h2.length} H2 (${H2_SERVIS_MIN}-${H2_SERVIS_MAX})`);

  // 14. JSON-LD : champs de l'article, éditeur, fil d'Ariane
  const noeuds = noeudsJsonLd(html);
  const article = noeuds.find((n) => aType(n, TYPES_ARTICLE));
  if (article) {
    const manquants = ["headline", "datePublished", "dateModified", "author", "publisher"].filter(
      (k) => !article[k],
    );
    if (manquants.length > 0)
      ajouter("jsonld-incomplet", `champs absents : ${manquants.join(", ")}`);
  }
  if (noeuds.length > 0 && !noeuds.some((n) => aType(n, "BreadcrumbList")))
    ajouter("jsonld-incomplet", "BreadcrumbList absent");

  // 15. Open Graph / Twitter
  if (metaContenu(html, "name", "twitter:card")[0] !== "summary_large_image")
    ajouter("partage-incomplet", "twitter:card ≠ summary_large_image");
  if (!metaContenu(html, "property", "article:published_time")[0])
    ajouter("partage-incomplet", "article:published_time absent");

  // 12. photo de banque tierce : admise (F122, 19/12/2026) seulement avec le crédit de son
  // photographe (un lien https://unsplash.com/@… par photo distincte servie).
  const photos = new Set(
    [...html.matchAll(/images\.unsplash\.com\/(photo-[\w-]+)/gi)].map((m) => m[1]!.toLowerCase()),
  );
  const hasAnyUnsplash = /images\.unsplash\.com/i.test(html);
  const credits = [...html.matchAll(/href\s*=\s*["']https:\/\/(?:www\.)?unsplash\.com\/@/gi)]
    .length;
  if (hasAnyUnsplash && credits < Math.max(1, photos.size))
    ajouter("image-tierce", "photo images.unsplash.com servie sans crédit du photographe");

  return ecarts;
}

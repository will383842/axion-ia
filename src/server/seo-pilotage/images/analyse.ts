/**
 * Contrôle des métadonnées des images (lot 30) — analyse PURE, sans réseau ni base.
 *
 * Mesure seulement : rien n'écrit de métadonnée, rien ne touche `src/server/image-bank/**`.
 * Entrées : le XML du sitemap images et le HTML public d'une page. Sorties : des CODES de défaut
 * et des nombres. Jamais une URL complète ni un texte d'alternative dans ce qui sort d'ici.
 */

import {
  estFichierFaitParIa,
  imageEstFaiteParIa,
} from "../adaptateur/axion-content-galerie-images-ia";
import { IMAGES_DE_PAGE, srcImageDePage } from "../adaptateur/axion-content-images-de-page";

/**
 * Image faite par IA (liste fermée) : aucune licence, aucune page de licence ni « © » annoncés. Cette
 * absence est voulue, ce n'est pas un défaut.
 */
function sansLicenceVoulue(src: string): boolean {
  const chemin = (src.split(/[?#]/)[0] ?? "").replace(/^https?:\/\/[^/]+/, "");
  if (estFichierFaitParIa(chemin)) return true;
  // Images de page d'origine non prouvée : aucune licence annoncée, voulu aussi.
  if (IMAGES_DE_PAGE.some((i) => srcImageDePage(i) === chemin)) return true;
  const galerie = /^\/images\/([a-z0-9-]+?)(?:-thumb)?\.(?:webp|avif|jpg|png)$/.exec(chemin);
  return imageEstFaiteParIa(galerie?.[1]);
}

export const DEFAUTS_IMAGE = [
  "alt_absent",
  "alt_vide",
  "alt_trop_court",
  "alt_trop_long",
  "alt_nom_fichier",
  "alt_duplique",
  "legende_absente",
  "imageobject_absent",
  "licence_absente",
  "licence_page_absente",
  "auteur_absent",
  "copyright_absent",
  "dimensions_absentes",
  "format_non_moderne",
  // P-images-3 : s'ajoutent aux 14 défauts d'origine, qui ne changent pas.
  "legende_mise_en_situation",
  "alt_genere_par_ia",
  "image_article_trop_petite",
] as const;
export type DefautImage = (typeof DEFAUTS_IMAGE)[number];

export const DEFAUTS_PAGE = [
  "og_image_absente",
  "og_image_inaccessible",
  // P-images-3.
  "image_loc_absente_du_html",
  "og_image_differente_jsonld",
] as const;
export type DefautPage = (typeof DEFAUTS_PAGE)[number];

/** Défauts qui comptent comme « pas de texte alternatif » pour l'alerte. */
export const DEFAUTS_ALT_MANQUANT: readonly DefautImage[] = ["alt_absent", "alt_vide"];

export const MOTS_ALT_MIN = 5;
export const CARACTERES_ALT_MAX = 125;

/** Plans d'images servis par le site, lus EN PLUS de ceux de l'index (un plan servi mais hors index est un défaut). */
export const PLANS_IMAGES_SERVIS: readonly string[] = [
  "/sitemaps/images-fr.xml",
  "/sitemaps/images-en.xml",
  "/sitemaps/images-equipe.xml",
  "/sitemap-images-blog.xml",
  "/sitemap-images-services.xml",
  "/sitemap-images-villes-t1.xml",
  "/sitemap-images-villes-t2.xml",
  "/sitemap-images-villes-t3-t4.xml",
];

/** Article de blog : l'image y doit faire au moins 1200 px de large et 300 000 pixels. */
export const LARGEUR_ARTICLE_MIN = 1200;
export const PIXELS_ARTICLE_MIN = 300_000;

/** Chemins des plans d'images listés par un index (`images-*.xml` ou `sitemap-images-*.xml`). */
export function plansImagesDeIndex(xml: string): string[] {
  const sortie: string[] = [];
  for (const m of xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)) {
    const c = cheminDe(decoder(m[1] ?? ""));
    if (c && /^\/(?:sitemaps\/images-[^/]+|sitemap-images-[^/]+)\.xml$/.test(c)) sortie.push(c);
  }
  return sortie;
}

export interface ImageReleve {
  /** Nom de fichier seulement (jamais l'URL complète). */
  readonly fichier: string;
  readonly defauts: readonly DefautImage[];
}

export interface PageAnalysee {
  readonly images: readonly ImageReleve[];
  /** URL brute de l'og:image, `null` si absente. Sert à la vérification d'accessibilité. */
  readonly ogImage: string | null;
  /** Nombre d'`image:loc` du plan absentes du HTML de la page (0 si aucune liste fournie). */
  readonly locsAbsentes: number;
  /** `true` si l'og:image n'est pas l'image du JSON-LD (les deux doivent exister). */
  readonly ogDiffereJsonLd: boolean;
}

export interface OptionsAnalyse {
  /** Chemin de la page : sert à reconnaître un article (`/blog/`). */
  readonly chemin?: string;
  /** `image:loc` annoncées par les plans d'images pour cette page. */
  readonly locsDuPlan?: readonly string[];
}

/** Pages (chemins) et images listées par un sitemap images. */
export function extraireSitemapImages(
  xml: string,
): ReadonlyArray<{ readonly chemin: string; readonly images: number }> {
  const sortie: { chemin: string; images: number }[] = [];
  for (const m of xml.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
    const bloc = m[1] ?? "";
    const loc = /<loc>\s*([^<\s]+)\s*<\/loc>/.exec(bloc)?.[1];
    if (!loc) continue;
    const chemin = cheminDe(loc);
    if (!chemin) continue;
    sortie.push({ chemin, images: (bloc.match(/<image:image>/g) ?? []).length });
  }
  return sortie;
}

/** Chemin public d'une URL de l'hôte du site (ou d'un chemin déjà relatif) ; sinon `null`. */
export function cheminDe(url: string): string | null {
  if (url.startsWith("/") && !url.startsWith("//")) return url.split(/[?#]/)[0] ?? null;
  try {
    const u = new URL(url);
    if (u.protocol !== "https:") return null;
    return u.pathname;
  } catch {
    return null;
  }
}

function attr(balise: string, nom: string): string | null {
  const m = new RegExp(`\\s${nom}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i").exec(balise);
  if (m) return decoder(m[1] ?? m[2] ?? "");
  return new RegExp(`\\s${nom}(?=[\\s/>])`, "i").test(balise) ? "" : null;
}

function decoder(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function nomFichier(src: string): string {
  const sansRequete = src.split(/[?#]/)[0] ?? "";
  const dernier = sansRequete.split("/").filter(Boolean).pop() ?? "";
  return dernier.slice(0, 120);
}

/** Pour `/_next/image?url=%2Fx%2Fy.webp&w=…`, le fichier réel est dans le paramètre `url`. */
function srcReel(src: string): string {
  if (!/\/_next\/image\?/.test(src)) return src;
  const m = /[?&]url=([^&]+)/.exec(src);
  if (!m?.[1]) return src;
  try {
    return decodeURIComponent(m[1]);
  } catch {
    return src;
  }
}

function sansExtension(nom: string): string {
  return nom.replace(/\.[a-z0-9]{2,5}$/i, "");
}

function normaliser(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function altEstNomFichier(alt: string, fichier: string): boolean {
  const a = normaliser(alt);
  if (!a) return false;
  const f = normaliser(sansExtension(fichier));
  return (
    a === f || a === normaliser(fichier) || /\.(webp|avif|jpe?g|png|gif|svg)$/i.test(alt.trim())
  );
}

interface NoeudImageObject {
  readonly cles: ReadonlySet<string>;
  readonly fichiers: ReadonlySet<string>;
  readonly legende: string;
  readonly largeur: number | null;
  readonly hauteur: number | null;
}

function collecterImageObjects(html: string): NoeudImageObject[] {
  const sortie: NoeudImageObject[] = [];
  const visiter = (n: unknown, profondeur: number): void => {
    if (profondeur > 8 || typeof n !== "object" || n === null) return;
    if (Array.isArray(n)) {
      for (const x of n) visiter(x, profondeur + 1);
      return;
    }
    const o = n as Record<string, unknown>;
    const t = o["@type"];
    const types = Array.isArray(t) ? t : [t];
    if (types.includes("ImageObject")) {
      const cles = new Set<string>();
      for (const [k, v] of Object.entries(o)) {
        if (typeof v === "string" ? v.trim() !== "" : v !== null && v !== undefined) cles.add(k);
      }
      const fichiers = new Set<string>();
      for (const k of ["contentUrl", "url"]) {
        const v = o[k];
        if (typeof v === "string") fichiers.add(nomFichier(srcReel(v)));
      }
      const nb = (v: unknown): number | null => {
        const n = typeof v === "number" ? v : typeof v === "string" ? Number.parseInt(v, 10) : NaN;
        return Number.isFinite(n) && n > 0 ? n : null;
      };
      sortie.push({
        cles,
        fichiers,
        legende: typeof o["caption"] === "string" ? o["caption"] : "",
        largeur: nb(o["width"]),
        hauteur: nb(o["height"]),
      });
    }
    for (const v of Object.values(o)) visiter(v, profondeur + 1);
  };
  for (const m of html.matchAll(
    /<script[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  )) {
    try {
      visiter(JSON.parse(m[1] ?? ""), 0);
    } catch {
      // JSON-LD illisible : ignoré (la mesure du JSON-LD relève d'un autre lot).
    }
  }
  return sortie;
}

const TYPES_NOEUD_PRINCIPAL = /^(?:Article|BlogPosting|Service|Product|Course)$/;

/** Fichiers désignés par la propriété `image` du seul noeud principal (Article, BlogPosting, Service, Product, Course). */
function imagesJsonLd(html: string): Set<string> {
  const fichiers = new Set<string>();
  const ajouter = (v: unknown, profondeur: number): void => {
    if (profondeur > 4 || v === null || v === undefined) return;
    if (typeof v === "string") {
      if (v.trim()) fichiers.add(nomFichier(srcReel(v)));
    } else if (Array.isArray(v)) {
      for (const x of v) ajouter(x, profondeur + 1);
    } else if (typeof v === "object") {
      const o = v as Record<string, unknown>;
      ajouter(o["url"] ?? o["contentUrl"], profondeur + 1);
    }
  };
  // On ne descend que dans les tableaux et `@graph` : un `image` imbriqué (éditeur, auteur…) ne compte pas.
  const visiter = (n: unknown, profondeur: number): void => {
    if (profondeur > 4 || typeof n !== "object" || n === null) return;
    if (Array.isArray(n)) {
      for (const x of n) visiter(x, profondeur + 1);
      return;
    }
    const o = n as Record<string, unknown>;
    const t = o["@type"];
    const types = (Array.isArray(t) ? t : [t]).filter((x): x is string => typeof x === "string");
    if ("image" in o && types.some((x) => TYPES_NOEUD_PRINCIPAL.test(x))) ajouter(o["image"], 0);
    if ("@graph" in o) visiter(o["@graph"], profondeur + 1);
  };
  for (const m of html.matchAll(
    /<script[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  )) {
    try {
      visiter(JSON.parse(m[1] ?? ""), 0);
    } catch {
      // JSON-LD illisible : ignoré.
    }
  }
  return fichiers;
}

/** Noms de fichier des `src`/`srcset` des `<img>` et `<source>` (et rien d'autre dans le HTML). */
function fichiersAffiches(html: string): Set<string> {
  const f = new Set<string>();
  for (const m of html.matchAll(/<(?:img|source)\b[^>]*>/gi)) {
    const balise = m[0];
    const src = attr(balise, "src");
    if (src) f.add(nomFichier(srcReel(src)));
    for (const nom of ["srcset", "data-srcset"]) {
      const ss = attr(balise, nom);
      if (!ss) continue;
      for (const part of ss.split(/,\s*(?=(?:https?:)?\/)/)) {
        const u = part.trim().split(/\s+/)[0];
        if (u) f.add(nomFichier(srcReel(u)));
      }
    }
  }
  return f;
}

function formatModerne(src: string): boolean | null {
  if (/\/_next\/image\?/.test(src)) return true;
  const ext = /\.([a-z0-9]{2,5})$/i.exec((src.split(/[?#]/)[0] ?? "").trim())?.[1]?.toLowerCase();
  if (!ext) return null;
  if (ext === "webp" || ext === "avif" || ext === "svg") return true;
  return false;
}

function metaContent(html: string, propriete: string): string | null {
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    const b = m[0];
    const p = attr(b, "property") ?? attr(b, "name");
    if (p?.toLowerCase() === propriete) {
      const c = attr(b, "content");
      return c && c.trim() ? c.trim() : null;
    }
  }
  return null;
}

/** Analyse le HTML public d'une page. Les images décoratives (`alt=""` + rôle/aria) sont écartées. */
export function analyserPage(html: string, options: OptionsAnalyse = {}): PageAnalysee {
  const chemin = options.chemin ?? "";
  const estArticle = /\/blog\//.test(chemin) && !/\/blog\/categorie(?:\/|$)/.test(chemin);
  const objets = collecterImageObjects(html);
  const figures = [...html.matchAll(/<figure\b[\s\S]*?<\/figure>/gi)].map((m) => m[0]);

  const brutes: { fichier: string; src: string; alt: string | null; balise: string }[] = [];
  for (const m of html.matchAll(/<img\b[^>]*>/gi)) {
    const balise = m[0];
    const src = attr(balise, "src");
    if (!src || src.startsWith("data:")) continue;
    const alt = attr(balise, "alt");
    const decoratif =
      attr(balise, "aria-hidden") === "true" ||
      ["presentation", "none"].includes((attr(balise, "role") ?? "").toLowerCase());
    if (decoratif && (alt === null || alt === "")) continue;
    brutes.push({ fichier: nomFichier(srcReel(src)), src, alt, balise });
  }

  const ldPrincipal = imagesJsonLd(html);

  // Si l'image principale ne correspond à aucun <img>, la première image fait office de hero.
  const heroSansCorrespondance =
    ldPrincipal.size > 0 && !brutes.some((b) => ldPrincipal.has(b.fichier));
  // Dimensions de l'ImageObject désigné par le noeud principal (hero en fill : l'<img> n'en porte pas).
  const objPrincipal = objets.find((o) => [...o.fichiers].some((f) => ldPrincipal.has(f)));

  const comptes = new Map<string, number>();
  for (const b of brutes) {
    const k = normaliser(b.alt ?? "");
    if (k) comptes.set(k, (comptes.get(k) ?? 0) + 1);
  }

  const images: ImageReleve[] = brutes.map((b, i) => {
    const d: DefautImage[] = [];
    if (b.alt === null) d.push("alt_absent");
    else if (b.alt.trim() === "") d.push("alt_vide");
    else {
      const mots = b.alt.trim().split(/\s+/).length;
      if (altEstNomFichier(b.alt, b.fichier)) d.push("alt_nom_fichier");
      else if (mots < MOTS_ALT_MIN) d.push("alt_trop_court");
      if (b.alt.length > CARACTERES_ALT_MAX) d.push("alt_trop_long");
      if ((comptes.get(normaliser(b.alt)) ?? 0) > 1) d.push("alt_duplique");
    }
    const obj = objets.find((o) => o.fichiers.has(b.fichier));
    const figure = figures.find((f) => f.includes(b.balise));
    const legendeHtml = figure ? /<figcaption\b[^>]*>\s*\S/i.test(figure) : false;
    if (!legendeHtml && !obj?.cles.has("caption")) d.push("legende_absente");
    const texteLegende = [
      /<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/i.exec(figure ?? "")?.[1] ?? "",
      obj?.legende ?? "",
    ];
    if (texteLegende.some((t) => /^mise en situation/.test(normaliser(t.replace(/<[^>]*>/g, " ")))))
      d.push("legende_mise_en_situation");
    if (b.alt !== null && normaliser(b.alt).includes("generee par ia")) d.push("alt_genere_par_ia");
    if (estArticle && (ldPrincipal.has(b.fichier) || (heroSansCorrespondance && i === 0))) {
      // Dimensions de l'ImageObject d'abord, celles d'affichage (width/height) en repli.
      const ref = obj ?? (heroSansCorrespondance && i === 0 ? objPrincipal : undefined);
      const l = ref?.largeur || Number.parseInt(attr(b.balise, "width") ?? "", 10) || null;
      const h = ref?.hauteur || Number.parseInt(attr(b.balise, "height") ?? "", 10) || null;
      if (
        (l !== null && l < LARGEUR_ARTICLE_MIN) ||
        (l !== null && h !== null && l * h < PIXELS_ARTICLE_MIN)
      )
        d.push("image_article_trop_petite");
    }
    if (!obj) d.push("imageobject_absent");
    else {
      const voulue = sansLicenceVoulue(srcReel(b.src));
      if (!voulue && !obj.cles.has("license")) d.push("licence_absente");
      if (!voulue && !obj.cles.has("acquireLicensePage")) d.push("licence_page_absente");
      if (!obj.cles.has("creditText")) d.push("auteur_absent");
      if (!voulue && !obj.cles.has("copyrightNotice")) d.push("copyright_absent");
    }
    if (!attr(b.balise, "width") || !attr(b.balise, "height")) d.push("dimensions_absentes");
    if (formatModerne(srcReel(b.src)) === false) d.push("format_non_moderne");
    return { fichier: b.fichier, defauts: d };
  });

  const ogImage = metaContent(html, "og:image");
  const affiches = fichiersAffiches(html);
  const locsAbsentes = (options.locsDuPlan ?? []).filter((loc) => {
    const f = nomFichier(srcReel(decoder(loc)));
    return f !== "" && !affiches.has(f);
  }).length;
  const ld = imagesJsonLd(html);
  // Sur un article, l'og:image est volontairement l'illustration de rubrique (/api/og/article/<rubrique>).
  const ogRubrique = estArticle && ogImage !== null && /\/api\/og\/article\//.test(ogImage);
  // Sur une fiche de la galerie, c'est la carte de partage 1200 × 630 : le JSON-LD garde la vraie image.
  const ogGalerie = ogImage !== null && /\/api\/og\/galerie\//.test(ogImage);
  const ogDiffereJsonLd =
    ogImage !== null &&
    ld.size > 0 &&
    !ogRubrique &&
    !ogGalerie &&
    !ld.has(nomFichier(srcReel(ogImage)));
  return { images, ogImage, locsAbsentes, ogDiffereJsonLd };
}

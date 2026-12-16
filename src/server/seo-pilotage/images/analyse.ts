/**
 * Contrôle des métadonnées des images (lot 30) — analyse PURE, sans réseau ni base.
 *
 * Mesure seulement : rien n'écrit de métadonnée, rien ne touche `src/server/image-bank/**`.
 * Entrées : le XML du sitemap images et le HTML public d'une page. Sorties : des CODES de défaut
 * et des nombres. Jamais une URL complète ni un texte d'alternative dans ce qui sort d'ici.
 */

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
] as const;
export type DefautImage = (typeof DEFAUTS_IMAGE)[number];

export const DEFAUTS_PAGE = ["og_image_absente", "og_image_inaccessible"] as const;
export type DefautPage = (typeof DEFAUTS_PAGE)[number];

/** Défauts qui comptent comme « pas de texte alternatif » pour l'alerte. */
export const DEFAUTS_ALT_MANQUANT: readonly DefautImage[] = ["alt_absent", "alt_vide"];

export const MOTS_ALT_MIN = 5;
export const CARACTERES_ALT_MAX = 125;

export interface ImageReleve {
  /** Nom de fichier seulement (jamais l'URL complète). */
  readonly fichier: string;
  readonly defauts: readonly DefautImage[];
}

export interface PageAnalysee {
  readonly images: readonly ImageReleve[];
  /** URL brute de l'og:image, `null` si absente. Sert à la vérification d'accessibilité. */
  readonly ogImage: string | null;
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
      sortie.push({ cles, fichiers });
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
export function analyserPage(html: string): PageAnalysee {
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

  const comptes = new Map<string, number>();
  for (const b of brutes) {
    const k = normaliser(b.alt ?? "");
    if (k) comptes.set(k, (comptes.get(k) ?? 0) + 1);
  }

  const images: ImageReleve[] = brutes.map((b) => {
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
    if (!obj) d.push("imageobject_absent");
    else {
      if (!obj.cles.has("license")) d.push("licence_absente");
      if (!obj.cles.has("acquireLicensePage")) d.push("licence_page_absente");
      if (!obj.cles.has("creditText")) d.push("auteur_absent");
      if (!obj.cles.has("copyrightNotice")) d.push("copyright_absent");
    }
    if (!attr(b.balise, "width") || !attr(b.balise, "height")) d.push("dimensions_absentes");
    if (formatModerne(srcReel(b.src)) === false) d.push("format_non_moderne");
    return { fichier: b.fichier, defauts: d };
  });

  return { images, ogImage: metaContent(html, "og:image") };
}

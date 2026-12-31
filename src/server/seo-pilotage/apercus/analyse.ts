/**
 * Gardien des aperçus de partage (R4) : choix d'une page par gabarit et lecture des balises. Module PUR.
 */
import { HOTE_SITE } from "../citabilite/score";

export const PAGES_MAX_APERCUS = 20;
export const LARGEUR_MIN = 1200;
export const HAUTEUR_MIN = 627;
/** Au-delà, WhatsApp n'affiche plus la vignette. */
export const POIDS_MAX = 600_000;
const MARQUE = "Axion-IA.com";

/** Toujours contrôlés quand ils existent ; le reste suit l'ordre de la liste reçue (le trafic). */
const PRIORITAIRES = [
  "accueil",
  "blog/*",
  "actualites/*",
  "guides/*",
  "implantations/ville",
  "formations/*",
  "audit",
];

export const MOTIFS_APERCU = [
  "balise_absente",
  "titre_sans_marque",
  "url_non_canonique",
  "image_tierce",
  "image_format",
  "image_injoignable",
  "image_trop_petite",
  "image_trop_lourde",
  "dimensions_absentes",
  "dimensions_fausses",
  "type_non_article",
  "date_absente",
  "date_differente",
] as const;
export type MotifApercu = (typeof MOTIFS_APERCU)[number];

export interface ImageLue {
  readonly statut: number;
  readonly octets: number;
  readonly largeur: number | null;
  readonly hauteur: number | null;
  readonly format: string | null;
}

/** Même découpe que le contrôle après mise en ligne : la famille de pages, jamais la page. */
export function gabaritApercu(chemin: string): string {
  const [, ...s] = chemin.split("/").filter(Boolean);
  if (s.length === 0) return "accueil";
  if (s[0] === "implantations") {
    if (s.length === 1) return "implantations";
    if (s.length === 2) return "implantations/region";
    return s[2] === "departement" ? "implantations/departement" : "implantations/ville";
  }
  if (s.length === 1) return s[0]!;
  if (s[1] === "par-ville" || s[1] === "page") return `${s[0]}/${s[1]}`;
  return `${s[0]}/*`;
}

export function choisirPages(
  chemins: readonly string[],
): Array<{ gabarit: string; chemin: string }> {
  const parGabarit = new Map<string, string>();
  for (const c of chemins) {
    const g = gabaritApercu(c);
    if (!parGabarit.has(g)) parGabarit.set(g, c);
  }
  const rang = (g: string) => {
    const i = PRIORITAIRES.indexOf(g);
    return i < 0 ? PRIORITAIRES.length : i;
  };
  return [...parGabarit]
    .sort((a, b) => rang(a[0]) - rang(b[0]))
    .slice(0, PAGES_MAX_APERCUS)
    .map(([gabarit, chemin]) => ({ gabarit, chemin }));
}

function decoder(v: string): string {
  return v
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function attr(balise: string, nom: string): string | null {
  const m = new RegExp(`\\s${nom}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i").exec(balise);
  return m ? decoder(m[1] ?? m[2] ?? "") : null;
}

export function balise(html: string, propriete: string): string | null {
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    if (attr(m[0], "property") === propriete) return attr(m[0], "content");
  }
  return null;
}

function canonique(html: string): string | null {
  for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
    if (attr(m[0], "rel") === "canonical") return attr(m[0], "href");
  }
  return null;
}

/** Première `dateModified` d'un article en JSON-LD ; `article` dit si la page s'en déclare un. */
function articleJsonLd(html: string): { article: boolean; modifie: string | null } {
  let article = false;
  let modifie: string | null = null;
  const visiter = (n: unknown): void => {
    if (Array.isArray(n)) return n.forEach(visiter);
    if (typeof n !== "object" || n === null) return;
    const o = n as Record<string, unknown>;
    if ([o["@type"]].flat().some((t) => /^(Article|BlogPosting|NewsArticle)$/.test(String(t)))) {
      article = true;
      if (typeof o["dateModified"] === "string") modifie ??= o["dateModified"];
    }
    visiter(o["@graph"]);
  };
  for (const m of html.matchAll(
    /<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi,
  )) {
    try {
      visiter(JSON.parse(m[1] ?? ""));
    } catch {
      // JSON-LD illisible : contrôlé ailleurs.
    }
  }
  return { article, modifie };
}

/** L'adresse de l'image si elle est servie par nous en HTTPS, sinon `null` : on ne la lit pas. */
export function imageChezNous(og: string): string | null {
  try {
    const u = new URL(og, `https://${HOTE_SITE}/`);
    const chezNous = u.hostname === HOTE_SITE || u.hostname.endsWith(`.${HOTE_SITE}`);
    return u.protocol === "https:" && chezNous ? u.href : null;
  } catch {
    return null;
  }
}

const estArticleParChemin = (chemin: string) =>
  /^\/fr\/(blog|actualites)\/(?!page$|feed\.xml$)[^/]+$/.test(chemin);

/** `image` : la lecture de l'`og:image`, `null` si elle n'a pas été lue (absente ou tierce). */
export function analyserApercu(
  html: string,
  chemin: string,
  image: ImageLue | null,
): MotifApercu[] {
  const motifs = new Set<MotifApercu>();
  const [titre, description, url, og] = ["og:title", "og:description", "og:url", "og:image"].map(
    (p) => balise(html, p),
  );
  if (!titre || !description || !url || !og) motifs.add("balise_absente");
  // La marque suffit dans le titre OU dans le nom du site : les deux sont affichés au partage.
  if (titre && !titre.includes(MARQUE) && !balise(html, "og:site_name")?.includes(MARQUE))
    motifs.add("titre_sans_marque");
  const sansBarre = (u: string) => u.replace(/\/$/, "");
  const canon = canonique(html);
  if (url && canon && sansBarre(url) !== sansBarre(canon)) motifs.add("url_non_canonique");

  if (og) {
    if (imageChezNous(og) === null) {
      motifs.add("image_tierce");
      if (/\.(webp|avif|gif|svg)(?:[?#]|$)/i.test(og)) motifs.add("image_format");
    } else if (image !== null) {
      if (image.statut !== 200) motifs.add("image_injoignable");
      else {
        if (image.format !== "png" && image.format !== "jpeg") motifs.add("image_format");
        if (image.octets >= POIDS_MAX) motifs.add("image_trop_lourde");
        const { largeur: l, hauteur: h } = image;
        if (l !== null && h !== null) {
          if (l < LARGEUR_MIN || h < HAUTEUR_MIN) motifs.add("image_trop_petite");
        }
        const dl = balise(html, "og:image:width");
        const dh = balise(html, "og:image:height");
        if (!dl || !dh) motifs.add("dimensions_absentes");
        else if (l !== null && h !== null && (Number(dl) !== l || Number(dh) !== h))
          motifs.add("dimensions_fausses");
      }
    }
  }

  const ld = articleJsonLd(html);
  if (ld.article || estArticleParChemin(chemin)) {
    if (balise(html, "og:type") !== "article") motifs.add("type_non_article");
    if (Number.isNaN(Date.parse(balise(html, "article:published_time") ?? "")))
      motifs.add("date_absente");
    const modifie = balise(html, "article:modified_time");
    if (modifie && ld.modifie && Date.parse(modifie) !== Date.parse(ld.modifie))
      motifs.add("date_differente");
  }
  return MOTIFS_APERCU.filter((m) => motifs.has(m));
}

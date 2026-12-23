/**
 * Détecteur « poids / dimensions / LCP / lazy / srcset » des images (P-images-4, partie détecteur).
 *
 * MESURE seulement : aucune image n'est modifiée, aucun JS client n'est ajouté. Même interrupteur que
 * le reste du contrôle des images (`CONTROLE_IMAGES_ENABLED`, éteint par défaut : saut AVANT toute
 * lecture de base ou appel réseau). Seule écriture : l'instantané `ContentGenConfig` clé
 * `seo:images-poids` (aucune migration). Source illisible = « saute », jamais un zéro.
 *
 * Le poids se lit par un HEAD (`content-length`) : le fichier n'est jamais téléchargé en entier.
 * Le correcteur (canari + témoin) est une fiche suivante, hors de ce module.
 * Journaux : des NOMBRES seulement, jamais une URL.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";

import { HOTE_SITE, TAILLE_HTML_MAX } from "../citabilite/score";
import { cheminDe } from "./analyse";
import { controleImagesActif, lireInstantane } from "./tache";

export const CLE_CONFIG_POIDS = "seo:images-poids";
/** Poids au-delà duquel une image est « trop lourde » (octets). */
export const POIDS_IMAGE_MAX = 400_000;
/** Largeur intrinsèque déclarée au-delà de laquelle l'image dépasse tout écran servi (px). */
export const LARGEUR_IMAGE_MAX = 2_400;
/** Les premières images du document sont réputées « au-dessus de la ligne de flottaison ». */
export const IMAGES_AU_DESSUS_LIGNE = 2;
/** Une image large de ce minimum (px) est candidate au LCP. */
export const LARGEUR_CANDIDATE_LCP = 600;
export const PAGES_PAR_PASSAGE_POIDS = 60;
const IMAGES_SONDEES_PAR_PAGE = 3;
const TIMEOUT_MS = 10_000;
const PAUSE_MS = 250;
const TAILLE_HTML_LECTURE = TAILLE_HTML_MAX;

export const DEFAUTS_POIDS = [
  "image_trop_lourde",
  "image_dimensions_excessives",
  "lcp_sans_fetchpriority",
  "lazy_au_dessus_ligne",
  "srcset_absent",
] as const;
export type DefautPoids = (typeof DEFAUTS_POIDS)[number];

export interface ImageHtml {
  readonly src: string;
  readonly largeur: number | null;
  readonly hauteur: number | null;
  readonly lazy: boolean;
  readonly fetchPriorityHaute: boolean;
  readonly srcset: boolean;
  readonly rang: number;
}

/** Entités qu'un rendu React/HTML pose dans un attribut (`&amp;` dans les adresses `/_next/image`). */
function decoderEntites(v: string): string {
  return v
    .replace(/&#x([0-9a-f]{1,6});/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d{1,7});/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function attr(balise: string, nom: string): string | null {
  const m = new RegExp(`\\s${nom}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i").exec(balise);
  return m ? decoderEntites(m[1] ?? m[2] ?? "") : null;
}

function entier(v: string | null): number | null {
  if (v === null || !/^\d{1,6}$/.test(v.trim())) return null;
  return Number(v.trim());
}

/**
 * Les `<img>` du document, dans l'ordre, avec les seuls attributs utiles au contrôle. Une `<img>`
 * d'un `<picture>` dont une `<source>` porte un `srcset` est responsive : elle compte comme ayant
 * un `srcset` (sinon chaque portrait `<picture>` serait un faux « srcset absent »).
 */
export function extraireImagesHtml(html: string): ImageHtml[] {
  const sortie: ImageHtml[] = [];
  let dansPicture = false;
  let sourceResponsive = false;
  for (const m of html.matchAll(/<(\/?)picture\b[^>]*>|<source\b[^>]*>|<img\b[^>]*>/gi)) {
    const b = m[0];
    if (/^<\/?picture/i.test(b)) {
      dansPicture = m[1] !== "/";
      sourceResponsive = false;
      continue;
    }
    if (/^<source/i.test(b)) {
      if (dansPicture && (attr(b, "srcset") ?? "").trim() !== "") sourceResponsive = true;
      continue;
    }
    const src = attr(b, "src");
    if (!src || src.startsWith("data:")) continue;
    sortie.push({
      src,
      largeur: entier(attr(b, "width")),
      hauteur: entier(attr(b, "height")),
      lazy: (attr(b, "loading") ?? "").toLowerCase() === "lazy",
      fetchPriorityHaute: (attr(b, "fetchpriority") ?? "").toLowerCase() === "high",
      srcset: (attr(b, "srcset") ?? "").trim() !== "" || (dansPicture && sourceResponsive),
      rang: sortie.length,
    });
  }
  return sortie;
}

/** Identité d'une image : le paramètre `url` d'une adresse `/_next/image`, sinon son chemin. */
function cleImage(src: string): string {
  try {
    const u = new URL(src, `https://${HOTE_SITE}/`);
    if (u.pathname === "/_next/image") return u.searchParams.get("url") ?? u.pathname;
    return u.pathname;
  } catch {
    return src;
  }
}

function estVectoriel(src: string): boolean {
  return /\.svg(?:[?#]|$)/i.test(src);
}

export interface PoidsPage {
  /** Défauts qui se lisent dans le HTML seul (sans réseau). */
  readonly defautsHtml: ReadonlyArray<{ readonly defaut: DefautPoids; readonly src: string }>;
  readonly images: readonly ImageHtml[];
}

/**
 * Défauts lisibles dans le HTML : dimensions déclarées excessives, `lazy` sur les premières images,
 * `srcset` absent d'une image raster large, et image candidate au LCP sans `fetchpriority="high"`
 * (ni `<link rel="preload" as="image">` qui la couvre).
 */
export function analyserPoidsPage(html: string): PoidsPage {
  const images = extraireImagesHtml(html);
  const precharges = [...html.matchAll(/<link\b[^>]*\brel\s*=\s*["']preload["'][^>]*>/gi)].filter(
    (m) => (attr(m[0], "as") ?? "").toLowerCase() === "image",
  );
  const defautsHtml: Array<{ defaut: DefautPoids; src: string }> = [];
  for (const im of images) {
    if (estVectoriel(im.src)) continue;
    if (im.largeur !== null && im.largeur > LARGEUR_IMAGE_MAX) {
      defautsHtml.push({ defaut: "image_dimensions_excessives", src: im.src });
    }
    if (im.largeur !== null && im.largeur >= LARGEUR_CANDIDATE_LCP && !im.srcset) {
      defautsHtml.push({ defaut: "srcset_absent", src: im.src });
    }
    if (im.rang < IMAGES_AU_DESSUS_LIGNE && im.lazy) {
      defautsHtml.push({ defaut: "lazy_au_dessus_ligne", src: im.src });
    }
  }
  const candidate = images.find(
    (i) => !estVectoriel(i.src) && i.largeur !== null && i.largeur >= LARGEUR_CANDIDATE_LCP,
  );
  if (candidate && !candidate.fetchPriorityHaute && !candidate.lazy) {
    const cible = cleImage(candidate.src);
    const couverte = precharges.some((p) => {
      const href = attr(p[0], "href");
      if (href !== null && href !== "") {
        if (href === candidate.src || candidate.src.includes(href) || cleImage(href) === cible) {
          return true;
        }
      }
      // Préchargement responsive (`<Image preload>` de Next 16, React) : `imagesrcset`, sans `href`.
      const jeu = attr(p[0], "imagesrcset") ?? "";
      return jeu
        .split(",")
        .map((c) => c.trim().split(/\s+/)[0] ?? "")
        .some((u) => u !== "" && cleImage(u) === cible);
    });
    if (!couverte && candidate.rang < IMAGES_AU_DESSUS_LIGNE) {
      defautsHtml.push({ defaut: "lcp_sans_fetchpriority", src: candidate.src });
    }
  }
  return { defautsHtml, images };
}

/** Un poids en octets (`content-length` d'un HEAD) : « trop lourde » au-delà du plafond. */
export function defautPoidsOctets(octets: number | null): DefautPoids | null {
  if (octets === null || !Number.isFinite(octets) || octets < 0) return null;
  return octets > POIDS_IMAGE_MAX ? "image_trop_lourde" : null;
}

export interface ReleveDefautPoids {
  readonly chemin: string;
  readonly defauts: readonly DefautPoids[];
}

export interface InstantanePoids {
  readonly calculeLe: string;
  readonly curseur: number;
  readonly releves: readonly ReleveDefautPoids[];
  readonly parDefaut: Record<DefautPoids, number>;
}

export interface DepsPoids {
  readonly prisma: Pick<PrismaClient, "contentGenConfig">;
  readonly lireTexte?: (url: string) => Promise<string | null>;
  /** Octets annoncés par un HEAD (`content-length`), `null` si inconnu. */
  readonly octets?: (url: string) => Promise<number | null>;
  readonly maintenant?: () => Date;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly attendre?: (ms: number) => Promise<void>;
}

export type IssuePoids =
  | { readonly issue: "saute"; readonly motif: string }
  | { readonly issue: "fait"; readonly pages: number; readonly defauts: number };

async function lireTextePublic(url: string): Promise<string | null> {
  try {
    const r = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { "user-agent": "AxionIA-ControleImages/1.0" },
    });
    if (r.status !== 200) return null;
    const t = await r.text();
    return t.length > TAILLE_HTML_LECTURE * 2 ? null : t;
  } catch {
    return null;
  }
}

async function octetsPublic(url: string): Promise<number | null> {
  try {
    const r = await fetch(url, {
      method: "HEAD",
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { "user-agent": "AxionIA-ControleImages/1.0" },
    });
    if (r.status !== 200) return null;
    const n = Number(r.headers.get("content-length"));
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

function urlImage(src: string, chemin: string): string | null {
  try {
    const u = new URL(src, `https://${HOTE_SITE}${chemin}`);
    return u.protocol === "https:" && u.hostname === HOTE_SITE ? u.href : null;
  } catch {
    return null;
  }
}

function compter(releves: readonly ReleveDefautPoids[]): Record<DefautPoids, number> {
  const c = Object.fromEntries(DEFAUTS_POIDS.map((d) => [d, 0])) as Record<DefautPoids, number>;
  for (const r of releves) for (const d of r.defauts) c[d] += 1;
  return c;
}

export async function lireInstantanePoids(
  prisma: Pick<PrismaClient, "contentGenConfig">,
): Promise<InstantanePoids | null> {
  const ligne = await prisma.contentGenConfig.findUnique({ where: { key: CLE_CONFIG_POIDS } });
  const v = ligne?.value;
  if (typeof v !== "object" || v === null || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  if (!Array.isArray(o["releves"]) || typeof o["curseur"] !== "number") return null;
  const releves = (o["releves"] as unknown[]).filter(
    (r): r is ReleveDefautPoids =>
      typeof r === "object" &&
      r !== null &&
      typeof (r as { chemin?: unknown }).chemin === "string" &&
      Array.isArray((r as { defauts?: unknown }).defauts),
  );
  return {
    calculeLe: typeof o["calculeLe"] === "string" ? o["calculeLe"] : "",
    curseur: o["curseur"],
    releves,
    parDefaut: compter(releves),
  };
}

/**
 * Passage : les pages viennent de l'instantané `seo:images` (déjà borné et trié) ; au plus
 * `PAGES_PAR_PASSAGE_POIDS` par passage, reprise au `curseur`.
 */
export async function tacheControlePoids(deps: DepsPoids): Promise<IssuePoids> {
  if (!controleImagesActif(deps.env ?? process.env)) {
    return { issue: "saute", motif: "controle_images_eteint" };
  }
  const { prisma } = deps;
  const lire = deps.lireTexte ?? lireTextePublic;
  const octets = deps.octets ?? octetsPublic;
  const attendre = deps.attendre ?? ((ms) => new Promise<void>((r) => setTimeout(r, ms)));
  const maintenant = (deps.maintenant ?? (() => new Date()))();

  const base = await lireInstantane(prisma);
  const chemins = [...new Set((base?.releves ?? []).map((r) => r.chemin))]
    .filter((c) => c === (cheminDe(c) ?? ""))
    .sort();
  if (chemins.length === 0) return { issue: "saute", motif: "aucune_page" };

  const precedent = await lireInstantanePoids(prisma);
  let curseur = precedent && precedent.curseur < chemins.length ? precedent.curseur : 0;
  const tranche = chemins.slice(curseur, curseur + PAGES_PAR_PASSAGE_POIDS);
  const nouveaux = new Map<string, ReleveDefautPoids>();

  for (const chemin of tranche) {
    const html = await lire(`https://${HOTE_SITE}${chemin}`);
    if (html !== null) {
      const a = analyserPoidsPage(html.slice(0, TAILLE_HTML_LECTURE));
      const defauts = new Set<DefautPoids>(a.defautsHtml.map((d) => d.defaut));
      const aSonder = a.images
        .filter((i) => !estVectoriel(i.src))
        .slice(0, IMAGES_SONDEES_PAR_PAGE);
      for (const im of aSonder) {
        const u = urlImage(im.src, chemin);
        if (u === null) continue;
        const d = defautPoidsOctets(await octets(u));
        if (d !== null) defauts.add(d);
      }
      nouveaux.set(chemin, { chemin, defauts: DEFAUTS_POIDS.filter((d) => defauts.has(d)) });
    }
    await attendre(PAUSE_MS);
  }
  if (nouveaux.size === 0) return { issue: "saute", motif: "aucune_page_lue" };
  curseur += tranche.length;
  if (curseur >= chemins.length) curseur = 0;

  const vivants = new Set(chemins);
  const fusion = new Map<string, ReleveDefautPoids>();
  for (const r of precedent?.releves ?? []) if (vivants.has(r.chemin)) fusion.set(r.chemin, r);
  for (const [c, r] of nouveaux) fusion.set(c, r);
  const releves = [...fusion.values()];
  const valeur: InstantanePoids = {
    calculeLe: maintenant.toISOString(),
    curseur,
    releves,
    parDefaut: compter(releves),
  };
  const json = JSON.parse(JSON.stringify(valeur)) as object;
  await prisma.contentGenConfig.upsert({
    where: { key: CLE_CONFIG_POIDS },
    update: { value: json },
    create: {
      key: CLE_CONFIG_POIDS,
      value: json,
      description: "Contrôle poids/dimensions/LCP des images (P-images-4, lecture seule)",
    },
  });
  return {
    issue: "fait",
    pages: nouveaux.size,
    defauts: [...nouveaux.values()].reduce((s, r) => s + r.defauts.length, 0),
  };
}

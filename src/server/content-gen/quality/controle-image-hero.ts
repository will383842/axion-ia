/**
 * Content Generator — contrôle RÉEL de l'image d'en-tête (hero) et de l'og:image (lot 6).
 *
 * Avant ce module, la hero d'un contenu généré n'était vérifiée que sur sa FORME (URL bien
 * formée, cf. `isValidHeroUrl` du worker de publication) : une image absente, en 404, trop petite,
 * trop lourde ou hors charte partait en ligne, et l'og:image du partage avec elle (la page reprend
 * la même URL, rendue absolue).
 *
 * Ce contrôle LIT l'image avant publication : existence, type, dimensions minimales, poids maximal,
 * et résolution de l'og:image. Toute anomalie ajoute une barrière « image-hero » : le contenu part
 * en RELECTURE HUMAINE avec le motif, jamais refusé ni dé-indexé. Une image hors charte (banque
 * tierce, hôte extérieur) est BLOQUANTE comme les autres motifs.
 *
 * F122 (19/12/2026) : une photo https d'`images.unsplash.com` AVEC le nom et le lien de son
 * photographe est ADMISE (elle ne part plus en relecture) ; sans crédit complet, barrière
 * « credit-absent ». Tout autre hôte extérieur reste refusé. La photo est lue à la largeur où elle
 * sera servie (`urlUnsplashLargeur`, 1200 px) : type, dimensions et poids sont contrôlés comme pour
 * une image du site, sans seuil assoupli. Les contenus déjà en ligne ne sont jamais relus par ce
 * module (il n'est appelé qu'à la génération).
 *
 * Règles réutilisées, pas dupliquées (système d'images publiques, #3759 et #3763) :
 *   · dimensions : `og-format.ts` (1200 de large au moins, zone sûre 630 de haut — `formats.ts`) ;
 *   · poids : `OCTETS_MAX` de `images/borne.ts` (300 Ko, charte § 13.5) ;
 *   · racines locales de la banque de la marque : `RACINES_IMAGES_ADMISES` de `images/regles.ts` ;
 *   · cartes signées : `CHEMIN_IMAGES` de `images/url.ts`.
 *
 * Anti-SSRF : seules les adresses de la liste d'hôtes (le site) sont lues, `ssrfSafeFetch` refuse
 * en plus les IP privées et vérifie chaque redirection, délai court, corps borné au plafond de
 * poids + 1 octet (lu en flux, jamais en entier).
 *
 * Aucune base, aucune migration : le motif est inscrit dans les champs existants (libellé et
 * détail de la barrière, repris par le journal et la file de relecture).
 */

import sharp from "sharp";
import { OG_IMAGE_LARGEUR } from "@/lib/og-format";
import { ZONE_SURE } from "@/lib/images/formats";
import { RACINES_IMAGES_ADMISES } from "@/lib/images/regles";
import { CHEMIN_IMAGES } from "@/lib/images/url";
import {
  HOTE_UNSPLASH_IMAGES,
  creditPhotoComplet,
  estUrlPhotoUnsplash,
  urlUnsplashLargeur,
  type CreditPhoto,
} from "@/lib/images/photo-unsplash";
import { ssrfSafeFetch } from "@/lib/ssrf-safe-fetch";
import type { BarriereRelecture } from "./barrieres-publication";

/** Largeur minimale (px) : sous 1200, LinkedIn et Facebook retombent sur une vignette. */
export const IMAGE_HERO_LARGEUR_MIN = OG_IMAGE_LARGEUR;
/** Hauteur minimale (px) : la zone sûre de 630 survit au recadrage OG. */
export const IMAGE_HERO_HAUTEUR_MIN = ZONE_SURE.h;
/** Poids maximal : 300 Ko (charte § 13.5, `OCTETS_MAX` de `@/lib/images/borne`). */
export const IMAGE_HERO_OCTETS_MAX = 300 * 1024;
/** Délai maximal d'une lecture distante. */
export const IMAGE_HERO_DELAI_MS = 5_000;
/** Types admis par la charte. */
export const IMAGE_HERO_TYPES_ADMIS: ReadonlySet<string> = new Set(["image/jpeg", "image/png"]);

export type MotifImageHero =
  | "absente"
  | "url-invalide"
  | "hote-non-autorise"
  | "hors-charte"
  | "credit-absent"
  | "injoignable"
  | "http-erreur"
  | "type-non-admis"
  | "illisible"
  | "trop-petite"
  | "trop-lourde"
  | "og-non-resolue";

export interface ResultatImageHero {
  readonly ok: boolean;
  readonly motifs: readonly MotifImageHero[];
  readonly detail: Record<string, unknown>;
}

export interface LectureImage {
  readonly statut: number;
  readonly typeMime: string | null;
  /** URL finale après redirections éventuelles. */
  readonly urlFinale: string;
  /** Octets lus, au plus `max + 1` ; `depasse` vrai si le corps était plus long. */
  readonly octets: Uint8Array;
  readonly depasse: boolean;
}

/** Port de lecture (le défaut est anti-SSRF ; les tests injectent le leur). */
export type LireImage = (url: string, max: number, delaiMs: number) => Promise<LectureImage>;

export interface EntreeControleImage {
  /** `Article.featuredImage` prévu : URL absolue ou chemin local ; `null`/vide = absente. */
  readonly image: string | null | undefined;
  /** Origine canonique du site (`SITE_URL`), sans barre finale. */
  readonly origine: string;
  /** Crédit du photographe (nom + page Unsplash) : exigé pour une photo `images.unsplash.com`. */
  readonly credit?: CreditPhoto | null | undefined;
  readonly lire?: LireImage;
  readonly delaiMs?: number;
}

/** Largeur (px) à laquelle une photo Unsplash est lue et servie en en-tête. */
export const IMAGE_HERO_LARGEUR_UNSPLASH = IMAGE_HERO_LARGEUR_MIN;

/** Hôtes lisibles : le site lui-même (et sa variante `www`). Rien d'autre n'est jamais appelé. */
export function hotesAutorises(origine: string): ReadonlySet<string> {
  const h = new URL(origine).hostname.toLowerCase();
  const nu = h.replace(/^www\./, "");
  return new Set([nu, `www.${nu}`]);
}

/** Illustration de rubrique des articles (charte v3.4) : `/api/og/article/<rubrique>[/4x3|/1x1]`. */
export const CHEMIN_ILLUSTRATION_ARTICLE = "/api/og/article/";

const RACINES_LOCALES: readonly string[] = [
  ...RACINES_IMAGES_ADMISES,
  `${CHEMIN_IMAGES}/`,
  CHEMIN_ILLUSTRATION_ARTICLE,
];

/** Vrai si un chemin local est dans une racine d'images de la marque. */
export function cheminDeLaMarque(chemin: string): boolean {
  return RACINES_LOCALES.some((r) => chemin.startsWith(r));
}

/** Lecture bornée en flux : jamais plus de `max + 1` octets en mémoire. */
async function lireBornee(
  res: Response,
  max: number,
): Promise<{ o: Uint8Array; depasse: boolean }> {
  const flux = res.body;
  if (!flux) return { o: new Uint8Array(0), depasse: false };
  const lecteur = flux.getReader();
  const morceaux: Uint8Array[] = [];
  let total = 0;
  let depasse = false;
  try {
    while (total <= max) {
      const { done, value } = await lecteur.read();
      if (done) break;
      morceaux.push(value);
      total += value.length;
    }
    depasse = total > max;
  } finally {
    await lecteur.cancel().catch(() => undefined);
  }
  const o = new Uint8Array(Math.min(total, max + 1));
  let pos = 0;
  for (const m of morceaux) {
    const reste = o.length - pos;
    if (reste <= 0) break;
    o.set(m.subarray(0, reste), pos);
    pos += Math.min(m.length, reste);
  }
  return { o, depasse };
}

/** Lecture par défaut : `ssrfSafeFetch`, délai court, corps borné. */
export const lireImageSecurisee: LireImage = async (url, max, delaiMs) => {
  const res = await ssrfSafeFetch(url, {
    method: "GET",
    headers: { accept: "image/jpeg,image/png;q=0.9,*/*;q=0.1" },
    signal: AbortSignal.timeout(delaiMs),
  });
  const { o, depasse } = await lireBornee(res, max);
  const typeMime = res.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() ?? null;
  return { statut: res.status, typeMime, urlFinale: res.url || url, octets: o, depasse };
};

/** Résout l'image prévue en URL absolue de l'og:image (même règle que la page de blog). */
export function resoudreOgImage(image: string, origine: string): string | null {
  const brut = image.trim();
  if (!brut || brut.startsWith("//")) return null;
  try {
    const u = brut.startsWith("/") ? new URL(brut, origine) : new URL(brut);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

/** Contrôle réel de l'image d'en-tête. Ne lève jamais. */
export async function controlerImageHero(entree: EntreeControleImage): Promise<ResultatImageHero> {
  const motifs: MotifImageHero[] = [];
  const detail: Record<string, unknown> = {};
  const fin = (): ResultatImageHero => ({ ok: motifs.length === 0, motifs, detail });

  const brut = (entree.image ?? "").trim();
  if (!brut) {
    motifs.push("absente");
    return fin();
  }
  detail["image"] = brut.slice(0, 200);

  const url = resoudreOgImage(brut, entree.origine);
  if (!url) {
    motifs.push("url-invalide", "og-non-resolue");
    return fin();
  }
  detail["og_image"] = url.slice(0, 200);

  let cible = new URL(url);
  const hotes = new Set(hotesAutorises(entree.origine));
  let urlLue = url;
  if (estUrlPhotoUnsplash(url)) {
    // Photo Unsplash : admise seulement avec son crédit complet (nom + lien du photographe).
    if (!creditPhotoComplet(entree.credit)) {
      motifs.push("credit-absent");
      detail["hote"] = cible.hostname;
      return fin();
    }
    hotes.add(HOTE_UNSPLASH_IMAGES);
    urlLue = urlUnsplashLargeur(url, IMAGE_HERO_LARGEUR_UNSPLASH);
    cible = new URL(urlLue);
    detail["photo_unsplash"] = true;
  }
  if (!hotes.has(cible.hostname.toLowerCase())) {
    // Hôte extérieur autre qu'une photo Unsplash créditée : jamais lu (anti-SSRF).
    motifs.push("hote-non-autorise", "hors-charte");
    detail["hote"] = cible.hostname;
    return fin();
  }
  if (
    !detail["photo_unsplash"] &&
    !cheminDeLaMarque(cible.pathname) &&
    !cible.pathname.startsWith("/image-bank/")
  ) {
    motifs.push("hors-charte");
  }

  const lire = entree.lire ?? lireImageSecurisee;
  const delai = entree.delaiMs ?? IMAGE_HERO_DELAI_MS;
  let lecture: LectureImage;
  try {
    lecture = await lire(urlLue, IMAGE_HERO_OCTETS_MAX, delai);
  } catch (e) {
    motifs.push("injoignable", "og-non-resolue");
    detail["erreur"] = (e instanceof Error ? e.message : String(e)).slice(0, 160);
    return fin();
  }
  detail["statut"] = lecture.statut;
  if (!hotes.has(new URL(lecture.urlFinale).hostname.toLowerCase())) {
    motifs.push("hote-non-autorise", "og-non-resolue");
    return fin();
  }
  if (lecture.statut < 200 || lecture.statut >= 300) {
    motifs.push("http-erreur", "og-non-resolue");
    return fin();
  }
  if (lecture.typeMime === null || !IMAGE_HERO_TYPES_ADMIS.has(lecture.typeMime)) {
    motifs.push("type-non-admis");
    detail["type_mime"] = lecture.typeMime;
  }
  if (lecture.depasse) {
    motifs.push("trop-lourde");
    detail["octets_max"] = IMAGE_HERO_OCTETS_MAX;
    return fin();
  }
  detail["octets"] = lecture.octets.length;
  if (lecture.octets.length === 0) {
    motifs.push("illisible");
    return fin();
  }
  try {
    const meta = await sharp(Buffer.from(lecture.octets)).metadata();
    const largeur = meta.width ?? 0;
    const hauteur = meta.height ?? 0;
    detail["largeur"] = largeur;
    detail["hauteur"] = hauteur;
    detail["format"] = meta.format ?? null;
    if (meta.format !== "jpeg" && meta.format !== "png") {
      if (!motifs.includes("type-non-admis")) motifs.push("type-non-admis");
    }
    if (largeur < IMAGE_HERO_LARGEUR_MIN || hauteur < IMAGE_HERO_HAUTEUR_MIN) {
      motifs.push("trop-petite");
    }
  } catch {
    motifs.push("illisible");
  }
  return fin();
}

const LIBELLES: Record<MotifImageHero, string> = {
  absente: "aucune image d'en-tête",
  "url-invalide": "adresse d'image invalide",
  "hote-non-autorise": "image hébergée hors du site (hôte non autorisé)",
  "hors-charte": "image hors charte (banque tierce ou hors banque de la marque)",
  "credit-absent": "photo Unsplash sans nom ni lien du photographe (crédit obligatoire)",
  injoignable: "image injoignable (délai dépassé ou refus réseau)",
  "http-erreur": "image introuvable (réponse HTTP en erreur)",
  "type-non-admis": "type d'image non admis (JPEG ou PNG seulement)",
  illisible: "fichier image illisible",
  "trop-petite": `image trop petite (au moins ${IMAGE_HERO_LARGEUR_MIN} × ${IMAGE_HERO_HAUTEUR_MIN} px)`,
  "trop-lourde": `image trop lourde (plus de ${IMAGE_HERO_OCTETS_MAX / 1024} Ko)`,
  "og-non-resolue": "og:image non résolue (le partage n'aurait pas d'image)",
};

/** Barrière de relecture (motif en français dans le libellé), ou `null` si l'image est saine. */
export function barriereImageHero(r: ResultatImageHero): BarriereRelecture | null {
  if (r.ok) return null;
  return {
    code: "image-hero",
    libelle: `Image d'en-tête à revoir : ${r.motifs.map((m) => LIBELLES[m]).join(" ; ")}`,
    detail: { motifs: [...r.motifs], ...r.detail },
  };
}

/** Interrupteur : actif sauf `CONTENU_CONTROLE_IMAGE_HERO=false|0|off`. */
export function controleImageHeroActif(env: NodeJS.ProcessEnv = process.env): boolean {
  const v = (env["CONTENU_CONTROLE_IMAGE_HERO"] ?? "").trim().toLowerCase();
  return !["false", "0", "off", "non"].includes(v);
}

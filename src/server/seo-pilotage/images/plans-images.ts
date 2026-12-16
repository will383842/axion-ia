/**
 * Contrôle de TOUS les plans d'images (`images-*.xml`, `sitemap-images-*.xml`), lot V5-2.
 *
 * Règle : chaque `image:loc` d'un plan d'images répond 200 avec un `content-type` `image/*`, et la
 * page qui la porte est (1) dans un plan de pages (jamais dans les seuls plans d'images) et
 * (2) indexable. Cas qui a motivé la règle : 28 `/fr/blog/<ville-banlieue>` annoncées par
 * `sitemap-images-blog.xml` sans être dans `sitemap-blog.xml`.
 *
 * MESURE seulement, même interrupteur que `controle-images` (`CONTROLE_IMAGES_ENABLED`). Aucune écriture
 * hors l'instantané `ContentGenConfig` clé `seo:images-plans` (aucune migration). Les plans sont lus
 * depuis `sitemap-index.xml` : un plan nouveau est donc couvert sans toucher ce fichier.
 *
 * Pages : TOUTES les images sont rapprochées de leur page (ensembles en mémoire, sans réseau). Seul le
 * HEAD de l'image est borné par passage (`IMAGES_PAR_PASSAGE`, reprise au `curseur`). Une source illisible
 * est « indisponible » : on garde l'instantané précédent, jamais un zéro.
 * Journaux : des NOMBRES seulement, jamais une URL.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";

import { HOTE_SITE } from "../citabilite/score";
import { PLANS_IMAGES_SERVIS } from "./analyse";
import { controleImagesActif } from "./tache";

export const CLE_CONFIG_PLANS_IMAGES = "seo:images-plans";
export const SITEMAP_INDEX = `https://${HOTE_SITE}/sitemap-index.xml`;
export const IMAGES_PAR_PASSAGE = 250;
/** Plafond de plans lus (index + pages) : protège le passage d'un index devenu énorme. */
export const PLANS_MAX = 120;
/** Échantillon par TYPE de défaut (5 types × 4 = 20 chemins au plus) : aucun type n'évince les autres. */
export const ECHANTILLON_PAR_DEFAUT = 4;
const TIMEOUT_MS = 10_000;
const PAUSE_MS = 200;
const TAILLE_XML_MAX = 8_000_000;

export const DEFAUTS_PLANS_IMAGES = [
  "image_non_200",
  "image_pas_une_image",
  "page_hors_plan_de_pages",
  "page_non_indexable",
  "page_inconnue_inventaire",
  // P-images-3 : plan d'images servi (200) mais absent de sitemap-index.xml.
  "plan_images_hors_index",
] as const;
export type DefautPlanImages = (typeof DEFAUTS_PLANS_IMAGES)[number];

export function decoderEntitesXml(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function locs(xml: string): string[] {
  return [...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].map((m) => decoderEntitesXml(m[1] ?? ""));
}

/** Un plan d'images se reconnaît à son chemin : `images-*.xml` ou `sitemap-images-*.xml`. */
export function estPlanImages(url: string): boolean {
  return /\/(?:sitemaps\/images-[^/]+|sitemap-images-[^/]+)\.xml$/.test(url.split(/[?#]/)[0] ?? "");
}

/** Sépare les plans listés par l'index : plans d'images / plans de pages. Hôte du site seulement. */
export function separerPlans(xmlIndex: string): { images: string[]; pages: string[] } {
  const images: string[] = [];
  const pages: string[] = [];
  for (const u of locs(xmlIndex)) {
    if (cheminSite(u) === null) continue;
    (estPlanImages(u) ? images : pages).push(u);
  }
  return { images, pages };
}

/** Chemin (sans requête) d'une URL de l'hôte du site, `null` sinon. */
export function cheminSite(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:") return null;
    if (u.hostname !== HOTE_SITE) return null;
    return u.pathname;
  } catch {
    return null;
  }
}

/** Forme canonique d'une URL de page pour comparer un plan à un autre (hôte + chemin + requête). */
export function cleUrl(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" || u.hostname !== HOTE_SITE) return null;
    const chemin = u.pathname.length > 1 ? u.pathname.replace(/\/+$/, "") : u.pathname;
    return `${chemin}${u.search}`;
  } catch {
    return null;
  }
}

export interface ImageDePlan {
  /** URL de la page porteuse (entités décodées). */
  readonly page: string;
  /** URL absolue de l'image (entités décodées). */
  readonly image: string;
}

/** Couples page × image d'un plan d'images. Entités HTML décodées. */
export function extraireCouples(xml: string): ImageDePlan[] {
  const sortie: ImageDePlan[] = [];
  for (const m of xml.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
    const bloc = m[1] ?? "";
    const page = /<loc>\s*([^<]+?)\s*<\/loc>/.exec(bloc)?.[1];
    if (!page) continue;
    for (const im of bloc.matchAll(/<image:loc>\s*([^<]+?)\s*<\/image:loc>/g)) {
      sortie.push({ page: decoderEntitesXml(page), image: decoderEntitesXml(im[1] ?? "") });
    }
  }
  return sortie;
}

/** URL des pages d'un plan de pages (ou d'un index imbriqué : ses `loc` sont lus tels quels). */
export function extrairePagesDePlan(xml: string): string[] {
  return locs(xml);
}

export interface ReponseImage {
  readonly statut: number | null;
  readonly contentType: string | null;
}

export interface DepsPlansImages {
  readonly prisma: Pick<PrismaClient, "siteRoute" | "contentGenConfig">;
  readonly lireTexte?: (url: string) => Promise<string | null>;
  readonly sonderImage?: (url: string) => Promise<ReponseImage>;
  readonly maintenant?: () => Date;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly attendre?: (ms: number) => Promise<void>;
}

export interface InstantanePlansImages {
  readonly calculeLe: string;
  readonly curseur: number;
  readonly plansImages: number;
  readonly plansPages: number;
  readonly couples: number;
  readonly imagesDistinctes: number;
  readonly imagesSondees: number;
  /** Nombre de défauts par type, sur tout l'inventaire (pages) et tous les défauts d'image gardés. */
  readonly parDefaut: Record<DefautPlanImages, number>;
  /**
   * Défauts d'image gardés PAR CHEMIN jusqu'à leur nouveau sondage : un défaut vu sur une tranche
   * ne disparaît pas au passage suivant (une image cassée reste visible tout le cycle).
   */
  readonly defautsImages: Record<string, DefautPlanImages>;
  /** Échantillon borné de chemins, ECHANTILLON_PAR_DEFAUT par type (jamais d'URL complète). */
  readonly echantillon: ReadonlyArray<{
    readonly defaut: DefautPlanImages;
    readonly chemin: string;
  }>;
  readonly plansPagesIllisibles: number;
}

export type IssuePlansImages =
  | { readonly issue: "saute"; readonly motif: string }
  | {
      readonly issue: "fait";
      readonly couples: number;
      readonly sondees: number;
      readonly defauts: number;
    };

async function lireTextePublic(url: string): Promise<string | null> {
  try {
    const r = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { "user-agent": "AxionIA-ControleImages/1.0" },
    });
    if (r.status !== 200) return null;
    const t = await r.text();
    return t.length > TAILLE_XML_MAX ? null : t;
  } catch {
    return null;
  }
}

async function sonderImagePublic(url: string): Promise<ReponseImage> {
  try {
    const r = await fetch(url, {
      method: "HEAD",
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { "user-agent": "AxionIA-ControleImages/1.0" },
    });
    return { statut: r.status, contentType: r.headers.get("content-type") };
  } catch {
    return { statut: null, contentType: null };
  }
}

/** Verdict d'une image sondée ; `null` si injoignable (jamais compté comme un défaut). */
export function verdictImage(r: ReponseImage): DefautPlanImages | null {
  if (r.statut === null) return null;
  if (r.statut !== 200) return "image_non_200";
  return /^image\//i.test((r.contentType ?? "").trim()) ? null : "image_pas_une_image";
}

export async function tacheControlePlansImages(deps: DepsPlansImages): Promise<IssuePlansImages> {
  if (!controleImagesActif(deps.env ?? process.env)) {
    return { issue: "saute", motif: "controle_images_eteint" };
  }
  const lire = deps.lireTexte ?? lireTextePublic;
  const sonder = deps.sonderImage ?? sonderImagePublic;
  const attendre = deps.attendre ?? ((ms) => new Promise<void>((r) => setTimeout(r, ms)));
  const maintenant = (deps.maintenant ?? (() => new Date()))();

  const index = await lire(SITEMAP_INDEX);
  if (index === null) return { issue: "saute", motif: "sitemap_index_indisponible" };
  const plans = separerPlans(index);
  if (plans.images.length === 0) return { issue: "saute", motif: "aucun_plan_images" };

  // 0. Plans d'images servis mais absents de l'index (lecture seule : on ne touche pas aux plans).
  const dansIndex = new Set(plans.images.map((u) => cheminSite(u)).filter((c) => c !== null));
  const horsIndex: string[] = [];
  const plansASonder = [...PLANS_IMAGES_SERVIS];
  for (const c of plansASonder) {
    if (dansIndex.has(c)) continue;
    const xml = await lire(`https://${HOTE_SITE}${c}`);
    // Un plan vide (aucun image:loc, ex. images-en quand EN est désactivé) n'est pas signalé.
    if (xml !== null && /<image:loc>/i.test(xml)) horsIndex.push(c);
  }

  // 1. Plans d'images → couples page × image. Un plan illisible est ignoré (pas de zéro écrit si tous le sont).
  const couples: ImageDePlan[] = [];
  let imagesLues = 0;
  // Plans de l'index, puis plans servis hors index : tous alimentent le contrôle.
  const aLire = [...plans.images, ...horsIndex.map((c) => `https://${HOTE_SITE}${c}`)].slice(
    0,
    PLANS_MAX,
  );
  for (const u of aLire) {
    const xml = await lire(u);
    if (xml === null) continue;
    imagesLues += 1;
    couples.push(...extraireCouples(xml));
  }
  if (imagesLues === 0) return { issue: "saute", motif: "plans_images_illisibles" };

  // 2. Plans de pages → ensemble des pages annoncées.
  const dansPlanPages = new Set<string>();
  let pagesIllisibles = 0;
  let pagesLues = 0;
  for (const u of plans.pages.slice(0, PLANS_MAX)) {
    const xml = await lire(u);
    if (xml === null) {
      pagesIllisibles += 1;
      continue;
    }
    pagesLues += 1;
    for (const p of extrairePagesDePlan(xml)) {
      const k = cleUrl(p);
      if (k !== null) dansPlanPages.add(k);
    }
  }
  if (pagesLues === 0) return { issue: "saute", motif: "plans_pages_illisibles" };

  // 3. Pages indexables selon l'inventaire du site (SiteRoute), par paquets.
  const cheminsPages = [
    ...new Set(couples.map((c) => cheminSite(c.page)).filter((c): c is string => c !== null)),
  ];
  const nonIndexables = new Set<string>();
  const connues = new Set<string>();
  for (let i = 0; i < cheminsPages.length; i += 500) {
    const lot = await deps.prisma.siteRoute.findMany({
      where: { pathRendered: { in: cheminsPages.slice(i, i + 500) } },
      select: { pathRendered: true, isIndexable: true, status: true, removedAt: true },
    });
    for (const r of lot) {
      if (typeof r.pathRendered !== "string") continue;
      connues.add(r.pathRendered);
      if (!r.isIndexable || r.status !== "live" || r.removedAt !== null) {
        nonIndexables.add(r.pathRendered);
      }
    }
  }

  const parDefaut: Record<DefautPlanImages, number> = {
    image_non_200: 0,
    image_pas_une_image: 0,
    page_hors_plan_de_pages: 0,
    page_non_indexable: 0,
    page_inconnue_inventaire: 0,
    plan_images_hors_index: 0,
  };
  const echantillon: Array<{ defaut: DefautPlanImages; chemin: string }> = [];
  const parTypeEchantillon: Record<string, number> = {};
  const noter = (defaut: DefautPlanImages, chemin: string) => {
    parDefaut[defaut] += 1;
    const deja = parTypeEchantillon[defaut] ?? 0;
    if (deja < ECHANTILLON_PAR_DEFAUT) {
      parTypeEchantillon[defaut] = deja + 1;
      echantillon.push({ defaut, chemin });
    }
  };

  for (const c of horsIndex) noter("plan_images_hors_index", c);

  // Défauts de PAGE : une fois par page distincte.
  const pagesVues = new Set<string>();
  for (const c of couples) {
    const cle = cleUrl(c.page);
    const chemin = cheminSite(c.page);
    if (cle === null || chemin === null || pagesVues.has(cle)) continue;
    pagesVues.add(cle);
    // Fiches galerie : leur plan est `sitemaps/images-fr.xml` lui-même (aligné sur #3295, qui range
    // la galerie sous ce plan) ; aucun plan de pages ne les porte, ce n'est donc pas un défaut.
    const galerie = /^\/(?:fr|en)\/galerie\/[^/]+$/.test(chemin);
    if (galerie) continue;
    if (!dansPlanPages.has(cle)) noter("page_hors_plan_de_pages", chemin);
    else if (nonIndexables.has(chemin)) noter("page_non_indexable", chemin);
    // Absente de SiteRoute (galerie, vues…) : pas forcément non indexable → défaut distinct,
    // compté mais jamais confondu avec une page prouvée non indexable.
    else if (!connues.has(chemin)) noter("page_inconnue_inventaire", chemin);
  }

  // Défauts d'IMAGE : tranche bornée, reprise au curseur. Les défauts des tranches précédentes sont
  // gardés par chemin jusqu'à leur nouveau sondage (une image qui sort des plans est oubliée).
  const images = [...new Set(couples.map((c) => c.image))]
    .filter((u) => cheminSite(u) !== null)
    .sort();
  const precedent = await lireInstantanePlans(deps.prisma);
  let curseur = precedent && precedent.curseur < images.length ? precedent.curseur : 0;
  const tranche = images.slice(curseur, curseur + IMAGES_PAR_PASSAGE);
  // Clé = chemin + requête : toutes les images du blog partagent `/_next/image` et ne se distinguent
  // que par `?url=…`. Le chemin seul les ferait s'effacer entre elles.
  const cheminsImages = new Set(images.map((u) => cleUrl(u) ?? ""));
  const defautsImages: Record<string, DefautPlanImages> = {};
  const gardes = precedent?.defautsImages;
  if (gardes && typeof gardes === "object" && !Array.isArray(gardes)) {
    for (const [chemin, d] of Object.entries(gardes)) {
      if (cheminsImages.has(chemin) && (d === "image_non_200" || d === "image_pas_une_image")) {
        defautsImages[chemin] = d;
      }
    }
  }
  let sondees = 0;
  for (const u of tranche) {
    const chemin = cleUrl(u) ?? "";
    const r = await sonder(u);
    const v = verdictImage(r);
    sondees += 1;
    if (v !== null) defautsImages[chemin] = v;
    // Injoignable (statut null) : on garde le verdict précédent ; image revenue en 200 : défaut levé.
    else if (r.statut !== null) delete defautsImages[chemin];
    await attendre(PAUSE_MS);
  }
  for (const [cle, d] of Object.entries(defautsImages)) noter(d, cle.split("?")[0] ?? cle);
  curseur += tranche.length;
  if (curseur >= images.length) curseur = 0;

  const valeur: InstantanePlansImages = {
    calculeLe: maintenant.toISOString(),
    curseur,
    plansImages: imagesLues,
    plansPages: pagesLues,
    couples: couples.length,
    imagesDistinctes: images.length,
    imagesSondees: sondees,
    parDefaut,
    defautsImages,
    echantillon,
    plansPagesIllisibles: pagesIllisibles,
  };
  const json = JSON.parse(JSON.stringify(valeur)) as object;
  await deps.prisma.contentGenConfig.upsert({
    where: { key: CLE_CONFIG_PLANS_IMAGES },
    update: { value: json },
    create: {
      key: CLE_CONFIG_PLANS_IMAGES,
      value: json,
      description:
        "Contrôle de tous les plans d'images : image 200 + image/*, page dans un plan de pages et indexable (V5-2)",
    },
  });
  return {
    issue: "fait",
    couples: couples.length,
    sondees,
    defauts: Object.values(parDefaut).reduce((s, n) => s + n, 0),
  };
}

/** Lecture tolérante : toute valeur illisible rend `null` (jamais un zéro). */
export async function lireInstantanePlans(
  prisma: Pick<PrismaClient, "contentGenConfig">,
): Promise<InstantanePlansImages | null> {
  const ligne = await prisma.contentGenConfig.findUnique({
    where: { key: CLE_CONFIG_PLANS_IMAGES },
  });
  const v = ligne?.value;
  if (typeof v !== "object" || v === null || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  if (typeof o["curseur"] !== "number" || typeof o["parDefaut"] !== "object") return null;
  return o as unknown as InstantanePlansImages;
}

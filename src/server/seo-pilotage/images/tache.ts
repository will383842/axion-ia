/**
 * Tâche hebdomadaire « controle-images » (lot 30). MESURE et ALERTE seulement.
 *
 * Aucune métadonnée n'est écrite, rien dans `src/server/image-bank/**`. La seule écriture est
 * l'instantané `ContentGenConfig` clé `seo:images` (aucune migration).
 *
 * ÉTEINTE PAR DÉFAUT : sans `CONTROLE_IMAGES_ENABLED="true"` exact, elle saute AVANT toute lecture
 * de base et tout appel réseau. Source absente (sitemap illisible) = « indisponible » : on garde
 * l'instantané précédent, on n'écrit jamais un zéro.
 *
 * Pagination : au plus `PAGES_PAR_PASSAGE` pages lues par passage, reprise au `curseur` stocké ;
 * l'agrégat porte sur toutes les pages relevées (les passages précédents sont conservés).
 *
 * Journaux : des NOMBRES seulement, jamais une requête ni une URL.
 */
import { join } from "node:path";

import { enregistrerPoint, resumerImages } from "../series/ecrire";
import type { PrismaClient } from "../../../../prisma/generated/client";

import { HOTE_SITE, TAILLE_HTML_MAX } from "../citabilite/score";
import {
  analyserPage,
  cheminDe,
  extraireSitemapImages,
  PLANS_IMAGES_SERVIS,
  plansImagesDeIndex,
  type DefautPage,
} from "./analyse";
import { agreger, releverChemin, type AgregatImages, type ReleveChemin } from "./agregat";
import type { GroupeDoublons } from "./doublons";
import { typePageDepuisChemin } from "../donnees/types-page";

export const CLE_CONFIG_IMAGES = "seo:images";
export const SITEMAP_IMAGES_FR = `https://${HOTE_SITE}/sitemaps/images-fr.xml`;
export const SITEMAP_INDEX_IMAGES = `https://${HOTE_SITE}/sitemap-index.xml`;
export const PAGES_PAR_PASSAGE = 150;
/** Plafond de pages gardées dans l'instantané. */
export const PAGES_MAX = 1500;
const TIMEOUT_MS = 10_000;
const PAUSE_MS = 250;
const TAILLE_XML_MAX = 5_000_000;
/** Sous-dossier de `public/` examiné par le rapport des doublons. */
export const DOSSIER_BANQUE = "illustrations";
/** Plafonds des listes gardées dans l'instantané (les totaux restent entiers). */
export const GROUPES_MAX = 50;
export const ORPHELINES_MAX = 100;

/** P-images-5 : rapport seulement, aucune suppression. */
export interface ReleveDoublons {
  readonly calculeLe: string;
  readonly fichiers: number;
  readonly totalGroupes: number;
  readonly groupes: readonly GroupeDoublons[];
  readonly totalOrphelines: number;
  readonly orphelines: readonly string[];
}

export interface InstantaneImages {
  readonly calculeLe: string;
  readonly curseur: number;
  readonly totalPages: number;
  readonly releves: readonly ReleveChemin[];
  readonly agregat: AgregatImages;
  /** Absent tant que le rapport des doublons est éteint ou n'a jamais abouti. */
  readonly doublons?: ReleveDoublons;
}

export type IssueImages =
  | { readonly issue: "saute"; readonly motif: string }
  | {
      readonly issue: "fait";
      readonly pages: number;
      readonly images: number;
      readonly echecs: number;
      readonly alertes: number;
      /** Plans d'images lus ce passage. */
      readonly plans: number;
    };

export interface DepsImages {
  readonly prisma: Pick<PrismaClient, "siteRoute" | "contentGenConfig">;
  readonly lireTexte?: (url: string) => Promise<string | null>;
  /** Code HTTP d'une URL (HEAD), `null` si injoignable. */
  readonly statut?: (url: string) => Promise<number | null>;
  readonly maintenant?: () => Date;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly attendre?: (ms: number) => Promise<void>;
  /** Racine de `public/` et dossiers de code à relire (défaut : depuis le répertoire courant). */
  readonly banque?: { readonly racinePublic: string; readonly code: readonly string[] };
}

/** ÉTEINT PAR DÉFAUT, en plus de `CONTROLE_IMAGES_ENABLED`. */
export function doublonsImagesActifs(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["IMAGES_DOUBLONS_ENABLED"] === "true";
}

/** `null` si la banque ou le code sont illisibles : « indisponible », jamais un zéro. */
async function releverDoublons(
  banque: NonNullable<DepsImages["banque"]>,
  cites: ReadonlySet<string>,
  maintenant: Date,
): Promise<ReleveDoublons | null> {
  try {
    const { rapportDoublons, referencesDuCode } = await import("./doublons");
    const code = await referencesDuCode(banque.code);
    const r = await rapportDoublons(
      banque.racinePublic,
      DOSSIER_BANQUE,
      new Set([...code.noms, ...cites]),
      code.motifs,
    );
    if (r.fichiers === 0) return null;
    return {
      calculeLe: maintenant.toISOString(),
      fichiers: r.fichiers,
      totalGroupes: r.groupes.length,
      groupes: r.groupes.slice(0, GROUPES_MAX),
      totalOrphelines: r.orphelines.length,
      orphelines: r.orphelines.slice(0, ORPHELINES_MAX),
    };
  } catch {
    return null;
  }
}

export function controleImagesActif(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["CONTROLE_IMAGES_ENABLED"] === "true";
}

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

async function statutPublic(url: string): Promise<number | null> {
  try {
    const r = await fetch(url, {
      method: "HEAD",
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { "user-agent": "AxionIA-ControleImages/1.0" },
    });
    return r.status;
  } catch {
    return null;
  }
}

function urlOg(og: string): string | null {
  if (og.startsWith("/") && !og.startsWith("//")) return `https://${HOTE_SITE}${og}`;
  try {
    const u = new URL(og);
    if (u.protocol !== "https:") return null;
    return u.hostname === HOTE_SITE || u.hostname.endsWith(`.${HOTE_SITE}`) ? u.href : null;
  } catch {
    return null;
  }
}

export async function tacheControleImages(deps: DepsImages): Promise<IssueImages> {
  if (!controleImagesActif(deps.env ?? process.env)) {
    return { issue: "saute", motif: "controle_images_eteint" };
  }
  const { prisma } = deps;
  const lire = deps.lireTexte ?? lireTextePublic;
  const statut = deps.statut ?? statutPublic;
  const attendre = deps.attendre ?? ((ms) => new Promise<void>((r) => setTimeout(r, ms)));
  const maintenant = (deps.maintenant ?? (() => new Date()))();

  // TOUS les plans d'images : ceux de l'index, plus ceux que le site sert (même hors index).
  const index = await lire(SITEMAP_INDEX_IMAGES);
  // Index illisible : on saute sans rien écrire ni avancer le curseur.
  if (index === null) return { issue: "saute", motif: "sitemap_images_indisponible" };
  const cheminsIndex = plansImagesDeIndex(index);
  const urlsPlans = [
    ...new Set([...PLANS_IMAGES_SERVIS, ...cheminsIndex].map((c) => `https://${HOTE_SITE}${c}`)),
  ];
  const urlsIndex = new Set(cheminsIndex.map((c) => `https://${HOTE_SITE}${c}`));
  const locsParChemin = new Map<string, string[]>();
  const dansSitemap: string[] = [];
  // Noms de fichiers cités par un plan ou une page lue : jamais orphelins.
  const cites = new Set<string>();
  const citer = (url: string): void => {
    const nom = url.split(/[?#]/)[0]?.split("/").pop();
    if (nom) cites.add(nom);
  };
  let plansLus = 0;
  for (const u of urlsPlans) {
    const xml = await lire(u);
    if (xml === null) {
      // Un plan annoncé par l'index mais illisible : on saute (les relevés précédents restent).
      if (urlsIndex.has(u)) return { issue: "saute", motif: "plan_index_illisible" };
      continue;
    }
    plansLus += 1;
    for (const p of extraireSitemapImages(xml)) dansSitemap.push(p.chemin);
    for (const bloc of xml.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
      for (const m of (bloc[1] ?? "").matchAll(/<image:loc>\s*([^<]+?)\s*<\/image:loc>/g)) {
        citer(m[1] ?? "");
      }
      const loc = /<loc>\s*([^<\s]+)\s*<\/loc>/.exec(bloc[1] ?? "")?.[1];
      const c = loc ? cheminDe(loc) : null;
      if (!c) continue;
      const l = (bloc[1] ?? "").matchAll(/<image:loc>\s*([^<]+?)\s*<\/image:loc>/g);
      locsParChemin.set(c, [...(locsParChemin.get(c) ?? []), ...[...l].map((m) => m[1] ?? "")]);
    }
  }
  if (plansLus === 0) return { issue: "saute", motif: "sitemap_images_indisponible" };

  const routes = await prisma.siteRoute.findMany({
    where: {
      isIndexable: true,
      status: "live",
      visibility: "public",
      removedAt: null,
      pathRendered: { startsWith: "/fr" },
    },
    select: { pathRendered: true },
    orderBy: { gscImpressions: { sort: "desc", nulls: "last" } },
    take: PAGES_MAX,
  });
  const chemins = [
    ...new Set([
      ...dansSitemap,
      ...routes
        .map((r) => r.pathRendered)
        .filter((p): p is string => typeof p === "string" && p.startsWith("/")),
    ]),
  ]
    .filter((c) => c === (cheminDe(c) ?? "") && /^\/fr(?:\/|$)/.test(c))
    .sort()
    .slice(0, PAGES_MAX);
  if (chemins.length === 0) return { issue: "saute", motif: "aucune_page" };

  const precedent = await lireInstantane(prisma);
  let curseur = precedent && precedent.curseur < chemins.length ? precedent.curseur : 0;
  const tranche = chemins.slice(curseur, curseur + PAGES_PAR_PASSAGE);
  const nouveaux = new Map<string, ReleveChemin>();
  const statutsOg = new Map<string, boolean>();
  let echecs = 0;

  for (const chemin of tranche) {
    const html = await lire(`https://${HOTE_SITE}${chemin}`);
    if (html === null) {
      echecs += 1;
    } else {
      const a = analyserPage(html.slice(0, TAILLE_HTML_MAX), {
        chemin,
        locsDuPlan: locsParChemin.get(chemin) ?? [],
      });
      const defautsPage: DefautPage[] = [];
      if (a.locsAbsentes > 0) defautsPage.push("image_loc_absente_du_html");
      if (a.ogDiffereJsonLd) defautsPage.push("og_image_differente_jsonld");
      if (a.ogImage === null) defautsPage.push("og_image_absente");
      else {
        const u = urlOg(a.ogImage);
        if (u !== null) {
          let ok = statutsOg.get(u);
          if (ok === undefined) {
            ok = (await statut(u)) === 200;
            statutsOg.set(u, ok);
          }
          if (!ok) defautsPage.push("og_image_inaccessible");
        }
      }
      for (const i of a.images) cites.add(i.fichier);
      if (a.ogImage) citer(a.ogImage);
      nouveaux.set(chemin, releverChemin(chemin, a.images, defautsPage));
    }
    await attendre(PAUSE_MS);
  }
  if (nouveaux.size === 0) return { issue: "saute", motif: "aucune_page_lue" };
  curseur += tranche.length;
  if (curseur >= chemins.length) curseur = 0;

  const vivants = new Set(chemins);
  const fusion = new Map<string, ReleveChemin>();
  for (const r of precedent?.releves ?? []) {
    if (vivants.has(r.chemin)) fusion.set(r.chemin, { ...r, type: typePageDepuisChemin(r.chemin) });
  }
  for (const [c, r] of nouveaux) fusion.set(c, r);
  const releves = [...fusion.values()];
  const agregat = agreger(releves);

  const env = deps.env ?? process.env;
  const doublons = doublonsImagesActifs(env)
    ? ((await releverDoublons(
        deps.banque ?? {
          racinePublic: join(process.cwd(), "public"),
          code: [join(process.cwd(), "src")],
        },
        cites,
        maintenant,
      )) ?? precedent?.doublons)
    : undefined;

  const valeur: InstantaneImages = {
    calculeLe: maintenant.toISOString(),
    curseur,
    totalPages: chemins.length,
    releves,
    agregat,
    ...(doublons ? { doublons } : {}),
  };
  const json = JSON.parse(JSON.stringify(valeur)) as object;
  await prisma.contentGenConfig.upsert({
    where: { key: CLE_CONFIG_IMAGES },
    update: { value: json },
    create: {
      key: CLE_CONFIG_IMAGES,
      value: json,
      description:
        "Contrôle des métadonnées des images (lot 30, relevé hebdomadaire, lecture seule)",
    },
  });
  await enregistrerPoint(
    prisma,
    "images",
    resumerImages(valeur),
    maintenant,
    deps.env ?? process.env,
  );
  return {
    issue: "fait",
    pages: nouveaux.size,
    images: [...nouveaux.values()].reduce((s, r) => s + r.images, 0),
    echecs,
    alertes: agregat.typesEnAlerte.length,
    plans: plansLus,
  };
}

function lireDoublons(v: unknown): ReleveDoublons | null {
  if (typeof v !== "object" || v === null) return null;
  const d = v as Partial<ReleveDoublons>;
  return typeof d.calculeLe === "string" &&
    typeof d.fichiers === "number" &&
    typeof d.totalGroupes === "number" &&
    typeof d.totalOrphelines === "number" &&
    Array.isArray(d.groupes) &&
    d.groupes.every((g) => Array.isArray(g?.chemins)) &&
    Array.isArray(d.orphelines)
    ? (d as ReleveDoublons)
    : null;
}

/** Lecture tolérante : toute valeur illisible rend `null` (jamais un zéro). */
export async function lireInstantane(
  prisma: Pick<PrismaClient, "contentGenConfig">,
): Promise<InstantaneImages | null> {
  const ligne = await prisma.contentGenConfig.findUnique({ where: { key: CLE_CONFIG_IMAGES } });
  const v = ligne?.value;
  if (typeof v !== "object" || v === null || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  if (!Array.isArray(o["releves"]) || typeof o["curseur"] !== "number") return null;
  const releves = (o["releves"] as unknown[]).filter(
    (r): r is ReleveChemin =>
      typeof r === "object" &&
      r !== null &&
      typeof (r as { chemin?: unknown }).chemin === "string" &&
      typeof (r as { images?: unknown }).images === "number",
  );
  const doublons = lireDoublons(o["doublons"]);
  return {
    ...(doublons ? { doublons } : {}),
    calculeLe: typeof o["calculeLe"] === "string" ? o["calculeLe"] : "",
    curseur: o["curseur"],
    totalPages: typeof o["totalPages"] === "number" ? o["totalPages"] : releves.length,
    releves,
    agregat: agreger(releves),
  };
}

/**
 * Contrôle d'UNE page publiée (V5-1) + journal + alerte. MESURE seulement : aucune écriture sur le site.
 *
 * Journal : `ContentGenConfig` clé `seo:controle-publication` (aucune migration) — les 200 derniers
 * contrôles (chemin seulement, jamais d'URL complète ni de requête), des compteurs par type, et la
 * date de la dernière alerte par chemin (au plus une alerte par chemin et par 24 h : anti-bruit).
 * Alerte au PREMIER écart d'une page. Source illisible = « indisponible » : jamais un zéro ni une alerte.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";

import { HOTE_SITE } from "../citabilite/score";
import { annonceAttendue, filAttendu } from "./attendus";
import { analyserHtml, decoderEntitesHtml, normaliserUrl, verdictPublication } from "./analyse";
import {
  CLE_CONFIG_CONTROLE_PUBLICATION,
  PLANS_ISR,
  PLANS_MAX_EPINGLE,
  PLANS_PAR_TYPE,
  TOUS_LES_PLANS_DE_PAGES,
  type ControlePublicationJobData,
  type DefautPublication,
  type TypePublication,
} from "./types";

const TIMEOUT_MS = 15_000;
const TAILLE_MAX = 6_000_000;
const JOURNAL_MAX = 200;
const ALERTES_MAX = 300;
const SILENCE_ALERTE_MS = 24 * 3_600_000;
/** Plafond GLOBAL d'alertes détaillées par passage (= fenêtre de 10 min : un lot publié se contrôle en une fois). */
export const PLAFOND_ALERTES_PASSAGE = 10;
export const FENETRE_PASSAGE_MS = 10 * 60_000;
const UA = "AxionIA-ControlePublication/1.0";

export interface ReponseLue {
  readonly statut: number;
  readonly enTeteRobots: string | null;
  readonly corps: string;
}

export interface DepsControlePublication {
  readonly prisma: Pick<PrismaClient, "contentGenConfig">;
  readonly lire?: (url: string) => Promise<ReponseLue | null>;
  readonly alerter?: (message: string) => Promise<boolean>;
  readonly maintenant?: () => Date;
  readonly env?: Readonly<Record<string, string | undefined>>;
}

export function controlePublicationActif(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["CONTROLE_PUBLICATION_ENABLED"] === "true";
}

/** Seule une adresse HTTPS de l'hôte du site est lue (jamais un hôte arbitraire). */
export function urlDuSite(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && u.hostname === HOTE_SITE;
  } catch {
    return false;
  }
}

async function lirePublic(url: string): Promise<ReponseLue | null> {
  try {
    const r = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { "user-agent": UA, "cache-control": "no-cache" },
    });
    const t = r.status === 200 ? await r.text() : "";
    return {
      statut: r.status,
      enTeteRobots: r.headers.get("x-robots-tag"),
      corps: t.length > TAILLE_MAX ? "" : t,
    };
  } catch {
    return null;
  }
}

/** Durée de vie du cache de lecture des plans dans le worker (un lot d'épingles lit les mêmes plans). */
export const CACHE_PLANS_MS = 2 * 60_000;
const cachePlans = new Map<string, { le: number; valeur: Set<string> | string[] | null }>();

/** Vide le cache des plans (tests, ou lecture forcée). */
export function viderCachePlans(): void {
  cachePlans.clear();
}

async function lireAvecCache<T extends Set<string> | string[]>(
  cle: string,
  frais: boolean,
  lecture: () => Promise<T | null>,
): Promise<{ valeur: T | null; depuisCache: boolean }> {
  const e = cachePlans.get(cle);
  if (!frais && e && Date.now() - e.le < CACHE_PLANS_MS) {
    return { valeur: e.valeur as T | null, depuisCache: true };
  }
  const valeur = await lecture();
  // Une lecture ratée n'est jamais gardée : le passage suivant réessaie.
  if (valeur !== null) cachePlans.set(cle, { le: Date.now(), valeur });
  return { valeur, depuisCache: false };
}

/**
 * Plans de pages listés par `sitemap-index.xml` (hôte du site, hors plans d'images). `null` si l'index
 * est illisible : l'appelant traite alors le plan comme indisponible (jamais une fausse alerte).
 */
async function plansDePagesDeLIndex(
  lire: (u: string) => Promise<ReponseLue | null>,
  cle: string,
): Promise<string[] | null> {
  const r = await lire(`https://${HOTE_SITE}/sitemap-index.xml${cle}`);
  if (!r || r.statut !== 200) return null;
  const chemins: string[] = [];
  for (const m of r.corps.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)) {
    try {
      const u = new URL(decoderEntitesHtml(m[1] ?? ""));
      if (u.protocol !== "https:" || u.hostname !== HOTE_SITE) continue;
      if (/\/(?:sitemaps\/images-[^/]+|sitemap-images-[^/]+)\.xml$/.test(u.pathname)) continue;
      chemins.push(u.pathname + u.search);
    } catch {
      /* loc illisible : ignorée */
    }
  }
  return chemins.slice(0, PLANS_MAX_EPINGLE);
}

/**
 * Ensemble des adresses normalisées des plans donnés ; `null` si AUCUN plan n'a pu être lu.
 * FRAÎCHEUR : les plans sont servis avec `s-maxage=600, stale-while-revalidate=3600` derrière Cloudflare
 * et la publication ne les purge pas. Une requête portant un paramètre unique ne correspond à aucune entrée
 * du cache Cloudflare : les routes `force-dynamic` (blog, actualités, connaissances, vidéos, images)
 * répondent d'après la base du moment (`sitemaps/equipe.xml` aussi). ⚠️ Les plans `/sitemap/*.xml` (`qr`) sortent
 * de la route de métadonnées en ISR (86 400 s) : le paramètre ne contourne PAS ce cache, ces plans peuvent être plus
 * vieux que la publication — ils ne sont donc pas contrôlés ici (voir `PLANS_ISR`).
 *
 * CHARGE : l'index et chaque plan sont gardés `CACHE_PLANS_MS` dans le worker, pour qu'un lot d'épingles
 * ne relise pas ~60 plans par adresse. `frais` = relecture forcée, sans cache.
 */
async function lirePlans(
  paths: readonly string[],
  lire: (u: string) => Promise<ReponseLue | null>,
  cleFraicheur: string,
  frais: boolean,
): Promise<{ plans: Set<string> | null; depuisCache: boolean }> {
  let chemins = paths;
  let depuisCache = false;
  if (paths.includes(TOUS_LES_PLANS_DE_PAGES)) {
    const idx = await lireAvecCache<string[]>("index", frais, () =>
      plansDePagesDeLIndex(lire, cleFraicheur),
    );
    if (idx.valeur === null) return { plans: null, depuisCache: false };
    depuisCache = idx.depuisCache;
    chemins = [...paths.filter((p) => p !== TOUS_LES_PLANS_DE_PAGES), ...idx.valeur];
  }
  const ensemble = new Set<string>();
  let lus = 0;
  for (const p of chemins) {
    const sep = p.includes("?") ? "&" : "?";
    const un = await lireAvecCache<Set<string>>(`plan:${p}`, frais, async () => {
      const r = await lire(
        `https://${HOTE_SITE}${p}${cleFraicheur ? `${sep}${cleFraicheur.slice(1)}` : ""}`,
      );
      if (!r || r.statut !== 200) return null;
      const locs = new Set<string>();
      for (const m of r.corps.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)) {
        const k = normaliserUrl(decoderEntitesHtml(m[1] ?? ""));
        if (k !== null) locs.add(k);
      }
      return locs;
    });
    if (un.valeur === null) continue;
    if (un.depuisCache) depuisCache = true;
    lus += 1;
    for (const k of un.valeur) ensemble.add(k);
  }
  return { plans: lus === 0 ? null : ensemble, depuisCache };
}

export interface ResultatControle {
  readonly type: TypePublication;
  readonly chemin: string;
  readonly statut: number | null;
  readonly defauts: readonly DefautPublication[];
  readonly planIndisponible: boolean;
}

export async function controlerPublication(
  job: ControlePublicationJobData,
  lire: (url: string) => Promise<ReponseLue | null>,
): Promise<ResultatControle> {
  const chemin = new URL(job.url).pathname;
  const page = await lire(job.url);
  if (page === null) {
    return {
      type: job.type,
      chemin,
      statut: null,
      defauts: ["page_illisible"],
      planIndisponible: false,
    };
  }
  const analyse = page.statut === 200 ? analyserHtml(page.corps, page.enTeteRobots) : null;
  let dansPlan: boolean | null = null;
  // Plans ISR (qr) : non contrôlés ici, jamais comptés « indisponibles » (choix, pas panne).
  const planControle = !PLANS_ISR.includes(job.type);
  if (analyse !== null && planControle) {
    const cle = normaliserUrl(job.url);
    const fraicheur = `?controle=${Date.now().toString(36)}`;
    const premiere = await lirePlans(PLANS_PAR_TYPE[job.type], lire, fraicheur, false);
    const { depuisCache } = premiere;
    let { plans } = premiere;
    // Absente d'un plan LU DU CACHE : le plan a pu être gardé avant la publication → une relecture fraîche
    // tranche (rare : seulement les vraies absences).
    if (plans !== null && cle !== null && !plans.has(cle) && depuisCache) {
      ({ plans } = await lirePlans(PLANS_PAR_TYPE[job.type], lire, fraicheur, true));
    }
    dansPlan = plans === null || cle === null ? null : plans.has(cle);
  }
  const defauts = analyse
    ? verdictPublication({
        statut: page.statut,
        analyse,
        url: job.url,
        robotsAttendu: job.robotsAttendu,
        dansPlan,
        filAttendu: filAttendu(job.type),
        annonceAttendue: annonceAttendue(chemin),
      })
    : verdictPublication({ statut: page.statut, analyse: null, url: job.url, dansPlan: null });
  return {
    type: job.type,
    chemin,
    statut: page.statut,
    defauts: analyse === null && page.statut !== 200 ? ["statut_non_200"] : defauts,
    planIndisponible: analyse !== null && planControle && dansPlan === null,
  };
}

export interface LigneJournal {
  readonly le: string;
  readonly type: TypePublication;
  readonly chemin: string;
  readonly statut: number | null;
  readonly ok: boolean;
  readonly defauts: readonly DefautPublication[];
}
export interface JournalControlePublication {
  readonly derniers: readonly LigneJournal[];
  readonly parType: Readonly<Record<string, { controles: number; ecarts: number }>>;
  readonly alertes: Readonly<Record<string, string>>;
  /** Passage en cours : alertes détaillées envoyées et écarts au-delà du plafond. Absent = aucun passage. */
  readonly passage?: {
    readonly debut: string;
    readonly envoyees: number;
    readonly en_plus: number;
  };
}

export async function lireJournal(
  prisma: Pick<PrismaClient, "contentGenConfig">,
): Promise<JournalControlePublication | null> {
  const ligne = await prisma.contentGenConfig.findUnique({
    where: { key: CLE_CONFIG_CONTROLE_PUBLICATION },
  });
  const v = ligne?.value;
  if (typeof v !== "object" || v === null || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  if (!Array.isArray(o["derniers"])) return null;
  return {
    derniers: o["derniers"] as LigneJournal[],
    parType: (typeof o["parType"] === "object" && o["parType"] !== null
      ? o["parType"]
      : {}) as JournalControlePublication["parType"],
    alertes: (typeof o["alertes"] === "object" && o["alertes"] !== null
      ? o["alertes"]
      : {}) as JournalControlePublication["alertes"],
    ...(typeof o["passage"] === "object" && o["passage"] !== null
      ? { passage: o["passage"] as NonNullable<JournalControlePublication["passage"]> }
      : {}),
  };
}

export type IssueControlePublication =
  | { readonly issue: "saute"; readonly motif: string }
  | {
      readonly issue: "fait";
      readonly ok: boolean;
      readonly defauts: number;
      readonly alerte: boolean;
    };

export async function tacheControlePublication(
  job: ControlePublicationJobData,
  deps: DepsControlePublication,
): Promise<IssueControlePublication> {
  if (!controlePublicationActif(deps.env ?? process.env)) {
    return { issue: "saute", motif: "controle_publication_eteint" };
  }
  if (!urlDuSite(job.url)) return { issue: "saute", motif: "url_hors_site" };
  const lire = deps.lire ?? lirePublic;
  const maintenant = (deps.maintenant ?? (() => new Date()))();
  const r = await controlerPublication(job, lire);
  if (r.defauts.length === 1 && r.defauts[0] === "page_illisible") {
    // Réseau en panne côté worker : pas un défaut de la page, rien n'est écrit.
    return { issue: "saute", motif: "page_illisible" };
  }
  const ok = r.defauts.length === 0;

  const precedent = await lireJournal(deps.prisma);
  const derniers = [
    ...(precedent?.derniers ?? []),
    {
      le: maintenant.toISOString(),
      type: r.type,
      chemin: r.chemin,
      statut: r.statut,
      ok,
      defauts: r.defauts,
    },
  ].slice(-JOURNAL_MAX);
  const parType: Record<string, { controles: number; ecarts: number }> = {
    ...(precedent?.parType ?? {}),
  };
  const c = parType[r.type] ?? { controles: 0, ecarts: 0 };
  parType[r.type] = { controles: c.controles + 1, ecarts: c.ecarts + (ok ? 0 : 1) };

  let alertes = { ...(precedent?.alertes ?? {}) };
  let alerte = false;
  const derniereAlerte = alertes[r.chemin] ? Date.parse(alertes[r.chemin] as string) : NaN;
  const silence =
    Number.isFinite(derniereAlerte) && maintenant.getTime() - derniereAlerte < SILENCE_ALERTE_MS;
  // Plafond global par passage : au plus PLAFOND_ALERTES_PASSAGE alertes détaillées, puis une ligne de synthèse.
  let passage = precedent?.passage;
  if (
    !passage ||
    !(maintenant.getTime() - Date.parse(passage.debut) < FENETRE_PASSAGE_MS) ||
    maintenant.getTime() < Date.parse(passage.debut)
  ) {
    passage = { debut: maintenant.toISOString(), envoyees: 0, en_plus: 0 };
  }
  if (!ok && !silence && deps.alerter) {
    if (passage.envoyees < PLAFOND_ALERTES_PASSAGE) {
      alerte = await deps
        .alerter(
          `Contrôle après publication (${r.type}) : ${r.chemin} — ${r.defauts.join(", ")}` +
            (r.statut !== null ? ` (code ${r.statut})` : ""),
        )
        .catch(() => false);
      if (alerte) {
        alertes[r.chemin] = maintenant.toISOString();
        passage = { ...passage, envoyees: passage.envoyees + 1 };
      }
    } else {
      const enPlus = passage.en_plus + 1;
      passage = { ...passage, en_plus: enPlus };
      // Synthèse au premier écart au-delà du plafond, puis tous les 10 : jamais une rafale.
      if (enPlus === 1 || enPlus % 10 === 0) {
        await deps
          .alerter(
            `Contrôle après publication : ${enPlus} autre${enPlus > 1 ? "s" : ""} écart${enPlus > 1 ? "s" : ""} au-delà de ${PLAFOND_ALERTES_PASSAGE} alertes (détail au journal du contrôle).`,
          )
          .catch(() => false);
      }
    }
  }
  alertes = Object.fromEntries(Object.entries(alertes).slice(-ALERTES_MAX));

  const valeur: JournalControlePublication = { derniers, parType, alertes, passage };
  const json = JSON.parse(JSON.stringify(valeur)) as object;
  await deps.prisma.contentGenConfig.upsert({
    where: { key: CLE_CONFIG_CONTROLE_PUBLICATION },
    update: { value: json },
    create: {
      key: CLE_CONFIG_CONTROLE_PUBLICATION,
      value: json,
      description:
        "Contrôle automatique ~60 s après chaque publication (V5-1) : 200, robots, canonique, JSON-LD, plan",
    },
  });
  return { issue: "fait", ok, defauts: r.defauts.length, alerte };
}

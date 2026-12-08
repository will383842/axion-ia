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
import { analyserHtml, decoderEntitesHtml, normaliserUrl, verdictPublication } from "./analyse";
import {
  CLE_CONFIG_CONTROLE_PUBLICATION,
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
 * du cache : la route (force-dynamic) répond d'après la base du moment, donc elle voit l'article publié.
 */
async function lirePlans(
  paths: readonly string[],
  lire: (u: string) => Promise<ReponseLue | null>,
  cleFraicheur: string,
): Promise<Set<string> | null> {
  let chemins = paths;
  if (paths.includes(TOUS_LES_PLANS_DE_PAGES)) {
    const deIndex = await plansDePagesDeLIndex(lire, cleFraicheur);
    if (deIndex === null) return null;
    chemins = [...paths.filter((p) => p !== TOUS_LES_PLANS_DE_PAGES), ...deIndex];
  }
  const ensemble = new Set<string>();
  let lus = 0;
  for (const p of chemins) {
    const sep = p.includes("?") ? "&" : "?";
    const r = await lire(
      `https://${HOTE_SITE}${p}${cleFraicheur ? `${sep}${cleFraicheur.slice(1)}` : ""}`,
    );
    if (!r || r.statut !== 200) continue;
    lus += 1;
    for (const m of r.corps.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)) {
      const k = normaliserUrl(decoderEntitesHtml(m[1] ?? ""));
      if (k !== null) ensemble.add(k);
    }
  }
  return lus === 0 ? null : ensemble;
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
  if (analyse !== null) {
    const plans = await lirePlans(
      PLANS_PAR_TYPE[job.type],
      lire,
      `?controle=${Date.now().toString(36)}`,
    );
    const cle = normaliserUrl(job.url);
    dansPlan = plans === null || cle === null ? null : plans.has(cle);
  }
  const defauts = analyse
    ? verdictPublication({
        statut: page.statut,
        analyse,
        url: job.url,
        robotsAttendu: job.robotsAttendu,
        dansPlan,
      })
    : verdictPublication({ statut: page.statut, analyse: null, url: job.url, dansPlan: null });
  return {
    type: job.type,
    chemin,
    statut: page.statut,
    defauts: analyse === null && page.statut !== 200 ? ["statut_non_200"] : defauts,
    planIndisponible: analyse !== null && dansPlan === null,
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
  if (!ok && !silence && deps.alerter) {
    alerte = await deps
      .alerter(
        `Contrôle après publication (${r.type}) : ${r.chemin} — ${r.defauts.join(", ")}` +
          (r.statut !== null ? ` (code ${r.statut})` : ""),
      )
      .catch(() => false);
    if (alerte) alertes[r.chemin] = maintenant.toISOString();
  }
  alertes = Object.fromEntries(Object.entries(alertes).slice(-ALERTES_MAX));

  const valeur: JournalControlePublication = { derniers, parType, alertes };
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

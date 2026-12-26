/**
 * Tâche « sondes » (lot 15) : sondes hors API (CrUX, Safe Browsing, HTTPS, vidéo, exploration maison).
 *
 * ÉTEINTE PAR DÉFAUT : sans `SEO_SONDES_ENABLED="true"` exact, la tâche saute AVANT tout appel
 * réseau et toute écriture. Aucune migration : le dernier relevé est écrit dans `ContentGenConfig`
 * (clé `seo_sondes_dernier`), un seul document, remplacé à chaque passage.
 *
 * Règles : une clé absente = « indisponible » (jamais un zéro) ; chaque requête est bornée par un
 * délai court ; une sonde qui lève ne tue pas les autres ; un 5xx sur une URL est signalé, pas fatal.
 * Les journaux (côté worker) ne portent que des NOMBRES.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";

import { relancerSiArret } from "../arret";
import { PAGES_STRATEGIQUES } from "../inspection/priorites";
import {
  declarationsDisparues,
  declarationsGalerie,
  declarationsLegacy,
  declarationsNext,
  declarationsRetraits,
  declarationsVisibilite,
  fusionner,
  sondeRedirectionsDeclarees,
  type Declarations,
} from "../redirections-declarees";
import { sondeCrux, sondeCruxHistorique } from "./crux";
import { sondeExploration, type DefautConfirme } from "./exploration";
import { HOTE_PAR_DEFAUT, requeteBornee, surNotreHote, texteBorne, type Fetcher } from "./http";
import { sondeHttps, type LireCertificat } from "./https";
import { gabaritsDeLaSemaine, sondeRendu, type ReleveGabarit } from "./rendu";
import { sondePrives } from "./prives";
import { sondeSentinelle } from "./sentinelle";
import { sondeSafeBrowsing } from "./safe-browsing";
import { sondeVideo } from "./video";

export const CLE_CONFIG_SONDES = "seo_sondes_dernier";
/** Historique CrUX hebdomadaire (p75 par semaine, 25 points au plus), un seul document. */
export const CLE_CONFIG_CRUX_HISTORIQUE = "seo_crux_historique";
const SEPT_JOURS_MS = 7 * 86_400_000;
/** Plafond de chemins explorés PAR SEMAINE (le passage quotidien n'en fait qu'un septième). */
export const EXPLORATION_MAX = 100;
/** Jour (UTC) du passage complet : le mardi. Les autres jours, les sondes lentes gardent leur relevé. */
const JOUR_COMPLET = 2;
/** L'accueil est sondé chaque jour : six passages de plus par semaine, retirés du tirage hebdomadaire. */
const RESERVE_ACCUEIL = 6;
/** Plans (sitemaps enfants) lus : tous ceux de l'index, avec un plafond de sûreté. */
const SITEMAPS_ENFANTS_MAX = 200;
const URLS_SITEMAP_MAX = 50_000;
/** « Dernière page + 1 » : plafond de chemins sondés par passage. */
const PAGINATION_PLUS_UN_MAX = 20;

export function sondesActives(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["SEO_SONDES_ENABLED"] === "true";
}

export type IssueSondes =
  | { readonly issue: "saute"; readonly motif: string }
  | {
      readonly issue: "fait";
      /** Statut par sonde : « ok », « signale », « indisponible » ou « erreur ». */
      readonly statuts: Readonly<Record<string, string>>;
    };

export interface DepsSondes {
  readonly prisma: Pick<PrismaClient, "contentGenConfig">;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly fetcher?: Fetcher;
  readonly pause?: () => Promise<void>;
  readonly lireCertificat?: LireCertificat;
  /** Redirections déclarées à contrôler (R8) ; défaut : cartes du proxy, pages retirées, règles de next.config. */
  readonly declarations?: Declarations;
  readonly maintenant?: () => Date;
  /** Attente avant le recontrôle d'une URL du plan en défaut (120 s par défaut). */
  readonly attendre?: (ms: number) => Promise<void>;
  /**
   * Alerte d'un défaut confirmé (chemin et cf-cache-status seulement). Par défaut : Telegram « Technique »
   * via `notify` (`alerteParDefaut`) ; le défaut est aussi écrit dans le relevé (`defautsConfirmes`).
   * Le second argument est le nombre de candidats non recontrôlés (au-delà de RECONTROLE_MAX).
   */
  readonly alerter?: (defauts: ReadonlyArray<DefautConfirme>, abandonnes?: number) => Promise<void>;
}

function locs(xml: string): string[] {
  return [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => m[1] ?? "").filter(Boolean);
}

export interface PlanSitemap {
  /** Chemin du sitemap enfant (ou « /sitemap.xml » s'il n'y a pas d'index). */
  readonly plan: string;
  readonly urls: string[];
}

/** Tous les plans du site (index → tous les enfants). Vide si illisible : les sondes le disent. */
export async function plansDuSitemap(fetcher: Fetcher, hote: string): Promise<PlanSitemap[]> {
  const r = await requeteBornee(fetcher, `https://${hote}/sitemap.xml`);
  if (!r.ok || !r.res.ok) return [];
  const xml = await texteBorne(r.res);
  if (!/<sitemapindex/i.test(xml))
    return [{ plan: "/sitemap.xml", urls: locs(xml).slice(0, URLS_SITEMAP_MAX) }];
  const plans: PlanSitemap[] = [];
  let total = 0;
  for (const enfant of locs(xml).slice(0, SITEMAPS_ENFANTS_MAX)) {
    if (!surNotreHote(enfant, hote)) continue;
    const e = await requeteBornee(fetcher, enfant);
    if (!e.ok || !e.res.ok) continue;
    const urls = locs(await texteBorne(e.res)).slice(0, URLS_SITEMAP_MAX - total);
    let chemin = enfant;
    try {
      chemin = new URL(enfant).pathname;
    } catch {
      /* on garde la valeur brute */
    }
    plans.push({ plan: chemin, urls });
    total += urls.length;
    if (total >= URLS_SITEMAP_MAX) break;
  }
  return plans;
}

/** URL du sitemap (index → tous les enfants). Vide si illisible. */
export async function urlsDuSitemap(fetcher: Fetcher, hote: string): Promise<string[]> {
  return (await plansDuSitemap(fetcher, hote)).flatMap((p) => p.urls);
}

function cheminDe(u: string, hote: string): string[] {
  try {
    const x = new URL(u);
    return x.hostname === hote ? [x.pathname] : [];
  } catch {
    return [];
  }
}

/**
 * « Dernière page de pagination + 1 » : pour chaque famille de sitemaps paginés
 * (`<base>-<n>.xml`), le chemin `<base>-<max+1>.xml`, qui doit répondre 404.
 */
export function paginationPlusUn(plans: ReadonlyArray<PlanSitemap>): string[] {
  const max = new Map<string, number>();
  for (const { plan } of plans) {
    const m = /^(.*)-(\d+)\.xml$/.exec(plan);
    if (!m) continue;
    const n = Number(m[2]);
    if (n > (max.get(m[1] ?? "") ?? 0)) max.set(m[1] ?? "", n);
  }
  return [...max].map(([base, n]) => `${base}-${n + 1}.xml`).slice(0, PAGINATION_PLUS_UN_MAX);
}

/**
 * Tirage de la SEMAINE : les pages stratégiques, puis une tranche par plan (la tranche avance d'un quota
 * par semaine) : TOUS les plans du site sont couverts chaque semaine, au moins une URL chacun.
 */
export function cheminsExplores(
  plans: ReadonlyArray<PlanSitemap>,
  jour: Date,
  hote: string,
  max: number = EXPLORATION_MAX,
): string[] {
  const fixes = [...PAGES_STRATEGIQUES];
  const parPlan = plans
    .map((p) =>
      [...new Set(p.urls.flatMap((u) => cheminDe(u, hote)))].filter((c) => !fixes.includes(c)),
    )
    .filter((l) => l.length > 0);
  const place = Math.max(0, max - fixes.length);
  const quota = Math.max(1, Math.floor(place / Math.max(1, parPlan.length)));
  const jourN = Math.floor(jour.getTime() / 86_400_000);
  const tirage: string[] = [];
  for (const liste of parPlan) {
    const debut = (Math.floor(jourN / 7) * quota) % liste.length;
    for (let i = 0; i < Math.min(quota, liste.length); i += 1) {
      tirage.push(liste[(debut + i) % liste.length] ?? "");
    }
  }
  return [...new Set([...fixes, ...tirage])].filter(Boolean);
}

/**
 * Part du jour : le septième du tirage de la semaine, plus l'accueil chaque jour. Sur la semaine, le site
 * ne reçoit pas plus de pages qu'avec l'ancien passage unique. Un tirage très court passe entier.
 */
export function trancheDuJour(semaine: ReadonlyArray<string>, jour: Date): string[] {
  if (semaine.length * 7 <= EXPLORATION_MAX) return [...semaine];
  const accueil = semaine.filter((c) => c === "/fr");
  const reste = semaine.filter((c) => c !== "/fr");
  const pas = Math.ceil(reste.length / 7);
  const n = Math.floor(jour.getTime() / 86_400_000) % 7;
  return [...accueil, ...reste.slice(n * pas, (n + 1) * pas)];
}

/**
 * Relevé précédent ; absent : `null` (le passage est alors complet). Base muette deux fois :
 * « illisible », à ne pas confondre avec « jamais relevé » (tout écart y passerait pour nouveau).
 */
async function releve(
  prisma: DepsSondes["prisma"],
): Promise<Record<string, unknown> | null | "illisible"> {
  for (let essai = 0; essai < 2; essai += 1) {
    try {
      const ligne = await prisma.contentGenConfig.findUnique({
        where: { key: CLE_CONFIG_SONDES },
        select: { value: true },
      });
      const v = ligne?.value;
      return typeof v === "object" && v !== null && !Array.isArray(v) ? v : null;
    } catch {
      /* second essai, puis « illisible » */
    }
  }
  return "illisible";
}

/** Refait la sonde au passage complet ; sinon garde son dernier relevé. */
async function hebdo<T extends { statut: string }>(
  complet: boolean | "illisible",
  precedent: unknown,
  sonder: () => Promise<T>,
): Promise<T | { statut: string }> {
  // Relevé précédent illisible : rien ne sera écrit, la sonde lente n'est pas refaite pour rien.
  if (complet === "illisible") return { statut: "indisponible" };
  const garde = precedent as { statut?: unknown } | undefined;
  if (!complet && typeof garde?.statut === "string") return garde as { statut: string };
  return sans(sonder);
}

function revaliderVia(
  fetcher: Fetcher,
  hote: string,
  secret: string | undefined,
): ((chemin: string) => Promise<boolean>) | undefined {
  if (!secret) return undefined;
  return async (chemin) => {
    const r = await requeteBornee(fetcher, `https://${hote}/api/internal/revalidate`, {
      method: "POST",
      headers: { "content-type": "application/json", "X-Revalidate-Secret": secret },
      // La route purge elle-même l'origine puis l'edge (purgeEdge par défaut).
      body: JSON.stringify({ paths: [chemin] }),
    });
    return r.ok && r.res.ok;
  };
}

async function sans<T>(f: () => Promise<T>): Promise<T | { statut: "erreur" }> {
  try {
    return await f();
  } catch (e) {
    relancerSiArret(e);
    return { statut: "erreur" };
  }
}

/**
 * Alerte par défaut : le canal Telegram « Technique » existant (`notify`, catégorie MONITORING_ALERT,
 * comme le battement). Chemins, motif et cf-cache-status seulement ; dédoublonnée par jour.
 */
/** Le formateur Telegram coupe « Détails » à 800 caractères : on garde la liste dessous, et on dit le reste. */
const DETAILS_MAX_CARACTERES = 800;

function detailsBornes(defauts: ReadonlyArray<DefautConfirme>, abandonnes: number) {
  const lignes = defauts.map((d) => `${d.chemin} (${d.motif}, cf-cache-status ${d.cfCacheStatus})`);
  for (let n = Math.min(lignes.length, 20); n >= 0; n -= 1) {
    const d = {
      urls: lignes.slice(0, n),
      nonListees: lignes.length - n,
      recontroleAbandonnes: abandonnes,
    };
    if (n === 0 || JSON.stringify(d).length <= DETAILS_MAX_CARACTERES - 120) return d;
  }
  return { urls: [], nonListees: lignes.length, recontroleAbandonnes: abandonnes };
}

export async function alerteParDefaut(
  defauts: ReadonlyArray<DefautConfirme>,
  abandonnes = 0,
): Promise<void> {
  const { notify } = await import("../adaptateur/axion-server-notifications");
  const jour = new Date().toISOString().slice(0, 10);
  await notify({
    category: "MONITORING_ALERT",
    payload: {
      kind: "seo_sondes_defaut_persistant",
      details: {
        titre: `${defauts.length} URL du plan en défaut persistant`,
        ...detailsBornes(defauts, abandonnes),
      },
    },
    dedupKey: `seo_sondes_defaut:${jour}`,
    // Un seul message par jour : la clé change chaque jour, le TTL couvre le jour entier.
    dedupTtlSec: 86_400,
  });
}

export async function tacheSondes(deps: DepsSondes): Promise<IssueSondes> {
  const env = deps.env ?? process.env;
  if (!sondesActives(env)) return { issue: "saute", motif: "sondes_eteintes" };
  const fetcher = deps.fetcher ?? fetch;
  const hote = HOTE_PAR_DEFAUT;
  const maintenant = (deps.maintenant ?? (() => new Date()))();
  const plans = await plansDuSitemap(fetcher, hote).catch(() => [] as PlanSitemap[]);
  const urls = plans.flatMap((p) => p.urls);
  const plan = new Set(urls.flatMap((u) => cheminDe(u, hote)));
  const lu = await releve(deps.prisma);
  const precedent = lu === "illisible" ? null : lu;
  const complet =
    lu === "illisible" ? lu : !precedent?.["crux"] || maintenant.getUTCDay() === JOUR_COMPLET;
  const chemins = trancheDuJour(
    cheminsExplores(plans, maintenant, hote, EXPLORATION_MAX - RESERVE_ACCUEIL),
    maintenant,
  );
  const strategiques = PAGES_STRATEGIQUES.filter((c) => chemins.includes(c));

  const crux = await hebdo(complet, precedent?.["crux"], () =>
    sondeCrux({ cle: env["CRUX_API_KEY"], fetcher, pages: PAGES_STRATEGIQUES, hote }),
  );
  // Historique : au plus une fois par semaine ; dépassement = alerte seulement.
  let cruxHistorique:
    Awaited<ReturnType<typeof sondeCruxHistorique>> | { statut: "erreur" } | null = null;
  const precedentCrux = await Promise.resolve()
    .then(() =>
      deps.prisma.contentGenConfig.findUnique({ where: { key: CLE_CONFIG_CRUX_HISTORIQUE } }),
    )
    .catch(() => null);
  const prec = precedentCrux?.value as { releveLe?: unknown } | null | undefined;
  const dernier = typeof prec?.releveLe === "string" ? Date.parse(prec.releveLe) : NaN;
  if (!Number.isFinite(dernier) || maintenant.getTime() - dernier >= SEPT_JOURS_MS) {
    cruxHistorique = await sans(() =>
      sondeCruxHistorique({ cle: env["CRUX_API_KEY"], fetcher, pages: PAGES_STRATEGIQUES, hote }),
    );
    // Une panne ne doit pas écraser le dernier bon relevé : pas d'écriture si aucune série n'est
    // à l'état « donnees » et qu'au moins une est en « erreur ».
    const series =
      cruxHistorique.statut === "ok" || cruxHistorique.statut === "signale"
        ? cruxHistorique.series
        : [];
    const aDesDonnees = series.some((s) => s.etat === "donnees");
    const enErreur = series.some((s) => s.etat === "erreur");
    if (
      (cruxHistorique.statut === "ok" || cruxHistorique.statut === "signale") &&
      (aDesDonnees || !enErreur)
    ) {
      // Panne partielle : une série en erreur reprend celle du dernier bon relevé (si elle y figure),
      // au lieu de l'effacer.
      const anciennes = (precedentCrux?.value as { series?: unknown } | null | undefined)?.series;
      const seriesFinales = cruxHistorique.series.map((s) => {
        if (s.etat !== "erreur" || !Array.isArray(anciennes)) return s;
        const avant = (anciennes as Array<Partial<typeof s>>).find(
          (a) => a.cible === s.cible && a.formFactor === s.formFactor && a.etat === "donnees",
        );
        return avant ? (avant as typeof s) : s;
      });
      const jsonH = JSON.parse(
        JSON.stringify({
          releveLe: maintenant.toISOString(),
          ...cruxHistorique,
          series: seriesFinales,
        }),
      ) as object;
      // Écriture annexe : une panne ici ne doit pas faire perdre le relevé quotidien des sondes
      // (écrit plus bas). Statut « erreur » ; le prochain passage retente (releveLe inchangé).
      try {
        await deps.prisma.contentGenConfig.upsert({
          where: { key: CLE_CONFIG_CRUX_HISTORIQUE },
          create: {
            key: CLE_CONFIG_CRUX_HISTORIQUE,
            value: jsonH,
            description: "Historique CrUX hebdomadaire (p75), remplacé chaque semaine.",
          },
          update: { value: jsonH },
        });
      } catch {
        cruxHistorique = { statut: "erreur" };
      }
    }
  }
  const safeBrowsing = await hebdo(complet, precedent?.["safeBrowsing"], () =>
    sondeSafeBrowsing({ cle: env["SAFE_BROWSING_API_KEY"], fetcher, urls }),
  );
  const https = await hebdo(complet, precedent?.["https"], () =>
    sondeHttps({
      fetcher,
      hote,
      pages: PAGES_STRATEGIQUES,
      maintenant: () => maintenant,
      ...(deps.lireCertificat ? { lireCertificat: deps.lireCertificat } : {}),
    }),
  );
  const video = await hebdo(complet, precedent?.["video"], () => sondeVideo({ fetcher, hote }));
  const revalider = revaliderVia(fetcher, hote, env["REVALIDATE_SECRET"]);
  const corps = new Map<string, string>();
  const explore = await sans(() =>
    sondeExploration({
      fetcher,
      hote,
      chemins,
      plan,
      attendus404: complet ? paginationPlusUn(plans) : [],
      surCorps: (c, h) => corps.set(c, h),
      ...(deps.attendre ? { attendre: deps.attendre } : {}),
      ...(revalider ? { revalider } : {}),
      ...(deps.pause ? { pause: deps.pause } : {}),
    }),
  );

  if ("defautsConfirmes" in explore && explore.defautsConfirmes.length > 0) {
    const alerter = deps.alerter ?? alerteParDefaut;
    await alerter(explore.defautsConfirmes, explore.recontroleAbandonnes).catch(() => undefined);
  }
  // La pagination « dernière page + 1 » n'est sondée que le mardi : son défaut reste au relevé.
  const gardes = (precedent?.["exploration"] as { paginationSans404?: unknown } | undefined)
    ?.paginationSans404;
  const exploration =
    !complet && "paginationSans404" in explore && Array.isArray(gardes) && gardes.length > 0
      ? { ...explore, statut: "signale" as const, paginationSans404: gardes as string[] }
      : explore;

  const prives = await sans(() =>
    sondePrives({ fetcher, hote, env, maintenant: () => maintenant }),
  );

  // R11 : mêmes chemins que l'exploration, aucune URL de plus. Lecture seule, jamais de correction.
  const sentinelle = await sans(() =>
    sondeSentinelle({
      fetcher,
      hote,
      chemins,
      corps,
      strategiques,
      ...(deps.pause ? { pause: deps.pause } : {}),
    }),
  );

  const avantRedirections = precedent?.["redirectionsDeclarees"] as
    { connus?: unknown } | undefined;
  const connus = Array.isArray(avantRedirections?.connus)
    ? (avantRedirections.connus as string[])
    : [];
  const releveRedirections = await hebdo(complet, avantRedirections, async () => ({
    // Date du contrôle : le relevé, lui, est réécrit chaque jour.
    controleLe: maintenant.toISOString(),
    ...(await sondeRedirectionsDeclarees({
      fetcher,
      hote,
      declarations:
        deps.declarations ??
        fusionner(
          declarationsLegacy(),
          declarationsRetraits(),
          declarationsNext(),
          declarationsGalerie(),
          declarationsVisibilite(env["ADMIN_URL_PREFIX"]),
          declarationsDisparues(),
        ),
      dejaConnus: connus,
      ...(deps.pause ? { pause: deps.pause } : {}),
    })),
  }));
  // Passage en panne : les écarts déjà connus sont gardés, sinon ils réalerteraient la semaine d'après.
  const redirectionsDeclarees =
    "connus" in releveRedirections || connus.length === 0
      ? releveRedirections
      : { ...releveRedirections, connus };

  // R13 : ce que voient les robots, six gabarits par semaine ; le dernier relevé de chacun est gardé.
  const avantRendu = precedent?.["rendu"] as
    { parGabarit?: Record<string, ReleveGabarit> } | undefined;
  const rendu = await hebdo(complet, avantRendu, async () => {
    const pages = gabaritsDeLaSemaine(maintenant, plan);
    const r = await sondeRendu({ fetcher, hote, chemins: pages.map((p) => p.chemin) });
    const parGabarit: Record<string, ReleveGabarit> = { ...avantRendu?.parGabarit };
    if (r.statut !== "indisponible") {
      for (const p of pages) {
        parGabarit[p.gabarit] = {
          chemin: p.chemin,
          releveLe: maintenant.toISOString(),
          motifs: r.defauts.find((d) => d.chemin === p.chemin)?.motifs ?? [],
        };
      }
    }
    return { ...r, parGabarit };
  });

  const valeur = {
    releveLe: maintenant.toISOString(),
    crux,
    safeBrowsing,
    https,
    video,
    exploration,
    rendu,
    prives,
    sentinelle,
    redirectionsDeclarees,
  };
  const json = JSON.parse(JSON.stringify(valeur)) as object;
  // Relevé précédent illisible : ne pas l'écraser (écarts connus et gabarits y seraient perdus).
  if (lu !== "illisible") {
    await deps.prisma.contentGenConfig.upsert({
      where: { key: CLE_CONFIG_SONDES },
      create: {
        key: CLE_CONFIG_SONDES,
        value: json,
        description: "Dernier relevé des sondes hors API (lot 15), remplacé à chaque passage.",
      },
      update: { value: json },
    });
  }
  return {
    issue: "fait",
    statuts: {
      crux: crux.statut,
      safeBrowsing: safeBrowsing.statut,
      https: https.statut,
      video: video.statut,
      exploration: exploration.statut,
      rendu: rendu.statut,
      prives: prives.statut,
      sentinelle: sentinelle.statut,
      redirectionsDeclarees: redirectionsDeclarees.statut,
      ...(cruxHistorique ? { cruxHistorique: cruxHistorique.statut } : {}),
    },
  };
}

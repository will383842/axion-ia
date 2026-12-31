/**
 * Tâche « alertes » du pilotage SEO : e-mail IMMÉDIAT, pour les seuls problèmes sérieux.
 *
 * ÉTEINTE PAR DÉFAUT : sans `CONTENT_PILOTAGE_ALERTES="true"` EXACT, la tâche saute avant toute
 * lecture de base, tout appel réseau et tout envoi. Lue à l'exécution, jamais figée au build.
 * Aucune migration : l'anti-répétition vit dans Redis (clé par alerte, 24 h par défaut ; 7 ou 14 jours pour les seules alertes des plans du site).
 * Le niveau « information » n'envoie JAMAIS de courriel : il reste lisible dans la console.
 *
 * Un seul e-mail groupé par passage (toutes les 6 h), au destinataire du rapport hebdomadaire
 * (`WEEKLY_REPORT_EMAIL`, même défaut), journalisé comme lui. Une source illisible ne produit
 * aucune alerte. Aucune requête de recherche ni donnée personnelle dans le courriel.
 */
import { Prisma, EmailLogStatus, type PrismaClient } from "../../../../prisma/generated/client";
import { adminPath } from "../adaptateur/axion-lib-admin-path";
import { destinataireRapportHebdo } from "../adaptateur/axion-lib-destinataires-internes";
import { PAGES_STRATEGIQUES } from "../inspection/priorites";
import { enDate, enJour } from "../ingestion/dates";
import { buildStub, pilotageSeoActif } from "../interrupteur";
import { CLE_CONFIG_HOTE, hoteActif, type InstantaneHote } from "../hote/tache";
import { collecterSectionPilotage } from "../rapport-donnees";
import { HOTE_PAR_DEFAUT, requeteBornee, type Fetcher } from "../sondes/http";
import { etapeRobotsDiff } from "../sondes/robots-diff";
import { CLE_CONFIG_SONDES, sondesActives, urlsDuSitemap } from "../sondes/tache";
import type { RenduResultat } from "../sondes/rendu";
import { CLE_REGISTRE_DISPARUES, lireRegistre } from "../inventaire/registre-disparues";
import { CLE_REFUS_ROBOTS_IA } from "../geo/robots-cloudflare";
import { CLE_CONFIG_DERIVE } from "../cloudflare-derive/tache";
import { alertesHoraire, CLE_HORAIRE, lireDocHoraire } from "../cloudflare/horaire";
import { CLE_CONFIG_ENTITE, ecartsDepuisReleve, sondeEntiteActive } from "../entite/sonde";
import { construireCourrielAlertes } from "./courriel";
import { lireAlertesBing } from "../bing/alertes";
import { lireAlertesClarity } from "../clarity/tache";
import { lireAlertesSourcesTrafic } from "../sources-trafic/tache";
import { lireClicsGoogleParTypePageEtJour } from "../lecture-unique/clics-google";
import { lireMotifsParJour } from "../lecture-unique/etalonnage-indexation";
import { lireDeploiementsEntre } from "../adaptateur/axion-server-deploiement-journal";
import {
  alertes404Hausse,
  alertesBaisseGabarit,
  alertesMotifExclusion,
  intervalleSha,
  MOTIF_404,
  type ClicsGabaritJour,
  type Entree404,
  type MotifJourLu,
} from "./valeurs";
import {
  CLE_ETATS_ALERTES,
  appliquerEtats,
  fusionnerEtats,
  lireEtatsSur,
  telegramGravesActif,
  type EtatsAlertes,
} from "./etat";
import { alertesRevues } from "./couverture";
import {
  alertesChute,
  alertesCollecte,
  alertesDepense,
  alertesDesindexation,
  alertesExploration,
  alertesSondeurRobots,
  alertesRobotsIaRefuses,
  alertesCloudflareDerive,
  type DeriveCloudflareLue,
  type RefusRobotsIaLu,
  alertesPrives,
  alertesSentinelle,
  constatsPrivesFrais,
  constatsSentinelleFrais,
  alertesSitemaps,
  type SitemapLu,
  type SondeurRobotsLu,
  alertesPagesEnPanne,
  alertesSortiesPlan,
  type SortiesPlanLues,
  alertesMotifsJour,
  type JournalMotifsLu,
  alertesTitresDescriptions,
  type TitresDescriptionsLus,
  type StatsExplorationLues,
  type Alerte,
  type Depense,
  type LigneInspection,
  type PageEnPanne,
  type RunCollecte,
  alertesHote,
  alertesDomaine,
  alertesRedirections,
  alertesRendu,
} from "./detecteurs";
import { alerteApparencesActive, alerteFraicheActive, alertesApparences } from "./apparences";
import { lireApparencesBrutes, lireCompletJusquau } from "../lecture-unique/apparences";
import { motifsJourActif } from "../motifs/compte-jour";
import { lireJournalMotifs } from "../lecture-unique/motifs";
import {
  CLE_TITRES_DESCRIPTIONS,
  lireEtatTitres,
} from "../adaptateur/axion-server-site-explorer-titres-descriptions";
import {
  alertesChuteTypes,
  imagesVideosActif,
  JOURS_LUS_ALERTE,
  lireEntreeTypes,
} from "../images-videos/lecture";
import { alertesApercus } from "../apercus/alertes";
import { CLE_CONFIG_APERCUS } from "../apercus/tache";
import { controleImagesActif } from "../images/tache";

/** P-mesure-4 : interrupteur des alertes de valeur (éteint par défaut, comparaison exacte). */
export function alertesValeurActives(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["SEO_ALERTES_VALEUR_ENABLED"] === "true";
}
/** Dernier relevé des alertes de valeur, lu par la vue « Aujourd'hui » et le feu « Valeurs ». */
export const CLE_ALERTES_VALEUR = "seo:alertes-valeur";

/** Par défaut, un même problème (même clé) n'est signalé qu'une fois par 24 h. Les alertes des plans du site portent leur durée (`repetitionS`). */
export const TTL_ANTI_REPETITION_S = 24 * 3600;
/** Mémoire de la première fois où un plan du site a été vu « en attente » (la soumission). */
export const PREFIXE_CLE_ATTENTE_SITEMAP = "seo-pilotage:sitemap-attente:";
const TTL_ATTENTE_SITEMAP_S = 30 * 24 * 3600;
export const PREFIXE_CLE_REDIS = "seo-pilotage:alerte:";
/** Clé Redis propre à Telegram : jamais partagée avec le courriel (libérer l'une ne doit pas relancer l'autre). */
export const PREFIXE_CLE_REDIS_TELEGRAM = "seo-pilotage:alerte-tg:";
const PAUSE_ENTRE_ESSAIS_MS = 5_000;
const JOURNAL_GABARIT = "seo-pilotage-alertes";

export function alertesActives(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["CONTENT_PILOTAGE_ALERTES"] === "true";
}

export type IssueAlertes =
  | { readonly issue: "saute"; readonly motif: string }
  | { readonly issue: "fait"; readonly detectees: number; readonly envoyees: number };

type RedisMinimal = {
  set: (...args: unknown[]) => Promise<unknown>;
  del: (...keys: string[]) => Promise<unknown>;
  /** Facultatif : sans lecture, la durée d'attente d'un plan du site reste inconnue (silence). */
  get?: (key: string) => Promise<string | null>;
  /** Facultatif : prolonge la durée de vie d'une clé (la première vue « en attente »). */
  expire?: (key: string, secondes: number) => Promise<unknown>;
};

export interface DepsAlertes {
  readonly prisma: Pick<
    PrismaClient,
    | "gscImportRun"
    | "gscPageJour"
    | "seoOpportunite"
    | "gscRequete"
    | "gscPageRequeteJour"
    | "gscInspection"
    | "contentGenConfig"
    | "seoUrlConnue"
    | "siteRoute"
    | "$queryRaw"
  > &
    /** P-mesure-4 : tables lues seulement si l'interrupteur de valeur est allumé ; absentes = lecture vide. */
    Partial<Pick<PrismaClient, "seoMotifJour" | "seoDeploiement" | "siteSetting">> &
    /** P-mesure-2 : lue seulement si l'alerte des apparences est allumée ; absente = silence. */
    Partial<Pick<PrismaClient, "gscApparenceJour">>;
  readonly redis: RedisMinimal;
  readonly envoyer: (m: {
    to: string;
    subject: string;
    html: string;
    text: string;
  }) => Promise<{ messageId: string }>;
  readonly journaliser?: (e: {
    destinataire: string;
    statut: "sent" | "failed";
    messageId?: string;
    erreur?: string;
    jobId: string;
  }) => Promise<void>;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly fetcher?: Fetcher;
  readonly pause?: () => Promise<void>;
  readonly maintenant?: () => Date;
  /** Injectable (tests) : par défaut, `sitemaps.list` de Google (si GSC_SITEMAPS_LECTURE_ENABLED). */
  readonly listerSitemaps?: () => Promise<{ etat: string; sitemaps?: ReadonlyArray<SitemapLu> }>;
  /** Injectable (tests) : par défaut, lecture du registre des coûts. `null` = illisible. */
  readonly lireDepense?: () => Promise<Depense | null>;
  /** Injectable (tests) : par défaut, `notify()` (catégorie `SEO_ALERTE_GRAVE`, groupe Telegram « système »). */
  readonly notifierGrave?: (a: {
    cle: string;
    titre: string;
    quoi: string;
    action: string;
    lien: string;
  }) => Promise<void>;
}

/** Page en panne : erreur serveur, page introuvable, ou aucune réponse. */
function enPanne(statut: number): boolean {
  return statut >= 500 || statut === 404 || statut === 410;
}

/**
 * Deux essais par page (pause entre les deux) : une panne d'une seconde ne réveille personne.
 * `null` si TOUTES les pages sont muettes (réseau du worker, pas le site) : on ne sait pas.
 */
export async function sonderPages(
  fetcher: Fetcher,
  pause: () => Promise<void>,
): Promise<PageEnPanne[] | null> {
  const essai = async (chemin: string): Promise<string | null> => {
    const r = await requeteBornee(fetcher, `https://${HOTE_PAR_DEFAUT}${chemin}`);
    if (!r.ok) return r.motif;
    return enPanne(r.res.status) ? `HTTP ${r.res.status}` : null;
  };
  const defauts: PageEnPanne[] = [];
  let muettes = 0;
  for (const chemin of PAGES_STRATEGIQUES) {
    let code = await essai(chemin);
    if (code !== null) {
      await pause();
      code = await essai(chemin);
    }
    if (code === null) continue;
    defauts.push({ chemin, code });
    if (code === "delai" || code === "reseau") muettes += 1;
  }
  if (muettes === PAGES_STRATEGIQUES.length) return null;
  return defauts;
}

async function lireDepenseReelle(
  prisma: DepsAlertes["prisma"],
  maintenant: Date,
): Promise<Depense | null> {
  const [{ CLES_PILOTAGE, lireSousPlafondsPilotage }, ledger] = await Promise.all([
    import("../adaptateur/axion-server-content-gen-providers-blog-claude-plafonds"),
    import("../adaptateur/axion-server-content-gen-providers-blog-claude-ledger"),
  ]);
  const lignes = await prisma.contentGenConfig.findMany({
    where: { key: { in: [CLES_PILOTAGE.jour, CLES_PILOTAGE.mois] } },
    select: { key: true, value: true },
  });
  const valeur = (cle: string): unknown => lignes.find((l) => l.key === cle)?.value;
  const sous = lireSousPlafondsPilotage(valeur(CLES_PILOTAGE.jour), valeur(CLES_PILOTAGE.mois));
  const cumul = async (depuis: Date): Promise<number> => {
    const rows = await prisma.$queryRaw<Array<{ total: number | string | null }>>(
      Prisma.sql`SELECT COALESCE(SUM("costUsd"), 0)::float8 AS total
        FROM cost_ledger
        WHERE provider::text = 'anthropic' AND "timestamp" >= ${depuis}
          AND "jobId" IN (SELECT id FROM content_gen_jobs WHERE "inputPayload"->>'origine' = ${ledger.ORIGINE_PILOTAGE})`,
    );
    return Number(rows[0]?.total ?? 0);
  };
  const [jourUsd, moisUsd] = await Promise.all([
    cumul(ledger.minuitParis(maintenant)),
    cumul(ledger.debutMoisParis(maintenant)),
  ]);
  if (!Number.isFinite(jourUsd) || !Number.isFinite(moisUsd)) return null;
  return { jourUsd, moisUsd, plafondJourUsd: sous.jour, plafondMoisUsd: sous.mois };
}

/**
 * Première fois où chaque plan « en attente » a été vu en attente (la soumission). Un plan qui n'est
 * plus en attente oublie sa date. Redis illisible, ou sans `get` : aucune date (le critère se tait).
 */
export async function dateursAttente(
  redis: RedisMinimal,
  sitemaps: ReadonlyArray<SitemapLu>,
  maintenant: Date,
): Promise<Record<string, string>> {
  const sortie: Record<string, string> = {};
  if (!redis.get) return sortie;
  for (const s of sitemaps) {
    const cle = `${PREFIXE_CLE_ATTENTE_SITEMAP}${s.chemin.slice(0, 300)}`;
    try {
      if (!s.enAttente) {
        await redis.del(cle);
        continue;
      }
      await redis.set(cle, maintenant.toISOString(), "EX", TTL_ATTENTE_SITEMAP_S, "NX");
      const v = await redis.get(cle);
      if (typeof v === "string") sortie[s.chemin] = v;
      // Tant que le plan reste en attente, la première vue ne doit pas expirer.
      if (redis.expire) await redis.expire(cle, TTL_ATTENTE_SITEMAP_S);
    } catch {
      /* illisible : pas de date, pas d'alerte de durée */
    }
  }
  return sortie;
}

/** Une lecture qui échoue rend `null` (« je ne sais pas »), jamais une alerte. */
async function sans<T>(lire: () => Promise<T>): Promise<T | null> {
  try {
    return await lire();
  } catch {
    return null;
  }
}

/**
 * Interrupteur des avis (`SiteSetting` « avis.affichage », même règle que `reviews/interrupteur.ts`) :
 * clé absente = avis masqués ; illisible = `undefined` (le registre ne devine pas : la 404 alerte).
 */
async function lireAvisAffiches(d: DepsAlertes): Promise<boolean | undefined> {
  if (!d.prisma.siteSetting) return undefined;
  try {
    const ligne = await d.prisma.siteSetting.findUnique({ where: { key: "avis.affichage" } });
    return (ligne?.value as { actif?: unknown } | null | undefined)?.actif === true;
  } catch {
    return undefined;
  }
}

/**
 * Alertes de valeur ; chaque lecture isolée : illisible ou table absente = aucune alerte de ce détecteur.
 * `null` = au moins une lecture illisible ET aucune alerte : « je ne sais pas », jamais un relevé vide
 * (qui passerait le feu « Valeurs » au vert faute de lecture).
 */
export async function collecterAlertesValeur(
  d: DepsAlertes,
  maintenant: Date,
): Promise<Alerte[] | null> {
  const jours = (n: number): Date => new Date(maintenant.getTime() - n * 86_400_000);
  const [deploiements, motifs, urls404, clics] = await Promise.all([
    lireDeploiementsEntre(d.prisma, jours(30), maintenant),
    sans<MotifJourLu[] | null>(async () =>
      d.prisma.seoMotifJour
        ? lireMotifsParJour({ seoMotifJour: d.prisma.seoMotifJour }, enDate(enJour(jours(10))))
        : null,
    ),
    sans<Omit<Entree404, "serie"> | null>(async () => {
      // Adresses du DERNIER export du motif 404 (import « Pages ») : seules celles-là sont classées.
      const l = await d.prisma.seoUrlConnue.findMany({
        where: { motifCsv: MOTIF_404, csvLe: { gte: enDate(enJour(jours(14))) } },
        select: { adresse: true, csvLe: true },
        take: 20000,
      });
      const dernierExport = l.reduce((m, x) => (x.csvLe && x.csvLe > m ? x.csvLe : m), new Date(0));
      const adresses = l.flatMap((x) =>
        x.csvLe && x.csvLe.getTime() === dernierExport.getTime() ? [x.adresse] : [],
      );
      const avisAffiches = await lireAvisAffiches(d);
      return { adresses, contexte: avisAffiches === undefined ? {} : { avisAffiches } };
    }),
    sans<ClicsGabaritJour[] | null>(() =>
      lireClicsGoogleParTypePageEtJour(d.prisma, {
        debut: enDate(enJour(jours(40))),
        typeRecherche: "web",
      }),
    ),
  ]);
  const intervalle = intervalleSha(
    deploiements.illisible ? null : deploiements.lignes.slice(-2).map((x) => x.sha),
  );
  const alertes = [
    ...alertesMotifExclusion(motifs, intervalle),
    ...alertes404Hausse(
      motifs && urls404 ? { ...urls404, serie: motifs.filter((m) => m.motif === MOTIF_404) } : null,
      intervalle,
    ),
    ...alertesBaisseGabarit(clics, maintenant, intervalle),
  ];
  const incomplete = motifs === null || urls404 === null || clics === null;
  return incomplete && alertes.length === 0 ? null : alertes;
}

async function enregistrerAlertesValeur(
  prisma: DepsAlertes["prisma"],
  alertes: ReadonlyArray<Alerte>,
  maintenant: Date,
): Promise<void> {
  const valeur = {
    mesureLe: maintenant.toISOString(),
    alertes: alertes.map((a) => ({ cle: a.cle, titre: a.titre, quoi: a.quoi })),
  };
  await prisma.contentGenConfig.upsert({
    where: { key: CLE_ALERTES_VALEUR },
    create: {
      key: CLE_ALERTES_VALEUR,
      value: valeur,
      description: "Alertes de valeur du pilotage SEO (P-mesure-4), dernier passage",
    },
    update: { value: valeur },
  });
}

async function collecterAlertes(
  d: DepsAlertes,
  maintenant: Date,
): Promise<{ toutes: Alerte[]; relue: (cle: string) => boolean }> {
  const env = d.env ?? process.env;
  const fetcher = d.fetcher ?? fetch;
  const pause = d.pause ?? (() => new Promise<void>((r) => setTimeout(r, PAUSE_ENTRE_ESSAIS_MS)));

  const section = await sans(() => collecterSectionPilotage(d.prisma, env, () => maintenant));
  const donnees = section && section.etat === "ok" ? section.donnees : null;

  const runs = await sans<RunCollecte[]>(async () => {
    const lignes = await d.prisma.gscImportRun.findMany({
      where: {
        typeRecherche: "web",
        jour: { gte: enDate(enJour(new Date(maintenant.getTime() - 30 * 86_400_000))) },
      },
      select: { jour: true, statut: true, debutLe: true },
      orderBy: { jour: "desc" },
      take: 60,
    });
    return lignes.map((l) => ({ jour: enJour(l.jour), statut: l.statut, debutLe: l.debutLe }));
  });

  const inspections = await sans<LigneInspection[]>(async () => {
    const lignes = await d.prisma.gscInspection.findMany({
      where: {
        chemin: { in: [...PAGES_STRATEGIQUES] },
        inspecteLe: { gte: new Date(maintenant.getTime() - 60 * 86_400_000) },
      },
      select: { chemin: true, inspecteLe: true, verdict: true, couverture: true },
      orderBy: { inspecteLe: "desc" },
    });
    return lignes;
  });

  const statsExploration = await sans<StatsExplorationLues | null>(async () => {
    const ligne = await d.prisma.contentGenConfig.findUnique({
      where: { key: "exploration_stats_gsc" },
    });
    const v = ligne?.value as {
      importeLe?: unknown;
      comparaison?: {
        baisse?: unknown;
        courante?: { demandes?: unknown };
        precedente?: { demandes?: unknown };
      } | null;
    } | null;
    const c = v?.comparaison;
    if (!v || !c || typeof v.importeLe !== "string") return null;
    if (typeof c.baisse !== "number") return null;
    return {
      importeLe: v.importeLe,
      baisse: c.baisse,
      courante: Number(c.courante?.demandes ?? 0),
      precedente: Number(c.precedente?.demandes ?? 0),
    };
  });

  const sortiesPlan = await sans<SortiesPlanLues | null>(async () => {
    const ligne = await d.prisma.contentGenConfig.findUnique({
      where: { key: CLE_REGISTRE_DISPARUES },
    });
    if (!ligne) return null;
    const r = lireRegistre(ligne.value);
    if (!r.dernierJour && !r.dernierPassage) return null;
    return {
      jour: r.dernierJour,
      sortiesDuJour:
        // L10 : un département sorti parce qu'il est vide l'est exprès, pas d'alerte.
        Object.values(r.disparues).filter(
          (e) => e.le === r.dernierJour && e.cause !== "departement_sans_contenu",
        ).length + (r.ignoreesDuJour ?? 0),
      passage: r.dernierPassage ?? null,
    };
  });

  const sondeurRobots = await sans<SondeurRobotsLu | null>(async () => {
    const ligne = await d.prisma.contentGenConfig.findUnique({
      where: { key: "exploration_sondeur_robots" },
    });
    const v = ligne?.value as {
      mesureLe?: unknown;
      verification?: {
        robots?: Array<Record<string, unknown>>;
        incomplets?: unknown;
      } | null;
      ttfb?: { p75Ms?: unknown } | null;
      robotsTxt?: { modifieLe?: unknown } | null;
    } | null;
    if (!v || typeof v.mesureLe !== "string") return null;
    const robots = v.verification?.robots ?? null;
    const g = robots?.find((r) => r["robot"] === "googlebot");
    const b = robots?.find((r) => r["robot"] === "bingbot");
    const type = (r: Record<string, unknown> | undefined, k: string): number =>
      Number((r?.["parType"] as Record<string, unknown> | undefined)?.[k] ?? 0);
    return {
      mesureLe: v.mesureLe,
      googlebot: g
        ? {
            total: Number(g["total"] ?? 0),
            page: type(g, "page"),
            refus: Number(g["refus"] ?? 0),
            erreurs5xx: Number(g["erreurs5xx"] ?? 0),
            partiel: Number(v.verification?.incomplets ?? 0) > 0,
          }
        : null,
      bingRefus: Number(b?.["refus"] ?? 0),
      bingErreurs5xx: Number(b?.["erreurs5xx"] ?? 0),
      ttfbP75Ms: typeof v.ttfb?.p75Ms === "number" ? v.ttfb.p75Ms : null,
      robotsTxtModifieLe: typeof v.robotsTxt?.modifieLe === "string" ? v.robotsTxt.modifieLe : null,
    };
  });

  const refusRobotsIa = await sans<RefusRobotsIaLu | null>(async () => {
    const ligne = await d.prisma.contentGenConfig.findUnique({
      where: { key: CLE_REFUS_ROBOTS_IA },
    });
    const v = ligne?.value as { mesureLe?: unknown; robots?: unknown } | null;
    if (!v || typeof v.mesureLe !== "string" || !Array.isArray(v.robots)) return null;
    return {
      mesureLe: v.mesureLe,
      robots: v.robots
        .filter((r): r is Record<string, unknown> => typeof r === "object" && r !== null)
        .map((r) => ({
          robot: String(r["robot"] ?? ""),
          requetes: Number(r["requetes"] ?? 0),
          refus: Number(r["refus"] ?? 0),
        }))
        .filter((r) => /^[a-z0-9-]+$/.test(r.robot)),
    };
  });

  // R14 : écarts déjà calculés par le relevé hebdomadaire (clé `seo:cloudflare-derive`).
  const deriveCloudflare = await sans<DeriveCloudflareLue | null>(async () => {
    const ligne = await d.prisma.contentGenConfig.findUnique({
      where: { key: CLE_CONFIG_DERIVE },
    });
    return (ligne?.value as DeriveCloudflareLue | null) ?? null;
  });
  // P-obs-6 : relevé horaire Cloudflare ; éteint avec `EXPLORATION_HORAIRE_ENABLED`, illisible = silence.
  const horaire =
    env["EXPLORATION_HORAIRE_ENABLED"] === "true"
      ? await sans(async () => {
          const ligne = await d.prisma.contentGenConfig.findUnique({ where: { key: CLE_HORAIRE } });
          return lireDocHoraire(ligne?.value ?? null);
        })
      : null;

  // K5 : le même journal que la console et l'alerte Telegram ; éteint avec `SEO_MOTIFS_JOUR_ENABLED`.
  const motifs = await sans<JournalMotifsLu | null>(async () => {
    if (!motifsJourActif(env)) return null;
    const j = await lireJournalMotifs(d.prisma);
    return j
      ? {
          jour: j.jour,
          etatInitial: j.etatInitial,
          nouveaux: j.nouveaux,
          entrees: j.entrees.nombre,
        }
      : null;
  });

  // R10 : instantané du worker d'anomalies (titres, descriptions, gabarits) ; illisible = silence.
  const titres = await sans<TitresDescriptionsLus | null>(async () => {
    const ligne = await d.prisma.contentGenConfig.findUnique({
      where: { key: CLE_TITRES_DESCRIPTIONS },
    });
    const e = lireEtatTitres(ligne?.value ?? null);
    if (!e) return null;
    return {
      calculeLe: e.calculeLe,
      familles: Object.entries(e.familles).map(([famille, f]) => ({
        famille,
        defauts: f.defauts,
      })),
      gabarits: e.gabarits,
    };
  });

  // R6 : l'instantané de l'hôte ; éteint avec `HOTE_ENABLED` (un instantané figé ne dit rien).
  const hote = await sans<InstantaneHote | null>(async () => {
    if (!hoteActif(env)) return null;
    const ligne = await d.prisma.contentGenConfig.findUnique({ where: { key: CLE_CONFIG_HOTE } });
    const v = ligne?.value as Partial<InstantaneHote> | null | undefined;
    return v?.leJour && v.robots && v.dns && v.connexion && v.redirections && v.propriete
      ? (v as InstantaneHote)
      : null;
  });

  // R13 : éteint avec `SEO_SONDES_ENABLED`.
  const rendu = await sans<{ releveLe: string; rendu: RenduResultat } | null>(async () => {
    if (!sondesActives(env)) return null;
    const ligne = await d.prisma.contentGenConfig.findUnique({ where: { key: CLE_CONFIG_SONDES } });
    const v = ligne?.value as { releveLe?: unknown; rendu?: Partial<RenduResultat> } | null;
    return typeof v?.releveLe === "string" && Array.isArray(v.rendu?.defauts)
      ? { releveLe: v.releveLe, rendu: v.rendu as RenduResultat }
      : null;
  });

  // R4 : aperçus de partage ; éteint avec `CONTROLE_IMAGES_ENABLED`.
  const apercus = controleImagesActif(env)
    ? await sans(async () => {
        const ligne = await d.prisma.contentGenConfig.findUnique({
          where: { key: CLE_CONFIG_APERCUS },
        });
        return ligne?.value ?? null;
      })
    : null;

  // P-ia-13 : écarts du dernier relevé de la sonde entité ; éteint avec `ENTITE_SONDE_ENABLED`, illisible = silence.
  const ecartsEntite = await sans<Alerte[]>(async () => {
    if (!sondeEntiteActive(env)) return [];
    const ligne = await d.prisma.contentGenConfig.findUnique({ where: { key: CLE_CONFIG_ENTITE } });
    return ecartsDepuisReleve(ligne?.value, maintenant);
  });

  const [pages, depense] = await Promise.all([
    sans(() => sonderPages(fetcher, pause)),
    sans(() => (d.lireDepense ?? (() => lireDepenseReelle(d.prisma, maintenant)))()),
  ]);

  // Éteint sans GSC_SITEMAPS_LECTURE_ENABLED : aucun appel à Google.
  let vuEnAttenteLe: Record<string, string> = {};
  const sitemaps =
    env["GSC_SITEMAPS_LECTURE_ENABLED"] === "true"
      ? await sans(async () => {
          const lister =
            d.listerSitemaps ??
            (async () =>
              (
                await import("../adaptateur/axion-server-content-gen-seo-gsc-client")
              ).gscListerSitemaps());
          const r = await lister();
          const liste = r.etat === "ok" && r.sitemaps ? [...r.sitemaps] : null;
          if (liste) vuEnAttenteLe = await dateursAttente(d.redis, liste, maintenant);
          return liste;
        })
      : null;

  // O1-r : éteint sans SEO_ROBOTS_DIFF_ENABLED (aucun appel réseau, aucune écriture).
  const robotsDiff = await etapeRobotsDiff({
    prisma: d.prisma,
    fetcher,
    env,
    maintenant,
    urlsPlan: () => urlsDuSitemap(fetcher, HOTE_PAR_DEFAUT),
  });
  const valeursLues = alertesValeurActives(env)
    ? await sans(() => collecterAlertesValeur(d, maintenant))
    : null;
  const valeurs = valeursLues ?? [];
  if (valeursLues !== null) {
    // Relevé lu par « Aujourd'hui » et le feu « Valeurs » : écrasé à chaque passage, jamais bloquant.
    // Collecte en échec : rien n'est écrit, le relevé vieillit et le feu passe « indisponible »
    // (jamais un vert faute de lecture).
    await sans(() => enregistrerAlertesValeur(d.prisma, valeursLues, maintenant));
  }

  // P-images-1 : images, vidéos, Discover, Lens. Éteint sans SEO_IMAGES_VIDEOS_ENABLED (aucune lecture).
  const types = imagesVideosActif(env)
    ? await sans(async () =>
        alertesChuteTypes(
          await lireEntreeTypes(d.prisma, maintenant, JOURS_LUS_ALERTE),
          maintenant,
        ),
      )
    : null;
  // P-mesure-2 : éteint sans GSC_APPARENCES_ALERTE_ENABLED ; table absente = `null` = silence.
  const apparences = alerteApparencesActive(env)
    ? await lireApparencesBrutes(d.prisma, maintenant)
    : null;
  const releveSondes = await sans(async () => {
    const ligne = await d.prisma.contentGenConfig.findUnique({
      where: { key: CLE_CONFIG_SONDES },
      select: { value: true },
    });
    return ligne?.value ?? null;
  });
  const constatsSentinelle = constatsSentinelleFrais(releveSondes, maintenant);
  const constatsPrives = constatsPrivesFrais(releveSondes, maintenant);
  // P-gsc-3 : jours récents complets, derrière son propre interrupteur.
  const completJusquau =
    apparences && alerteFraicheActive(env) ? await lireCompletJusquau(d.prisma, maintenant) : null;

  const relue = alertesRevues(
    {
      pages,
      sitemaps,
      vuEnAttenteLe,
      inspections,
      courante: donnees?.courante ?? null,
      precedente: donnees?.precedente ?? null,
      statsExploration,
      sortiesPlan,
      sondeurRobots,
      refusRobotsIa,
      deriveCloudflare,
      runs,
      depense,
      motifs,
      titres,
      hote,
      rendu,
      apercus,
    },
    maintenant,
  );

  const toutes: Alerte[] = [
    ...(types ?? []),
    ...alertesApparences(apparences, maintenant, completJusquau),
    ...alertesPagesEnPanne(pages),
    ...alertesSitemaps(sitemaps, maintenant, vuEnAttenteLe),
    ...alertesDesindexation(inspections, maintenant),
    ...alertesChute(donnees?.courante ?? null, donnees?.precedente ?? null),
    ...alertesExploration(statsExploration, maintenant),
    ...alertesSortiesPlan(sortiesPlan, maintenant),
    ...alertesSondeurRobots(sondeurRobots, maintenant),
    ...alertesHote(hote, maintenant),
    ...alertesDomaine(hote?.domaine, maintenant),
    ...alertesRendu(rendu, maintenant),
    ...alertesRedirections(releveSondes, maintenant),
    ...alertesApercus(apercus, maintenant),
    ...alertesRobotsIaRefuses(refusRobotsIa, maintenant),
    ...alertesCloudflareDerive(deriveCloudflare, maintenant),
    ...alertesHoraire(horaire, maintenant),
    ...robotsDiff,
    ...alertesCollecte(runs, maintenant),
    ...alertesMotifsJour(motifs, maintenant),
    ...alertesTitresDescriptions(titres, maintenant),
    ...alertesDepense(depense),
    ...alertesPrives(constatsPrives),
    ...alertesSentinelle(constatsSentinelle),
    ...valeurs,
    ...(ecartsEntite ?? []),
    // P-bing-5 : clé, quota, réglages ; aucune lecture sans `BING_RELEVE_ELARGI_ENABLED`.
    ...(await lireAlertesBing(d.prisma, maintenant, env)),
    // R18 : autres moteurs et IA ; aucune lecture sans `SOURCES_TRAFIC_ENABLED`.
    ...(await lireAlertesSourcesTrafic(d.prisma, maintenant, env)),
    // R19 : gêne par page (Clarity) ; aucune lecture sans `CLARITY_LECTURE_ENABLED`.
    ...(await lireAlertesClarity(d.prisma, maintenant, env)),
  ];
  return { toutes, relue };
}

/** États lus en base ; `null` = illisible (on ne filtre pas et on n'écrit rien : jamais écraser dans le doute). */
async function lireEtatsStockes(prisma: DepsAlertes["prisma"]): Promise<EtatsAlertes | null> {
  try {
    const ligne = await prisma.contentGenConfig.findUnique({ where: { key: CLE_ETATS_ALERTES } });
    return lireEtatsSur(ligne?.value ?? null);
  } catch {
    return null;
  }
}

/**
 * Écrit les états après les avoir RELUS : un marquage posé pendant le passage est conservé, et un document
 * devenu illisible n'est jamais écrasé.
 */
async function ecrireEtats(
  prisma: DepsAlertes["prisma"],
  lu: EtatsAlertes,
  calcule: EtatsAlertes,
): Promise<void> {
  const frais = await lireEtatsStockes(prisma);
  if (!frais) return;
  const etats = fusionnerEtats(lu, calcule, frais);
  const value = JSON.parse(JSON.stringify(etats)) as Prisma.InputJsonValue;
  await prisma.contentGenConfig
    .upsert({
      where: { key: CLE_ETATS_ALERTES },
      create: { key: CLE_ETATS_ALERTES, value },
      update: { value },
    })
    .catch(() => undefined);
}

/**
 * Alertes GRAVES : un message Telegram (groupe « système ») par alerte, seulement si
 * `SEO_ALERTES_TELEGRAM_ENABLED` vaut exactement « true ». Un échec Telegram ne casse jamais le passage : les alertes en échec sont rendues pour être réessayées.
 */
export async function envoyerGravesTelegram(
  alertes: ReadonlyArray<Alerte>,
  deps: DepsAlertes,
  lien = "",
): Promise<{ envoyees: number; echouees: Alerte[] }> {
  if (!telegramGravesActif(deps.env ?? process.env)) return { envoyees: 0, echouees: [] };
  const notifier = deps.notifierGrave ?? notifierGraveParDefaut;
  let n = 0;
  const echouees: Alerte[] = [];
  for (const a of alertes) {
    if (!a.grave) continue;
    try {
      await notifier({ cle: a.cle, titre: a.titre, quoi: a.quoi, action: a.action, lien });
      n += 1;
    } catch {
      // Telegram en échec (le notificateur lève) : l'appelant libère la clé Telegram, le passage suivant réessaiera.
      echouees.push(a);
    }
  }
  return { envoyees: n, echouees };
}

async function notifierGraveParDefaut(a: {
  cle: string;
  titre: string;
  quoi: string;
  action: string;
  lien: string;
}): Promise<void> {
  const { notify } = await import("../adaptateur/axion-server-notifications");
  // `sync: true` : en sévérité « error », notify détache l'envoi et rend « queued » ; on veut le vrai résultat.
  const r = await notify({
    sync: true,
    category: "SEO_ALERTE_GRAVE",
    payload: {
      cle: a.cle,
      titre: a.titre,
      quoi: a.quoi,
      action: a.action,
      ...(a.lien ? { lien: a.lien } : {}),
    },
    dedupKey: `seo-alerte-grave:${a.cle}`,
    dedupTtlSec: TTL_ANTI_REPETITION_S,
  });
  // notify() ne lève jamais : l'échec se lit dans le résultat. Un doublon reste un succès ;
  // Telegram absent, non configuré ou en échec est un échec (journalisé par l'appelant).
  if (r.deduped) return;
  const statut = r.channels.telegram;
  if (statut !== "sent") {
    throw new Error(`telegram ${statut ?? "absent"}`);
  }
}

/**
 * Telegram des graves, sous SA clé Redis (`SET NX`) : un échec libère cette clé seulement,
 * jamais celle du courriel. Ne lève jamais.
 */
async function telegramDesGraves(
  candidates: ReadonlyArray<Alerte>,
  deps: DepsAlertes,
  lien: string,
): Promise<void> {
  if (!telegramGravesActif(deps.env ?? process.env)) return;
  const aEnvoyer: Alerte[] = [];
  for (const a of candidates) {
    if (!a.grave) continue;
    try {
      const r = await deps.redis.set(
        `${PREFIXE_CLE_REDIS_TELEGRAM}${a.cle}`,
        "1",
        "EX",
        TTL_ANTI_REPETITION_S,
        "NX",
      );
      if (r === "OK") aEnvoyer.push(a);
    } catch {
      return; // Redis illisible : on se tait
    }
  }
  if (aEnvoyer.length === 0) return;
  const { echouees } = await envoyerGravesTelegram(aEnvoyer, deps, lien);
  if (echouees.length > 0) {
    await deps.redis
      .del(...echouees.map((a) => `${PREFIXE_CLE_REDIS_TELEGRAM}${a.cle}`))
      .catch(() => undefined);
  }
}

export async function tacheAlertes(deps: DepsAlertes): Promise<IssueAlertes> {
  const env = deps.env ?? process.env;
  if (!alertesActives(env)) return { issue: "saute", motif: "alertes_eteintes" };
  if (!pilotageSeoActif(env)) return { issue: "saute", motif: "interrupteur_eteint" };
  if (buildStub(env)) return { issue: "saute", motif: "stub" };
  const maintenant = (deps.maintenant ?? (() => new Date()))();

  const { toutes, relue } = await collecterAlertes(deps, maintenant);
  // Le niveau « information » ne réveille personne : pas de courriel, pas de clé posée.
  const detectees = toutes.filter((a) => a.niveau !== "info");

  // États (P-mesure-5) : « réglée » et « fausse alerte » coupent les renvois.
  const etatsAvant = await lireEtatsStockes(deps.prisma);
  const appliques = etatsAvant ? appliquerEtats(etatsAvant, detectees, maintenant, relue) : null;
  const candidates = appliques ? appliques.aEnvoyer : detectees;
  if (detectees.length === 0) {
    if (appliques && etatsAvant) await ecrireEtats(deps.prisma, etatsAvant, appliques.etats);
    return { issue: "fait", detectees: 0, envoyees: 0 };
  }

  // Anti-répétition : `SET NX EX`. Redis illisible = on se tait (mieux vaut un silence qu'un spam).
  const nouvelles: Alerte[] = [];
  const posees: string[] = [];
  for (const a of candidates) {
    const cle = `${PREFIXE_CLE_REDIS}${a.cle}`;
    try {
      const r = await deps.redis.set(cle, "1", "EX", a.repetitionS ?? TTL_ANTI_REPETITION_S, "NX");
      if (r === "OK") {
        nouvelles.push(a);
        posees.push(cle);
      }
    } catch {
      return { issue: "saute", motif: "redis_indisponible" };
    }
  }
  // Le compteur de renvois ne compte que les envois réels (les autres sont tenus par Redis ou par l'état).
  const enregistrerEtats = async (envoyees: ReadonlyArray<Alerte>): Promise<void> => {
    if (!appliques || !etatsAvant) return;
    const cles = new Set(envoyees.map((a) => a.cle));
    const alertes = { ...appliques.etats.alertes };
    for (const a of candidates) {
      const e = alertes[a.cle];
      if (e && !cles.has(a.cle)) alertes[a.cle] = { ...e, renvois: Math.max(0, e.renvois - 1) };
    }
    await ecrireEtats(deps.prisma, etatsAvant, { ...appliques.etats, alertes });
  };
  const site = (env["NEXT_PUBLIC_SITE_URL"] ?? `https://${HOTE_PAR_DEFAUT}`).replace(/\/+$/, "");
  const lien = `${site}${adminPath("fr", "content-gen/pilotage")}`;
  if (nouvelles.length === 0) {
    await enregistrerEtats([]);
    // Courriel tenu par Redis, mais un Telegram en échec au passage précédent doit pouvoir repartir.
    await telegramDesGraves(candidates, deps, lien).catch(() => undefined);
    return { issue: "fait", detectees: detectees.length, envoyees: 0 };
  }
  const courriel = construireCourrielAlertes(nouvelles, lien);
  const destinataire = destinataireRapportHebdo();
  const jobId = `${JOURNAL_GABARIT}-${maintenant.toISOString().slice(0, 13)}`;
  const journaliser = deps.journaliser ?? journaliserParDefaut;
  // Telegram des graves part même si le courriel échoue ; sa clé Redis est distincte de celle du courriel.
  const telegram = (): Promise<void> => telegramDesGraves(candidates, deps, lien);
  try {
    const r = await deps.envoyer({ to: destinataire, ...courriel });
    await journaliser({ destinataire, statut: "sent", messageId: r.messageId, jobId });
  } catch (err) {
    // Envoi raté : on libère les clés, le passage suivant réessaiera.
    await deps.redis.del(...posees).catch(() => undefined);
    const msg = err instanceof Error ? err.message : String(err);
    await journaliser({ destinataire, statut: "failed", erreur: msg.slice(0, 2000), jobId }).catch(
      () => undefined,
    );
    // Aucune alerte n'est partie : les renvois pris ne sont pas comptés.
    await enregistrerEtats([]).catch(() => undefined);
    await telegram().catch(() => undefined);
    throw err;
  }
  await enregistrerEtats(nouvelles);
  await telegram().catch(() => undefined);
  return { issue: "fait", detectees: detectees.length, envoyees: nouvelles.length };
}

async function journaliserParDefaut(e: {
  destinataire: string;
  statut: "sent" | "failed";
  messageId?: string;
  erreur?: string;
  jobId: string;
}): Promise<void> {
  const { cloturerJournal } = await import("../adaptateur/axion-server-email-email-log");
  await cloturerJournal({
    template: JOURNAL_GABARIT,
    recipient: e.destinataire,
    locale: "fr",
    marketing: false,
    attempts: 1,
    status: e.statut === "sent" ? EmailLogStatus.sent : EmailLogStatus.failed,
    ...(e.messageId ? { providerMessageId: e.messageId } : {}),
    ...(e.erreur ? { error: e.erreur } : {}),
    ...(e.statut === "sent" ? { sentAt: new Date() } : { failedAt: new Date() }),
    jobId: e.jobId,
  });
}

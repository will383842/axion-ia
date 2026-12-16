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
import { adminPath } from "@/lib/admin-path";
import { destinataireRapportHebdo } from "@/lib/destinataires-internes";
import { PAGES_STRATEGIQUES } from "../inspection/priorites";
import { enDate, enJour } from "../ingestion/dates";
import { buildStub, pilotageSeoActif } from "../interrupteur";
import { collecterSectionPilotage } from "../rapport-donnees";
import { HOTE_PAR_DEFAUT, requeteBornee, type Fetcher } from "../sondes/http";
import { CLE_REGISTRE_DISPARUES, lireRegistre } from "../inventaire/registre-disparues";
import { CLE_REFUS_ROBOTS_IA } from "../geo/robots-cloudflare";
import { construireCourrielAlertes } from "./courriel";
import {
  alertesChute,
  alertesCollecte,
  alertesDepense,
  alertesDesindexation,
  alertesExploration,
  alertesSondeurRobots,
  alertesRobotsIaRefuses,
  type RefusRobotsIaLu,
  alertesSitemaps,
  type SitemapLu,
  type SondeurRobotsLu,
  alertesPagesEnPanne,
  alertesSortiesPlan,
  type SortiesPlanLues,
  type StatsExplorationLues,
  type Alerte,
  type Depense,
  type LigneInspection,
  type PageEnPanne,
  type RunCollecte,
} from "./detecteurs";

/** Par défaut, un même problème (même clé) n'est signalé qu'une fois par 24 h. Les alertes des plans du site portent leur durée (`repetitionS`). */
export const TTL_ANTI_REPETITION_S = 24 * 3600;
/** Mémoire de la première fois où un plan du site a été vu « en attente » (la soumission). */
export const PREFIXE_CLE_ATTENTE_SITEMAP = "seo-pilotage:sitemap-attente:";
const TTL_ATTENTE_SITEMAP_S = 30 * 24 * 3600;
export const PREFIXE_CLE_REDIS = "seo-pilotage:alerte:";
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
    | "$queryRaw"
  >;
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
    import("@/server/content-gen/providers/blog-claude-plafonds"),
    import("@/server/content-gen/providers/blog-claude-ledger"),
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

async function collecterAlertes(d: DepsAlertes, maintenant: Date): Promise<Alerte[]> {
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
        Object.values(r.disparues).filter((e) => e.le === r.dernierJour).length +
        (r.ignoreesDuJour ?? 0),
      passage: r.dernierPassage ?? null,
    };
  });

  const sondeurRobots = await sans<SondeurRobotsLu | null>(async () => {
    const ligne = await d.prisma.contentGenConfig.findUnique({
      where: { key: "exploration_sondeur_robots" },
    });
    const v = ligne?.value as {
      mesureLe?: unknown;
      caddy?: { robots?: Array<Record<string, unknown>> } | null;
      ttfb?: { p75Ms?: unknown } | null;
      robotsTxt?: { modifieLe?: unknown } | null;
    } | null;
    if (!v || typeof v.mesureLe !== "string") return null;
    const robots = v.caddy?.robots ?? null;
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
            (async () => (await import("@/server/content-gen/seo/gsc-client")).gscListerSitemaps());
          const r = await lister();
          const liste = r.etat === "ok" && r.sitemaps ? [...r.sitemaps] : null;
          if (liste) vuEnAttenteLe = await dateursAttente(d.redis, liste, maintenant);
          return liste;
        })
      : null;

  return [
    ...alertesPagesEnPanne(pages),
    ...alertesSitemaps(sitemaps, maintenant, vuEnAttenteLe),
    ...alertesDesindexation(inspections, maintenant),
    ...alertesChute(donnees?.courante ?? null, donnees?.precedente ?? null),
    ...alertesExploration(statsExploration, maintenant),
    ...alertesSortiesPlan(sortiesPlan, maintenant),
    ...alertesSondeurRobots(sondeurRobots, maintenant),
    ...alertesRobotsIaRefuses(refusRobotsIa, maintenant),
    ...alertesCollecte(runs, maintenant),
    ...alertesDepense(depense),
  ];
}

export async function tacheAlertes(deps: DepsAlertes): Promise<IssueAlertes> {
  const env = deps.env ?? process.env;
  if (!alertesActives(env)) return { issue: "saute", motif: "alertes_eteintes" };
  if (!pilotageSeoActif(env)) return { issue: "saute", motif: "interrupteur_eteint" };
  if (buildStub(env)) return { issue: "saute", motif: "stub" };
  const maintenant = (deps.maintenant ?? (() => new Date()))();

  const toutes = await collecterAlertes(deps, maintenant);
  // Le niveau « information » ne réveille personne : pas de courriel, pas de clé posée.
  const detectees = toutes.filter((a) => a.niveau !== "info");
  if (detectees.length === 0) return { issue: "fait", detectees: 0, envoyees: 0 };

  // Anti-répétition : `SET NX EX`. Redis illisible = on se tait (mieux vaut un silence qu'un spam).
  const nouvelles: Alerte[] = [];
  const posees: string[] = [];
  for (const a of detectees) {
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
  if (nouvelles.length === 0) return { issue: "fait", detectees: detectees.length, envoyees: 0 };

  const site = (env["NEXT_PUBLIC_SITE_URL"] ?? `https://${HOTE_PAR_DEFAUT}`).replace(/\/+$/, "");
  const lien = `${site}${adminPath("fr", "content-gen/pilotage")}`;
  const courriel = construireCourrielAlertes(nouvelles, lien);
  const destinataire = destinataireRapportHebdo();
  const jobId = `${JOURNAL_GABARIT}-${maintenant.toISOString().slice(0, 13)}`;
  const journaliser = deps.journaliser ?? journaliserParDefaut;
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
    throw err;
  }
  return { issue: "fait", detectees: detectees.length, envoyees: nouvelles.length };
}

async function journaliserParDefaut(e: {
  destinataire: string;
  statut: "sent" | "failed";
  messageId?: string;
  erreur?: string;
  jobId: string;
}): Promise<void> {
  const { cloturerJournal } = await import("@/server/email/email-log");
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

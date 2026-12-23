/**
 * Worker content-refresh — lutte contre le « content decay » (refonte 2026-06-22).
 *
 * Pourquoi : après ~14 jours, un article cesse d'être cité par les moteurs de
 * réponse IA et perd des positions Google s'il n'est pas rafraîchi. Ce worker
 * repère les articles tier-1 publiés les plus ANCIENS (les plus à risque) et les
 * SIGNALE pour rafraîchissement.
 *
 * DÉFAUT PRUDENT (Will 2026-06-22) — SCAN + ALERTE, pas de mutation auto :
 *   - tier-1 indexables uniquement (le contenu qui compte) ;
 *   - non modifiés depuis > N jours (défaut 14, env CONTENT_REFRESH_OLDER_THAN_DAYS) ;
 *   - max N articles par run (défaut 10, env CONTENT_REFRESH_MAX_PER_RUN), du
 *     plus ancien au plus récent ;
 *   - alerte Telegram avec la liste des candidats → Will/admin déclenche la
 *     vraie ré-génération (qui change le CONTENU, jamais juste la date).
 *
 * On NE bumpe PAS `updatedAt` ici : changer la date sans changer le contenu =
 * date-gaming (explicitement banni du projet). La ré-amélioration réelle passe
 * par le pipeline content-gen (déclenché par Will), pas par ce scan.
 *
 * Activation : env CONTENT_REFRESH_ENABLED=true (désactivé par défaut).
 * Planification : env CONTENT_REFRESH_SCHEDULE_ENABLED=true sur le worker (éteinte par
 * défaut) pose un travail hebdomadaire, lundi 04h00 UTC, en signalement seul
 * (aucune tâche d'équipe, donc aucune mise à jour), 25 articles au plus.
 */

import { Queue, Worker, type Job } from "bullmq";
import { prisma } from "@/lib/prisma";
import { redis } from "@/lib/redis";
import { SITE_URL } from "@/lib/site-url";
import {
  isRoutableArticleSlug,
  resolveArticleRoute,
} from "@/server/content-gen/blog/resolve-article-route";
import { captureWorkerError } from "@/server/queue/lib/sentry-worker";
import { magasinQuotaRedis, reserverSuivi } from "@/server/seo-pilotage/inspection/quota";
import { gscInspectUrl, gscPageMetricsForUrl } from "@/server/content-gen/seo/gsc-client";
import { equipeEditorialeActive } from "@/server/content-gen/equipe/maillage";
import { equipeEnMarche } from "@/server/content-gen/equipe/pilotage";
import {
  choisirCandidatsMiseAJour,
  estCannibalise,
  suivreArticles,
  controlerLiensArticles,
  type MagasinSuivi,
  type SignauxArticle,
} from "@/server/content-gen/equipe/suivi-publication";
import { chargerCarteRequetes } from "@/server/content-gen/strategie/carte-requetes-source";
import { normaliserUrl, type CarteRequetes } from "@/server/content-gen/strategie/carte-requetes";
import { executerMiseAJour } from "@/server/content-gen/equipe/mise-a-jour";
import { dependancesReelles } from "@/server/content-gen/equipe/mise-a-jour-reel";

const QUEUE_NAME = "content-refresh";
const DEFAULT_OLDER_THAN_DAYS = 14;
const DEFAULT_MAX_PER_RUN = 10;

interface RefreshJobData {
  readonly trigger: "cron-weekly" | "manual";
  readonly olderThanDays?: number;
  readonly maxPerRun?: number;
  /**
   * Facultatif (le worker peut tourner une version différente de l'application) :
   * absent = scan de rafraîchissement, comme avant. Les autres tâches ne
   * s'exécutent que si CONTENT_EQUIPE_EDITORIALE=true.
   */
  readonly tache?: "suivi-publication" | "liens-hebdo" | "mise-a-jour";
}

export interface ContentRefreshResult {
  readonly scannedCount: number;
  readonly flaggedCount: number;
  readonly refreshedCount: number;
  readonly checkedAt: string;
  readonly suivi?: Readonly<Record<string, number>>;
  /** Mode « mise à jour » (équipe éditoriale) : nombre d'articles par issue. */
  readonly miseAJour?: Readonly<Record<string, number>>;
}

const ENABLED_ENV = process.env.CONTENT_REFRESH_ENABLED === "true";

export const CONTENT_REFRESH_SCHEDULE_PATTERN = "0 4 * * 1"; // lundi 04h00 UTC
export const CONTENT_REFRESH_SCHEDULE_JOB_ID = "content-refresh-weekly";
export const CONTENT_REFRESH_SCHEDULE_MAX_PER_RUN = 25;

/**
 * Source de travaux du scan hebdomadaire. Éteinte par défaut : demande
 * CONTENT_REFRESH_SCHEDULE_ENABLED=true (sur le worker) EN PLUS de CONTENT_REFRESH_ENABLED.
 * Signalement seul : pas de `tache`, donc ni mise à jour ni tâche d'équipe.
 * Idempotent : le jobId est fixe et l'ancienne entrée répétable est retirée avant la pose.
 */
export async function planifierContentRefresh(): Promise<boolean> {
  const active = process.env.CONTENT_REFRESH_SCHEDULE_ENABLED === "true" && ENABLED_ENV;
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) return false;
  const queue = new Queue<RefreshJobData>(QUEUE_NAME, { connection: { url: redisUrl } });
  try {
    await queue.removeRepeatable(
      "cron-weekly",
      { pattern: CONTENT_REFRESH_SCHEDULE_PATTERN, tz: "UTC" },
      CONTENT_REFRESH_SCHEDULE_JOB_ID,
    );
    // Éteinte : le retrait ci-dessus suffit, sinon la planification déjà posée continuerait.
    if (!active) return false;
    await queue.add(
      "cron-weekly",
      { trigger: "cron-weekly", maxPerRun: CONTENT_REFRESH_SCHEDULE_MAX_PER_RUN },
      {
        repeat: { pattern: CONTENT_REFRESH_SCHEDULE_PATTERN, tz: "UTC" },
        jobId: CONTENT_REFRESH_SCHEDULE_JOB_ID,
      },
    );
    return true;
  } finally {
    await queue.close();
  }
}

function envInt(name: string, fallback: number): number {
  const raw = process.env[name];
  const n = raw ? Number.parseInt(raw, 10) : NaN;
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

const JOUR_MS = 24 * 60 * 60 * 1000;

/** URL publique réelle d'un article (guides, actualités et blog n'ont pas la même route). */
function urlArticle(a: {
  isNews: boolean;
  templateVariant: string | null;
  translations: ReadonlyArray<{ slug: string }>;
}): string | null {
  const slug = a.translations[0]?.slug;
  if (!isRoutableArticleSlug(slug)) return null;
  return `${SITE_URL}/fr/${resolveArticleRoute({ isNews: a.isNews, templateVariant: a.templateVariant, slug: slug ?? null })}/${slug}`;
}

const TTL_S = 200 * 24 * 3600;

/** Mémoire des jalons faits, du quota du jour et des relevés : Redis, TTL borné. */
function magasinRedis(maintenant: Date): MagasinSuivi {
  return {
    dejaFait: async (c) => (await redis.exists(`suivi-pub:fait:${c}`)) === 1,
    marquer: async (c) => void (await redis.set(`suivi-pub:fait:${c}`, "1", "EX", TTL_S)),
    // Quota PARTAGÉ avec la rotation d'inspection (P5) : un seul compteur par jour du Pacifique.
    reserverQuota: (n, max) => reserverSuivi(magasinQuotaRedis(redis), n, max, maintenant),
    compterEchec: async (c) => {
      const cle = `suivi-pub:essais:${c}`;
      const n = await redis.incr(cle);
      await redis.expire(cle, TTL_S);
      return n;
    },
    lirePositions: async (id) => {
      const [a, b] = await redis.mget(`suivi-pub:pos:${id}:j28`, `suivi-pub:pos:${id}:j90`);
      return { j28: a === null ? null : Number(a), j90: b === null ? null : Number(b) };
    },
    ecrirePosition: async (id, jalon, position) => {
      await redis.set(`suivi-pub:pos:${id}:${jalon.slice(-3)}`, String(position), "EX", TTL_S);
    },
  };
}

async function articlesPublies(take: number) {
  return prisma.article.findMany({
    where: { status: "published", indexationTier: "tier_1_indexable", publishedAt: { not: null } },
    orderBy: { publishedAt: "desc" },
    take,
    select: {
      id: true,
      publishedAt: true,
      updatedAt: true,
      isNews: true,
      templateVariant: true,
      generatedByJobId: true,
      mentionedCities: true,
      translations: {
        where: { locale: "fr" },
        select: { slug: true, body: true, title: true },
        take: 1,
      },
    },
  });
}

async function runTacheEquipe(
  tache: "suivi-publication" | "liens-hebdo",
  checkedAt: string,
): Promise<ContentRefreshResult> {
  const maintenant = new Date(checkedAt);
  const magasin = magasinRedis(maintenant);
  const articles = await articlesPublies(500);
  const base = { scannedCount: articles.length, flaggedCount: 0, refreshedCount: 0, checkedAt };
  if (tache === "suivi-publication") {
    const r = await suivreArticles(
      articles.flatMap((a) => {
        const url = urlArticle(a);
        return url && a.publishedAt ? [{ id: a.id, url, publieLe: a.publishedAt }] : [];
      }),
      {
        magasin,
        maintenant,
        inspecter: (url) => gscInspectUrl(url),
        positions: async (url, jours) => {
          const m = await gscPageMetricsForUrl(url, jours);
          return m && m.impressions > 0
            ? { position: m.position, impressions: m.impressions }
            : null;
        },
      },
    );
    return { ...base, suivi: { ...r } };
  }
  // liens-hebdo : liens cassés (maillage vérifié) + alerte de cannibalisation.
  const casses = await controlerLiensArticles(
    articles.map((a) => ({ id: a.id, corps: a.translations[0]?.body ?? "" })),
    async (id, n) =>
      void (await redis.set(`suivi-pub:liens:${id}`, String(n), "EX", 14 * 24 * 3600)),
  );
  const carte = await chargerCarteRequetes().catch(() => null);
  if (carte && carte.cannibalisations.length > 0) {
    console.log(`[content-refresh] cannibalisation : ${carte.cannibalisations.length} requête(s)`);
  }
  const occasions = await chargerOccasionsLiens(articles, maintenant).catch(() => 0);
  return {
    ...base,
    flaggedCount: casses,
    suivi: { liensCasses: casses, occasionsLiens: occasions },
  };
}

/** Chargé de liens (PR 18) : au plus 20 articles par passage, une fois par article, rien n'est envoyé. */
async function chargerOccasionsLiens(
  articles: Awaited<ReturnType<typeof articlesPublies>>,
  maintenant: Date,
): Promise<number> {
  // Chargement à la demande : rien n'est importé tant que l'interrupteur n'est pas allumé.
  const { proposerOccasions } = await import("@/server/content-gen/equipe/charge-de-liens");
  const { chargerCandidats, coutDejaEngage, ecrireOccasions, estOppose, lireOccasions } =
    await import("@/server/content-gen/equipe/charge-de-liens-donnees");
  let total = 0;
  let traites = 0;
  for (const a of articles) {
    if (traites >= 20) break;
    const jobId = a.generatedByJobId;
    const url = urlArticle(a);
    const t = a.translations[0];
    if (!jobId || !url || !t) continue;
    try {
      if (await lireOccasions(jobId)) continue;
      // Marqueur posé AVANT l'appel payant : au plus un appel par article, même en cas d'échec ou de passages parallèles.
      const pose = await redis.set(`charge-liens:fait:${jobId}`, "1", "EX", 90 * 24 * 3600, "NX");
      if (pose !== "OK") continue;
      traites++;
      const r = await proposerOccasions(
        { jobId, articleUrl: url, titre: t.title, motsCles: [] },
        {
          candidats: await chargerCandidats(a.id, a.mentionedCities),
          coutDejaEngage,
          estOppose,
          maintenant,
        },
      );
      if (r.statut !== "occasions") continue;
      await ecrireOccasions(jobId, { version: 1, occasions: r.occasions, coutUsd: r.coutUsd });
      total += r.occasions.length;
    } catch (e) {
      console.warn(
        `[content-refresh] charge-liens : article ignoré (${e instanceof Error ? e.name : "erreur"})`,
      );
    }
  }
  return total;
}

/** Mot-clé principal d'une URL d'après la carte des requêtes (premier par ordre alphabétique). */
function motClePrincipal(carte: CarteRequetes, url: string): string | null {
  const u = normaliserUrl(url);
  const cles = [...carte.carte.entries()].filter(([, v]) => v === u).map(([k]) => k);
  return cles.sort()[0] ?? null;
}

interface Retenu {
  readonly id: string;
  readonly isNews: boolean;
  readonly templateVariant: string | null;
  readonly publishedAt: Date | null;
  readonly translations: ReadonlyArray<{ slug: string; title?: string; body?: string }>;
}

/** Une mise à jour par article retenu ; le quota du jour est contrôlé dans `executerMiseAJour`. */
async function miseAJourRetenus(
  retenus: readonly Retenu[],
  carte: CarteRequetes,
  maintenant: Date,
): Promise<Record<string, number>> {
  const bilan: Record<string, number> = {};
  for (const [k, a] of retenus.entries()) {
    const t = a.translations[0];
    const url = urlArticle(a);
    const motCle = url ? motClePrincipal(carte, url) : null;
    if (!t?.slug || !t.body || !url || !motCle) {
      bilan["ignore"] = (bilan["ignore"] ?? 0) + 1;
      continue;
    }
    try {
      const deps = await dependancesReelles({
        maintenant,
        articleId: a.id,
        titre: t.title ?? motCle,
        motCle,
        contentType: a.isNews ? "blog_from_rss" : "blog_article",
        datePublication: a.publishedAt?.toISOString() ?? null,
        carte,
        urlDe: async (id) => {
          const x = await prisma.article.findUnique({
            where: { id },
            select: {
              isNews: true,
              templateVariant: true,
              translations: { where: { locale: "fr" }, select: { slug: true }, take: 1 },
            },
          });
          return x ? (urlArticle(x) ?? undefined) : undefined;
        },
      });
      const r = await executerMiseAJour(
        {
          article: { id: a.id, slug: t.slug, motCle, html: t.body },
          brief: {
            motCle,
            intention: "information",
            requetesSecondaires: [],
            champSemantique: [],
            entites: [],
            questions: [],
            urlCible: url,
            cluster: "mise-a-jour",
            type: "mise-a-jour",
          },
          raisons: [],
        },
        deps,
      );
      bilan[r.statut] = (bilan[r.statut] ?? 0) + 1;
      console.log(
        `[content-refresh] mise à jour ${t.slug} : ${r.statut}${r.raison ? ` — ${r.raison}` : ""}`,
      );
      if (r.statut === "quota") {
        // Quota atteint : les articles non traités ne doivent pas rester « signalés » 28 jours.
        await Promise.all(
          retenus.slice(k).map((x) => redis.del(`suivi-pub:alerte:${x.id}`).catch(() => 0)),
        );
        break;
      }
    } catch (err) {
      bilan["erreur"] = (bilan["erreur"] ?? 0) + 1;
      console.error(`[content-refresh] mise à jour ${t.slug} en erreur :`, err);
    }
  }
  return bilan;
}

async function runRefreshJob(job: Job<RefreshJobData>): Promise<ContentRefreshResult> {
  const checkedAt = new Date().toISOString();
  if (!ENABLED_ENV) {
    console.log("[content-refresh] disabled (CONTENT_REFRESH_ENABLED!=true) — skip");
    return { scannedCount: 0, flaggedCount: 0, refreshedCount: 0, checkedAt };
  }

  // PR 17 : variable allumée ET console sur marche (arrêt console : la tâche d'équipe et la mise à jour ne tournent pas ; le balayage d'avant reste).
  const equipeMarche = equipeEditorialeActive() && (await equipeEnMarche());
  if (job.data.tache && job.data.tache !== "mise-a-jour" && equipeMarche) {
    return runTacheEquipe(job.data.tache, checkedAt);
  }

  const olderThanDays =
    job.data.olderThanDays ?? envInt("CONTENT_REFRESH_OLDER_THAN_DAYS", DEFAULT_OLDER_THAN_DAYS);
  const maxPerRun =
    job.data.maxPerRun ?? envInt("CONTENT_REFRESH_MAX_PER_RUN", DEFAULT_MAX_PER_RUN);
  const cutoff = new Date(Date.now() - olderThanDays * 24 * 60 * 60 * 1000);

  // Scan : articles tier-1 publiés non rafraîchis depuis > olderThanDays, du
  // plus ancien au plus récent (les plus décayés d'abord). Best-effort.
  const equipe = equipeMarche;
  // Le corps (Text) n'est lu que pour la mise à jour : la requête d'avant reste inchangée sinon.
  const avecCorps = equipe && job.data.tache === "mise-a-jour";
  const stale = await prisma.article
    .findMany({
      where: {
        status: "published",
        indexationTier: "tier_1_indexable",
        // Interrupteur allumé : les règles de suivi remplacent le cutoff fixe.
        ...(equipe ? {} : { updatedAt: { lte: cutoff } }),
      },
      orderBy: { updatedAt: "asc" },
      take: equipe ? 500 : maxPerRun,
      select: {
        id: true,
        updatedAt: true,
        publishedAt: true,
        isNews: true,
        templateVariant: true,
        translations: {
          where: { locale: "fr" },
          select: {
            slug: true,
            ...(avecCorps ? { title: true, body: true } : {}),
          },
          take: 1,
        },
      },
    })
    .catch(() => []);

  const now = Date.now();
  let retenus = stale;
  if (equipe) {
    const magasin = magasinRedis(new Date(now));
    const cannib = (await chargerCarteRequetes().catch(() => null))?.cannibalisations ?? [];
    const signaux: SignauxArticle[] = await Promise.all(
      stale.map(async (a) => {
        const url = urlArticle(a);
        const pos = await magasin.lirePositions(a.id).catch(() => ({ j28: null, j90: null }));
        const liens = Number(await redis.get(`suivi-pub:liens:${a.id}`).catch(() => 0)) || 0;
        return {
          id: a.id,
          ageJours: Math.round((now - a.updatedAt.getTime()) / JOUR_MS),
          positionActuelle: pos.j90,
          positionReference: pos.j28,
          preuveExpireLe: null, // aucune source de péremption en base à ce jour
          liensCasses: liens,
          cannibalisation: url ? estCannibalise(url, cannib) : false,
        };
      }),
    );
    // Délai de grâce de 28 jours après un signalement : un relevé de position
    // n'est écrit qu'une fois, il ne doit pas re-signaler l'article à chaque passage.
    const choisis: string[] = [];
    // Le filet d'âge passe en dernier : il ne doit pas masquer les vrais signaux.
    const vrais = (c: { raisons: readonly string[] }) =>
      c.raisons.some((r) => r !== "age-maximum") ? 0 : 1;
    const ordonnes = choisirCandidatsMiseAJour(signaux, new Date(now)).sort(
      (a, b) => vrais(a) - vrais(b),
    );
    for (const c of ordonnes) {
      if (choisis.length >= maxPerRun) break;
      const ok = await redis
        .set(`suivi-pub:alerte:${c.id}`, "1", "EX", 28 * 24 * 3600, "NX")
        .catch(() => "OK"); // Redis indisponible : on retient l'article plutôt que de tout perdre
      if (ok === "OK") choisis.push(c.id);
    }
    const ids = new Set(choisis);
    retenus = stale.filter((a) => ids.has(a.id));
  }
  // Mode « mise à jour » : seulement interrupteur allumé ET tâche demandée. Sinon, comme avant.
  let miseAJour: Record<string, number> | undefined;
  if (equipe && job.data.tache === "mise-a-jour") {
    const carte = await chargerCarteRequetes().catch(() => null);
    if (carte) miseAJour = await miseAJourRetenus(retenus, carte, new Date(now));
  }
  const candidates = retenus.map((a) => ({
    slug: a.translations[0]?.slug ?? a.id,
    ageDays: Math.round((now - a.updatedAt.getTime()) / (24 * 60 * 60 * 1000)),
  }));

  // SIGNALEMENT : on logge la liste des candidats (slug + âge) pour que Will/
  // admin déclenche la vraie ré-génération (le contenu doit changer, pas la date).
  // Le résultat structuré (flaggedCount) est aussi exploitable par un dashboard/cron.
  if (candidates.length > 0) {
    const lines = candidates.map((c) => `${c.slug} (${c.ageDays}j)`).join(", ");
    console.log(`[content-refresh] ${candidates.length} candidat(s) à rafraîchir : ${lines}`);
  }
  console.log(
    `[content-refresh] scanné=${stale.length} candidats=${candidates.length} (>${olderThanDays}j, max ${maxPerRun})`,
  );

  // Sans mode « mise à jour » : ce worker SIGNALE, il ne mute pas (refreshedCount = 0, anti date-gaming).
  return {
    scannedCount: stale.length,
    flaggedCount: candidates.length,
    refreshedCount: miseAJour?.["mis-a-jour"] ?? 0,
    checkedAt,
    ...(miseAJour ? { miseAJour } : {}),
  };
}

let workerInstance: Worker<RefreshJobData> | null = null;

export function startContentRefreshWorker(): Worker<RefreshJobData> {
  if (!ENABLED_ENV) {
    throw new Error("CONTENT_REFRESH_ENABLED!=true — worker NOT started (env-gated)");
  }
  if (workerInstance) return workerInstance;
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) throw new Error("REDIS_URL not set — content-refresh-worker cannot start");
  workerInstance = new Worker<RefreshJobData>(QUEUE_NAME, runRefreshJob, {
    connection: { url: redisUrl },
    concurrency: 1,
    lockDuration: 1_800_000, // 30 min
  });
  workerInstance.on("failed", (job, err) => {
    console.error(`[content-refresh-worker] job ${job?.id} failed:`, err);
    captureWorkerError("content-refresh", QUEUE_NAME, job, err);
  });
  planifierContentRefresh().catch((err) => {
    console.error("[content-refresh-worker] planification hebdomadaire impossible :", err);
  });
  return workerInstance;
}

export async function stopContentRefreshWorker(): Promise<void> {
  if (workerInstance) {
    await workerInstance.close();
    workerInstance = null;
  }
}

export { runRefreshJob as runContentRefreshJob };
export { QUEUE_NAME as CONTENT_REFRESH_QUEUE_NAME };

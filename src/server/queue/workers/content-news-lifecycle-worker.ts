/**
 * Content Generator — News lifecycle worker (§ 28.1 cycle de vie RSS v1.7).
 *
 * Cron quotidien 05:00 UTC. Pour les contenus type `blog_from_rss` :
 *
 *  - Si publié il y a > 14 jours ET viewCount < seuil → demote tier-2 noindex
 *  - Si publié il y a > 90 jours (peu importe CTR) → archive (status='archived'
 *    sur Article, ContentGenJob conserve l'audit trail)
 *
 * Seuils configurables via ContentGenConfig.key="news_lifecycle".
 */

import { MAX_DEMARRAGES_CRON } from "@/server/queue/lib/max-demarrages-cron";
import { Worker, type Job } from "bullmq";
// Fix 2026-08-15 (D7 audit e2e) — `revalidatePath` de next/cache est un no-op
// SILENCIEUX dans un worker BullMQ (aucun request context) : les pages
// archivées et sitemap-news restaient servis en cache jusqu'à expiration ISR,
// alors que le code « croyait » revalider. Même bug que P1-16 déjà corrigé
// dans content-publish-worker → on passe par le même helper HTTP interne.
import { revalidateContent } from "@/server/content-gen/shared/revalidate-content";
import { captureWorkerError } from "@/server/queue/lib/sentry-worker";
import { prisma } from "@/lib/prisma";
import { readContentGenConfig } from "@/server/actions/content-gen/_settings";
import { enqueueIndexingForTier1 } from "@/server/content-gen/indexing/enqueue";
import { buildArticleUrl } from "@/server/content-gen/indexing/url-builder";
import { isRoutableArticleSlug } from "@/server/content-gen/blog/resolve-article-route";
import { lireQuotaAvantEnvoi } from "@/lib/seo/bing-wmt-submit";
import {
  inscrire,
  lirePurges,
  lireRepere,
  lireSignaux,
  noterPurge,
  placePourRattrapage,
  poserRepere,
} from "@/server/content-gen/indexing/rattrapage-actualites";

const QUEUE_NAME = "content-news-lifecycle";

interface NewsLifecycleSettings {
  readonly demoteAfterDays: number;
  readonly minViewsToKeepTier1: number;
  readonly archiveAfterDays: number;
}

const DEFAULTS: NewsLifecycleSettings = {
  demoteAfterDays: 14,
  minViewsToKeepTier1: 50,
  archiveAfterDays: 90,
};

interface Archivee {
  readonly id: string;
  readonly slug: string;
}

/** Archivages relus en base au plus par passage : cinq jours de panne à 200 par jour. */
const RELECTURE_MAX = 1_000;
/** L'API interne ne purge que 30 adresses par appel chez Cloudflare : 27 pages et les 3 index. */
const PAGES_PAR_PURGE = 27;
const INDEX_A_PURGER = ["/sitemap.xml", "/sitemap-news.xml", "/fr/actualites"];
const DELAI_MISE_EN_FILE_MS = 10_000;

const urlDe = (slug: string): string => buildArticleUrl({ slug, isNews: true });

/** Dernier archivage connu en base : point de départ, pour ne pas re-signaler tout ce qui est déjà archivé. */
async function dernierArchivage(): Promise<Date> {
  const a = await prisma.article.findFirst({
    where: { status: "archived" },
    orderBy: { updatedAt: "desc" },
    select: { updatedAt: true },
  });
  return new Date(a ? a.updatedAt.getTime() + 1 : 0);
}

/**
 * Archivages faits depuis le repère et pas encore inscrits (Redis en panne, processus tué), plus ceux du
 * passage. Rend aussi le nouveau repère.
 */
async function archivagesNonInscrits(
  repere: Date,
  archiveThreshold: Date,
): Promise<{ readonly articles: ReadonlyArray<Archivee>; readonly suite: Date }> {
  const lus = await prisma.article.findMany({
    where: { status: "archived", updatedAt: { gte: repere } },
    orderBy: { updatedAt: "asc" },
    take: RELECTURE_MAX,
    select: {
      id: true,
      updatedAt: true,
      translations: { where: { locale: "fr" }, take: 1, select: { slug: true } },
    },
  });
  const dernier = lus.at(-1);
  if (!dernier) return { articles: [], suite: repere };
  const suivis = new Set(
    (
      await prisma.contentGenJob.findMany({
        where: {
          contentType: "blog_from_rss",
          status: "published",
          completedAt: { lt: archiveThreshold },
          outputBlogPostId: { in: lus.map((a) => a.id) },
        },
        select: { outputBlogPostId: true },
      })
    ).map((j) => j.outputBlogPostId),
  );
  return {
    articles: lus.flatMap((a) => {
      const slug = a.translations[0]?.slug;
      return slug && suivis.has(a.id) ? [{ id: a.id, slug }] : [];
    }),
    suite: new Date(dernier.updatedAt.getTime() + 1),
  };
}

/** Purge les pages archivées, plus celles dont la purge avait échoué. Ne lève pas. */
async function purger(duPassage: ReadonlyArray<Archivee>): Promise<void> {
  const connues = await lirePurges();
  const chemins = [
    ...new Set([
      ...duPassage.map((a) => `/fr/actualites/${a.slug}`),
      ...(connues ? connues.keys() : []),
    ]),
  ];
  for (let i = 0; i < chemins.length; i += PAGES_PAR_PURGE) {
    const lot = chemins.slice(i, i + PAGES_PAR_PURGE);
    const result = await revalidateContent({ paths: [...lot, ...INDEX_A_PURGER] });
    if (!result.ok) {
      console.error(
        `[news-lifecycle] revalidation ISR échouée (${result.reason ?? "unknown"}) : ` +
          `${lot.length} page(s) archivée(s), reprise au prochain passage`,
      );
    }
    await noterPurge(lot, result.ok, connues);
  }
}

/** Met un signalement en file. Faux si la file ne répond pas : inutile d'insister pour les suivants. */
async function mettreEnFile(a: Archivee): Promise<boolean> {
  let minuterie: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      enqueueIndexingForTier1({
        articleId: a.id,
        slug: a.slug,
        isNews: true,
        origin: "cron",
        lifecycleEvent: "delete",
      }).then(() => true),
      new Promise<false>((ok) => {
        minuterie = setTimeout(() => ok(false), DELAI_MISE_EN_FILE_MS);
      }),
    ]);
  } catch (err) {
    console.warn(
      `[news-lifecycle] mise en file du signalement ratée pour l'article ${a.id} :`,
      err instanceof Error ? err.message : String(err),
    );
    return true;
  } finally {
    clearTimeout(minuterie);
  }
}

/** Signale les archivages du passage, puis ce qui n'avait pas réussi, dans la limite du quota Bing. */
async function signaler(duPassage: ReadonlyArray<Archivee>): Promise<void> {
  const nouveaux = new Set(duPassage.map((a) => a.id));
  const anciens = [...((await lireSignaux())?.values() ?? [])].filter((s) => !nouveaux.has(s.id));

  const cleBing = process.env["BING_WMT_API_KEY"]?.trim();
  const siteUrl = process.env["NEXT_PUBLIC_SITE_URL"];
  let place = Number.POSITIVE_INFINITY;
  if (cleBing && siteUrl && anciens.some((s) => s.bing !== null)) {
    const quota = await lireQuotaAvantEnvoi(cleBing, siteUrl);
    place = placePourRattrapage(quota === "refusee" ? null : quota, nouveaux.size);
  }
  const rejoues: Archivee[] = [];
  let enAttente = 0;
  for (const s of anciens) {
    if (s.bing !== null && place <= 0) {
      enAttente += 1;
      // Bing attend son quota ; IndexNow, s'il manque encore, n'a pas à attendre.
      if (s.indexnow === null) continue;
    } else if (s.bing !== null) place -= 1;
    rejoues.push(s);
  }
  if (anciens.length > 0) {
    console.log(
      `[news-lifecycle] rattrapage : ${rejoues.length} signalement(s) rejoué(s), ${enAttente} en attente du quota Bing`,
    );
  }
  for (const a of [...duPassage, ...rejoues]) {
    if (await mettreEnFile(a)) continue;
    console.error("[news-lifecycle] file des signalements muette : reprise au prochain passage");
    return;
  }
}

async function processJob(_job: Job<{ readonly trigger: string }>): Promise<void> {
  // Kill switch hard-gate (P1-7 fix audit opérationnel 2026-05-14).
  // News lifecycle = archive auto > 90j. Sans check kill_switch, l'archive
  // continue même si Will a tout coupé suite à un incident éditorial.
  const killSwitch = await readContentGenConfig<{ active: boolean }>("kill_switch", {
    active: false,
  });
  if (killSwitch.active) {
    console.log("[news-lifecycle-worker] kill switch active, skip tick");
    return;
  }

  const settings = await readContentGenConfig<NewsLifecycleSettings>("news_lifecycle", DEFAULTS);

  const now = Date.now();
  const demoteThreshold = new Date(now - settings.demoteAfterDays * 24 * 60 * 60 * 1000);
  const archiveThreshold = new Date(now - settings.archiveAfterDays * 24 * 60 * 60 * 1000);

  // 1. Archive vieux RSS (> 90j)
  // P1-5 fix audit opérationnel 2026-05-14 : on charge aussi la translation FR
  // pour pouvoir revalidate /fr/actualites/<slug> + sitemap-news. Sans ces
  // revalidations, le cache CDN sert les pages archivées comme tier-2/tier-1
  // jusqu'à expiration TTL CF, et sitemap-news.xml ne se rafraîchit pas.
  const toArchive = await prisma.contentGenJob.findMany({
    where: {
      contentType: "blog_from_rss",
      status: "published",
      completedAt: { lt: archiveThreshold },
    },
    select: {
      id: true,
      outputBlogPostId: true,
    },
    take: 200,
  });

  // Le job garde son statut `published` après l'archivage (trace d'audit) : la même sélection revient donc
  // chaque jour. Sans ce tri, tout article déjà archivé (200 au plus) était réécrit et re-signalé aux
  // moteurs CHAQUE jour, ce qui vidait le quota Bing de 100 adresses par jour (enquête du 25/12/2026).
  const ids = toArchive.flatMap((j) => (j.outputBlogPostId ? [j.outputBlogPostId] : []));
  const dejaArchives = new Set(
    ids.length === 0
      ? []
      : (
          await prisma.article.findMany({
            where: { id: { in: ids }, status: "archived" },
            select: { id: true },
          })
        ).map((a) => a.id),
  );
  // Lu AVANT d'archiver : si le processus est tué ensuite, le passage suivant retrouve ces archivages en base.
  const repere = await lireRepere(dernierArchivage);
  const archivees: Archivee[] = [];
  let archives = 0;

  for (const j of toArchive) {
    if (!j.outputBlogPostId || dejaArchives.has(j.outputBlogPostId)) continue;
    try {
      const article = await prisma.article.update({
        where: { id: j.outputBlogPostId },
        data: {
          status: "archived",
          indexationTier: "tier_3_noindex_nofollow",
        },
        include: { translations: { where: { locale: "fr" }, take: 1, select: { slug: true } } },
      });
      archives += 1;
      const t = article.translations[0];
      if (t) archivees.push({ id: article.id, slug: t.slug });
    } catch (err) {
      // article may have been deleted manually — ignore. Fix 2026-08-15 (D7) :
      // journalisé au minimum (un P2025 en masse = symptôme d'autre chose).
      console.warn(
        `[news-lifecycle] archive update skipped for article ${j.outputBlogPostId}:`,
        err instanceof Error ? err.message : String(err),
      );
    }
  }

  // On inscrit d'abord ce qui reste à faire, puis on le fait : un échec, d'un côté ou de l'autre, est repris au
  // passage suivant (audit du 25/12/2026). La purge passe avant : un moteur qui revient doit lire la page à jour.
  const relus = repere ? await archivagesNonInscrits(repere, archiveThreshold) : null;
  const duPassage = [
    ...new Map([...(relus?.articles ?? []), ...archivees].map((a) => [a.id, a])).values(),
  ];
  const aSignaler = process.env["INDEXNOW_KEY"]
    ? duPassage.filter((a) => isRoutableArticleSlug(a.slug))
    : [];
  const noter = async (): Promise<boolean> =>
    relus !== null &&
    (duPassage.length === 0 ||
      (await inscrire(
        aSignaler.map((a) => ({ ...a, url: urlDe(a.slug) })),
        duPassage.map((a) => `/fr/actualites/${a.slug}`),
      ))) &&
    (relus.suite === repere || (await poserRepere(relus.suite)));

  const inscrits = await noter();
  await purger(duPassage);
  // Rien n'est signalé sans être inscrit : sinon une panne de Redis qui dure ferait repartir la même liste
  // chaque jour. Second essai après la purge, Redis a pu revenir.
  if (inscrits || (await noter())) await signaler(aSignaler);
  else
    console.error("[news-lifecycle] Redis indisponible : signalements repris au prochain passage");

  // 2. Demote sous-perfomants (> 14j et < minViews)
  // V1 : on n'a pas encore le tracking viewCount par Article pour content-gen.
  // Cette étape est un placeholder Sprint 5+ (besoin Plausible API sync).
  // Pour V1 on log uniquement combien d'articles seraient candidats.
  const candidates = await prisma.contentGenJob.count({
    where: {
      contentType: "blog_from_rss",
      status: "published",
      completedAt: { lt: demoteThreshold, gte: archiveThreshold },
    },
  });

  console.log(
    `[news-lifecycle] archived ${archives} (>${settings.archiveAfterDays}j, ${dejaArchives.size} déjà archivés), ${candidates} candidates demote tier-2 (Plausible sync Sprint 5+).`,
  );
}

let workerInstance: Worker | null = null;

export function startNewsLifecycleWorker(): Worker {
  if (workerInstance) return workerInstance;
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) throw new Error("REDIS_URL not set — news-lifecycle cannot start");
  workerInstance = new Worker(QUEUE_NAME, processJob, {
    connection: { url: redisUrl },
    concurrency: 1,
    lockDuration: 120_000,
    // Un job répétable (cron) dont le verrou expire échappe à maxStalledCount et est rejoué
    // sans fin (BullMQ, moveStalledJobsToWait). maxStartedAttempts le fait échouer AVANT
    // d'appeler le traitement après 3 démarrages. File en `attempts: 1` : 3 suffit.
    maxStartedAttempts: MAX_DEMARRAGES_CRON,
  });
  workerInstance.on("failed", (job, err) => {
    console.error(`[news-lifecycle] job ${job?.id} failed:`, err);
    captureWorkerError("news-lifecycle", QUEUE_NAME, job, err);
  });
  return workerInstance;
}

export async function stopNewsLifecycleWorker(): Promise<void> {
  if (workerInstance) {
    await workerInstance.close();
    workerInstance = null;
  }
}

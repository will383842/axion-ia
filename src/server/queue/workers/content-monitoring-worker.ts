/**
 * Content monitoring worker — Méta-cert 2026-05-15 AGENT 19 P1.
 *
 * Câble 3 helpers Telegram ready-to-call déclarés dans
 * `content-gen-alerts.ts` mais jamais invoqués jusqu'ici :
 *
 *  1. `alertQueueStuck(queueName, waitingCount, minutesStuck)` —
 *     inspecte BullMQ `getWaitingCount()` sur les queues critiques et
 *     compare avec la valeur snapshot précédente stockée dans
 *     `ContentGenConfig.queue_stuck_snapshots`. Si même count > 30 min
 *     sans progression → alerte.
 *
 *  2. `alertSoft404Detected(slug, reason)` — link-checker daily-ish (les
 *     hourly runs ne checkent qu'un sample 10 URLs random tier_1 pour ne
 *     pas saturer). HEAD request → soft-404 = 200 avec body anormalement
 *     court (template vide / page de redirection silencieuse).
 *
 *  3. `alertIndexationStagnant` — hebdomadaire (P18), chiffres réels de `GscPageJour`
 *     (voir `monitoring/indexation-stagnante.ts`).
 *
 * Cron pattern : `15 * * * *` (xx:15 every hour), plus `40 8 * * 1` (lundi) réservé à la
 * veille d'indexation (P18). Décalés d'autres crons pour ne pas concentrer la charge.
 *
 * Fail-soft : chaque check est dans son try/catch. Une erreur sur queueStuck
 * n'empêche pas soft404 + anomalies de tourner (la veille d'indexation a son propre passage).
 *
 * Note V1.5 — `alertProviderDown5min/30min` non câblé ici : nécessite un
 * compteur fail-counter dans le call provider lui-même (cost-tracker ou
 * IProvider wrapper), pas un cron périodique. Sprint dédié.
 */

import { plafondArticlesDuJour } from "@/server/content-gen/queue/plafond-articles-jour";
import { lireReportesBudget } from "@/server/content-gen/queue/reportes-budget";
import { MAX_DEMARRAGES_CRON } from "@/server/queue/lib/max-demarrages-cron";
import { type PolitiquesRelecture } from "@/server/content-gen/quality/relecture-obligatoire";
import { Worker, type Job } from "bullmq";
import { captureWorkerError } from "@/server/queue/lib/sentry-worker";
import { prisma } from "@/lib/prisma";
import { whereHorsPorteurs } from "@/server/content-gen/providers/job-porteur";
import { readContentGenConfig } from "@/server/actions/content-gen/_settings";
import {
  CLOSED_WITHOUT_RUNNING_EXCLUSION,
  STUCK_CLOSURE_FAILED_WHERE,
  countConsumedToday,
} from "@/server/content-gen/recovery/backlog-recovery";
import {
  DEFAULT_DAILY_GENERATION_CAP,
  computeCampaignTickBudget,
  msSinceStartOfDay,
  type DailyGenerationCap,
} from "@/server/content-gen/scheduler/anti-burst";
import {
  evaluatePipelineStall,
  evaluateRejectRate,
} from "@/server/content-gen/monitoring/anomaly-rules";
import {
  alertQueueStuck,
  alertSoft404Detected,
  alertIndexationStagnant,
  alertCityEquityImbalance,
} from "@/server/content-gen/shared/content-gen-alerts";
import { verifierCoupeCircuitPorte } from "@/server/content-gen/porte-qualite-coupe-circuit-io";
import { surveillerSauvegardes } from "@/server/backups/surveillance";
import { surveillerReleveNonRanges } from "@/server/email/sonde-releve-non-ranges";
import { ssrfSafeFetch } from "@/lib/ssrf-safe-fetch";
import { redis as sharedRedis } from "@/lib/redis";
import {
  lireClicsGoogleParChemin,
  lireJoursCouvertsGoogle,
} from "@/server/seo-pilotage/lecture-unique/clics-google";
import {
  ANTI_REPETITION_SECONDES,
  detecterIndexationStagnante,
} from "@/server/content-gen/monitoring/indexation-stagnante";

const QUEUE_NAME = "content-monitoring";

/** Déclencheur du passage hebdomadaire réservé à la veille d'indexation (P18). */
export const INDEXATION_HEBDO_TRIGGER = "cron-weekly-indexation";
const INDEXATION_ALERTE_PREFIX = "axion:monitoring:indexation-stagnante:";

/** Queues critiques à monitorer (waiting count stable > 30 min = stuck). */
const MONITORED_QUEUES: ReadonlyArray<string> = [
  "content-gen",
  "content-publish",
  "content-orchestrator",
  "emails",
];

/** Seuil de stagnation queue : > 30 min sans progression. */
const QUEUE_STUCK_MINUTES = 30;

/** Sample size soft-404 par run (HEAD checks). */
const SOFT404_SAMPLE_SIZE = 10;

/** Body length threshold sous lequel on flagge soft-404 (HTML vide / template). */
const SOFT404_BODY_MIN_BYTES = 2000;

interface QueueSnapshot {
  readonly count: number;
  readonly capturedAt: string; // ISO
}

/**
 * Snapshots persistés dans Redis sous `axion:monitoring:queue-snapshot:<queueName>`.
 * TTL 3 h (assez pour traverser 2 cycles cron sans expirer + auto-cleanup).
 * Évite d'écrire dans `ContentGenConfig` qui exige `requireAdmin()` (incompat worker).
 */
const SNAPSHOT_TTL_SECONDS = 3 * 3600;
const SNAPSHOT_KEY_PREFIX = "axion:monitoring:queue-snapshot:";

async function checkQueueStuck(): Promise<void> {
  const Redis = (await import("ioredis")).default;
  const url = process.env.REDIS_URL;
  if (!url) return;
  const redis = new Redis(url, { maxRetriesPerRequest: 1, enableReadyCheck: false });

  try {
    const now = new Date();
    for (const queueName of MONITORED_QUEUES) {
      try {
        // BullMQ stocke les jobs waiting dans la liste `bull:<queue>:wait`.
        const count = await redis.llen(`bull:${queueName}:wait`);
        const snapshotKey = `${SNAPSHOT_KEY_PREFIX}${queueName}`;
        const prevJson = await redis.get(snapshotKey);
        const previous: QueueSnapshot | null = prevJson
          ? (JSON.parse(prevJson) as QueueSnapshot)
          : null;
        if (previous && previous.count === count && count > 0) {
          const previousAt = new Date(previous.capturedAt);
          const minutesStuck = Math.floor((now.getTime() - previousAt.getTime()) / 60_000);
          if (minutesStuck >= QUEUE_STUCK_MINUTES) {
            await alertQueueStuck(queueName, count, minutesStuck);
            // Reset le snapshot pour éviter de spammer une alerte chaque heure.
            const next: QueueSnapshot = { count, capturedAt: now.toISOString() };
            await redis.set(snapshotKey, JSON.stringify(next), "EX", SNAPSHOT_TTL_SECONDS);
            continue;
          }
          // Pas encore stuck — on garde le snapshot d'origine pour suivre la durée.
          continue;
        }
        const next: QueueSnapshot = { count, capturedAt: now.toISOString() };
        await redis.set(snapshotKey, JSON.stringify(next), "EX", SNAPSHOT_TTL_SECONDS);
      } catch (err) {
        console.warn(`[content-monitoring] queueStuck check failed for ${queueName}:`, err);
      }
    }
  } finally {
    redis.disconnect();
  }
}

async function checkSoft404(): Promise<void> {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://axion-ia.com";
  // Article.slug n'existe pas directement — c'est dans `ArticleTranslation`
  // par locale. On lookup les translations FR (canonique) d'Articles tier_1.
  const candidates = await prisma.articleTranslation.findMany({
    where: {
      locale: "fr",
      article: {
        status: "published",
        indexationTier: "tier_1_indexable",
      },
    },
    select: {
      slug: true,
      article: { select: { isNews: true } },
    },
    take: SOFT404_SAMPLE_SIZE * 3, // sample-then-shuffle pour randomness léger
  });
  if (candidates.length === 0) return;

  // Shuffle Fisher-Yates puis prend SOFT404_SAMPLE_SIZE premiers.
  const shuffled = [...candidates];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = shuffled[i];
    const swap = shuffled[j];
    if (tmp && swap) {
      shuffled[i] = swap;
      shuffled[j] = tmp;
    }
  }
  const sample = shuffled.slice(0, SOFT404_SAMPLE_SIZE);

  for (const t of sample) {
    const segment = t.article.isNews ? "actualites" : "blog";
    const url = `${siteUrl}/fr/${segment}/${t.slug}`;
    try {
      const res = await ssrfSafeFetch(url, { signal: AbortSignal.timeout(5000) });
      if (!res.ok) continue; // 4xx/5xx ≠ soft-404, c'est un hard error géré ailleurs
      const text = await res.text();
      if (text.length < SOFT404_BODY_MIN_BYTES) {
        await alertSoft404Detected(t.slug, `body too short (${text.length} bytes)`);
      }
    } catch {
      // fail-soft — timeout, DNS, etc. ne déclenchent pas l'alerte.
    }
  }
}

async function checkIndexationStagnant(): Promise<void> {
  // Réparée par P18 : chiffres réels de `GscPageJour`, anti-répétition Redis de 30 j par slug,
  // silence si la source est indisponible, cron hebdomadaire dédié (cf. indexation-stagnante.ts
  // pour le diagnostic de l'ancienne version). Reste éteinte tant que
  // INDEXATION_STAGNANT_ALERT_ENABLED n'est pas posée à "true" (Coolify) : la mise en service
  // est une décision de Will, après avoir constaté que la collecte P4 remplit `GscPageJour`.
  if (process.env.INDEXATION_STAGNANT_ALERT_ENABLED !== "true") return;

  await detecterIndexationStagnante({
    maintenant: () => new Date(),
    lireArticles: async (publieAvant) => {
      const rows = await prisma.article.findMany({
        where: {
          status: "published",
          indexationTier: "tier_1_indexable",
          publishedAt: { lte: publieAvant },
        },
        select: {
          publishedAt: true,
          isNews: true,
          templateVariant: true,
          translations: { where: { locale: "fr" }, select: { slug: true }, take: 1 },
        },
        orderBy: { publishedAt: "asc" },
      });
      return rows.flatMap((r) => {
        const slug = r.translations[0]?.slug;
        return slug && r.publishedAt
          ? [
              {
                slug,
                isNews: r.isNews,
                templateVariant: r.templateVariant,
                publishedAt: r.publishedAt,
              },
            ]
          : [];
      });
    },
    lireJoursCouverts: async (depuis) => {
      return lireJoursCouvertsGoogle(prisma, { debut: depuis });
    },
    lireMesures: async (chemins, depuis) => {
      const rows = await lireClicsGoogleParChemin(prisma, { debut: depuis, chemins });
      return new Map(rows.map((r) => [r.chemin, { impressions: r.impressions, clics: r.clics }]));
    },
    reserverAlerte: async (slug) =>
      (await sharedRedis.set(
        `${INDEXATION_ALERTE_PREFIX}${slug}`,
        "1",
        "EX",
        ANTI_REPETITION_SECONDES,
        "NX",
      )) === "OK",
    alerter: alertIndexationStagnant,
    signalerSourceInsuffisante: (jours) =>
      console.warn(
        `[content-monitoring] indexationStagnant : GscPageJour couvre ${jours} jour(s) sur 28 — veille muette (robot P4 éteint ou récent ?)`,
      ),
  });
}

/**
 * P0-2 Sprint correctif admin — Reset une alerte résolue (active: false).
 * Appelé quand la condition anormale n'est plus détectée, pour éviter que le
 * bandeau layout reste affiché indéfiniment sur une alerte périmée.
 */
async function resolveAnomaly(key: string): Promise<void> {
  await prisma.contentGenConfig
    .updateMany({
      where: { key },
      data: {
        value: { active: false, resolvedAt: new Date().toISOString() },
        updatedBy: "content-monitoring-worker",
      },
    })
    .catch(() => {});
}

// P0-3 Sprint P5 follow-up — Anomaly detection business (D-P5-7 A5-07).
// 3 checks business lancés toutes les 15 min via cron content-monitoring.
// Fail-soft : erreur Prisma n'interrompt pas les autres checks.
async function checkAnomalies(): Promise<void> {
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000);

  // Check 1 : chute score qualite > 15 pts sur 1h vs heure precedente
  const [recentQ, prevQ] = await Promise.all([
    prisma.contentGenJob
      .aggregate({
        _avg: { qualityScore: true },
        where: { qualityScore: { not: null }, completedAt: { gte: oneHourAgo } },
      })
      .catch(() => ({ _avg: { qualityScore: null } })),
    prisma.contentGenJob
      .aggregate({
        _avg: { qualityScore: true },
        where: { qualityScore: { not: null }, completedAt: { gte: twoHoursAgo, lt: oneHourAgo } },
      })
      .catch(() => ({ _avg: { qualityScore: null } })),
  ]);
  if (recentQ._avg.qualityScore != null && prevQ._avg.qualityScore != null) {
    const drop = prevQ._avg.qualityScore - recentQ._avg.qualityScore;
    if (drop > 15) {
      await prisma.contentGenConfig
        .upsert({
          where: { key: "alert_quality_drop" },
          create: {
            key: "alert_quality_drop",
            value: {
              active: true,
              value: drop,
              detectedAt: new Date().toISOString(),
              message: `Chute qualite : -${drop.toFixed(1)} pts sur 1h`,
            },
            updatedBy: "content-monitoring-worker",
          },
          update: {
            value: {
              active: true,
              value: drop,
              detectedAt: new Date().toISOString(),
              message: `Chute qualite : -${drop.toFixed(1)} pts sur 1h`,
            },
            updatedBy: "content-monitoring-worker",
          },
        })
        .catch(() => {});
      console.warn(`[content-monitoring] ALERT quality_drop=${drop.toFixed(1)}`);
    } else {
      // Condition résolue — désactiver l'alerte si elle était active.
      await resolveAnomaly("alert_quality_drop");
    }
  }

  // Check 2 : taux de rejet > 50 %
  //
  // 🔴 2026-09-01 — CETTE ALARME ÉTAIT DEVENUE MATHÉMATIQUEMENT INATTEIGNABLE.
  //
  // Elle exigeait `totalRecent > 5` sur une fenêtre d'UNE HEURE. Le 2026-08-16,
  // le plafond global est passé à 15 contenus/jour (décision Will) — soit
  // ~0,6 job terminé par heure. Le seuil de 6 par heure ne pouvait donc plus
  // JAMAIS être franchi. Résultat mesuré : du 28/08 au 01/09, **100 % d'échecs
  // pendant quatre jours** (54 jobs, aucun publié) sans une seule alerte.
  //
  // 🔑 Baisser une cadence peut tuer une garde exprimée en volume horaire.
  // Une garde dont le seuil dépend d'un débit doit être relue quand le débit
  // change — sinon elle meurt en silence, et son silence ressemble au calme.
  //
  // Deux règles cumulatives désormais, la première INCHANGÉE pour ne rien
  // régresser sur les cadences hautes :
  //   A. pic court  — > 5 jobs terminés sur 1 h et > 50 % d'échecs ;
  //   B. taux soutenu — ≥ 5 jobs terminés sur 24 h et > 50 % d'échecs.
  // À 15/jour, B se déclenche après ~5 échecs, soit quelques heures.
  const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
  //
  // 2026-09-02 — les jobs CLOS SANS AVOIR TOURNÉ ne sont ni des rejets ni des
  // terminaisons : `closeStuckJob` pose `completedAt` et un statut terminal,
  // exactement comme une vraie fin de job. Le 02/09 à 02:15, l'alarme lisait
  // « 27/50 (54 %) sur 24 h » : 21 des 27 « rejets » étaient les clôtures du
  // balayage de la veille, 14 des 50 « terminés » des annulations pour sujet
  // périmé. Aucun appel provider derrière. `CLOSED_WITHOUT_RUNNING_EXCLUSION`
  // est la même clause que celle du budget du jour — une seule définition.
  const [totalRecent, failedRecent, totalDay, failedDay] = await Promise.all([
    prisma.contentGenJob
      .count({ where: { completedAt: { gte: oneHourAgo }, ...CLOSED_WITHOUT_RUNNING_EXCLUSION } })
      .catch(() => 0),
    prisma.contentGenJob
      .count({
        where: {
          status: "failed",
          completedAt: { gte: oneHourAgo },
          NOT: STUCK_CLOSURE_FAILED_WHERE,
        },
      })
      .catch(() => 0),
    prisma.contentGenJob
      .count({
        where: { completedAt: { gte: twentyFourHoursAgo }, ...CLOSED_WITHOUT_RUNNING_EXCLUSION },
      })
      .catch(() => 0),
    prisma.contentGenJob
      .count({
        where: {
          status: "failed",
          completedAt: { gte: twentyFourHoursAgo },
          NOT: STUCK_CLOSURE_FAILED_WHERE,
        },
      })
      .catch(() => 0),
  ]);
  const rejet = evaluateRejectRate({ totalRecent, failedRecent, totalDay, failedDay });
  if (rejet) {
    const { failed, total, fenetre, pct } = rejet;
    await prisma.contentGenConfig
      .upsert({
        where: { key: "alert_reject_spike" },
        create: {
          key: "alert_reject_spike",
          value: {
            active: true,
            value: pct,
            detectedAt: new Date().toISOString(),
            message: `Taux de rejet : ${failed}/${total} (${pct} %) sur ${fenetre}`,
          },
          updatedBy: "content-monitoring-worker",
        },
        update: {
          value: {
            active: true,
            value: pct,
            detectedAt: new Date().toISOString(),
            message: `Taux de rejet : ${failed}/${total} (${pct} %) sur ${fenetre}`,
          },
          updatedBy: "content-monitoring-worker",
        },
      })
      .catch(() => {});
    console.warn(
      `[content-monitoring] ALERT reject_spike=${failed}/${total} sur ${fenetre} (${pct} %)`,
    );
  } else {
    // Condition résolue — désactiver l'alerte si elle était active.
    await resolveAnomaly("alert_reject_spike");
  }

  // Check 3 : la chaîne de production tourne-t-elle À VIDE ?
  //
  // 🔴 2026-09-01 — CETTE VEILLE MESURAIT LE PRODUCTEUR, PAS LE PRODUIT.
  //
  // Elle ne regardait que les jobs CRÉÉS depuis 4 h. Or l'orchestrateur créait
  // fidèlement ses 15 jobs par jour pendant que le solde OpenAI était à zéro :
  // `recentJobs > 0`, donc « rien à signaler ». Du 28/08 au 01/09, quatre jours
  // sans un seul article publié, et l'alarme affichait `active: false` —
  // résolue à midi le jour même du constat.
  //
  // 🔑 Une veille qui compte ce qu'on LANCE ne voit jamais mourir ce qu'on
  // PRODUIT. Une machine en panne qui continue d'avaler des pièces lui paraît
  // en bonne santé.
  //
  // Deux règles désormais, la première INCHANGÉE :
  //   A. plus rien n'est LANCÉ depuis 4 h → l'orchestrateur est mort ;
  //   B. ≥ 5 jobs lancés sur 24 h et AUCUN n'a rien produit → la chaîne tourne
  //      à vide. Le plancher de 5 évite d'alarmer un système simplement au
  //      repos ou fraîchement démarré : on n'alerte que si l'on a demandé du
  //      travail et que rien n'en est sorti.
  //
  // « Produire » = atteindre un état où le contenu EXISTE (`published`,
  // `approved`, `needs_review`). `failed` n'en fait évidemment pas partie, et
  // `quality_improving` non plus : y rester 24 h est aussi une panne.
  //
  // 2026-09-02 — la règle A ne vaut que si l'orchestrateur AVAIT du budget.
  // La rafale RSS de minuit consomme 5 des 15 contenus du jour, et le lissage
  // horaire n'en rouvre pas avant 08:00 : à 04:00, « rien lancé depuis 4 h »
  // était vrai ET parfaitement sain. On mesure la place restante maintenant
  // ET il y a une heure : l'alarme ne part que si le budget était ouvert
  // depuis au moins une heure (quatre ticks) sans qu'un lancement ait eu lieu.
  const startOfDayUtc = new Date();
  startOfDayUtc.setUTCHours(0, 0, 0, 0);
  const [dailyCap, consumed, reportes] = await Promise.all([
    readContentGenConfig<DailyGenerationCap>("daily_generation_cap", DEFAULT_DAILY_GENERATION_CAP),
    countConsumedToday(startOfDayUtc).catch(() => null),
    // Même déduction que l'orchestrateur : des places prises par les reportés ne sont pas une panne.
    lireReportesBudget(startOfDayUtc),
  ]);
  // C2 (2026-11) : même plafond que l'orchestrateur (3/jour tant que la relecture est obligatoire).
  const politiquesRelecture = await readContentGenConfig<PolitiquesRelecture>("policies", {});
  const capPerDay = plafondArticlesDuJour(dailyCap, politiquesRelecture);
  const roomAt = (msSince: number) =>
    computeCampaignTickBudget({
      dailyTarget: capPerDay,
      createdToday: (consumed?.consumedToday ?? 0) + reportes.total,
      msSinceStartOfDay: msSince,
      antiBurstEnabled: true,
    });
  const budgetRoom =
    consumed === null
      ? 1 // comptage indisponible : on garde l'ancien comportement, l'alarme peut partir
      : Math.min(roomAt(msSinceStartOfDay()), roomAt(msSinceStartOfDay() - 60 * 60 * 1000));

  const fourHoursAgo = new Date(Date.now() - 4 * 60 * 60 * 1000);
  const [runningCampaigns, recentJobs, createdDay, productiveDay] = await Promise.all([
    prisma.coverageCampaign.count({ where: { status: "running" } }).catch(() => 0),
    prisma.contentGenJob
      .count({ where: { createdAt: { gte: fourHoursAgo }, ...whereHorsPorteurs } })
      .catch(() => 0),
    prisma.contentGenJob
      .count({ where: { createdAt: { gte: twentyFourHoursAgo }, ...whereHorsPorteurs } })
      .catch(() => 0),
    prisma.contentGenJob
      .count({
        where: {
          status: { in: ["published", "approved", "needs_review"] },
          completedAt: { gte: twentyFourHoursAgo },
        },
      })
      .catch(() => 0),
  ]);
  const stall = evaluatePipelineStall({
    runningCampaigns,
    recentJobs,
    createdDay,
    productiveDay,
    budgetRoom,
  });
  const rienDeLance = stall === "rien_lance";
  /**
   * Le texte affiché dans le bandeau rouge de `/content-gen`. Il disait
   * « Pipeline bloque : 1 campagne(s) running, 0 job cree depuis 4h » —
   * deux accents manquants, deux mots anglais et un pluriel entre
   * parenthèses, à l'endroit précis où l'on annonce à l'exploitant que sa
   * chaîne de production est à l'arrêt.
   *
   * ⚠️ Le texte d'une alerte est FIGÉ à sa création : cette correction ne
   * change QUE les alertes émises à partir de maintenant. Celle qui est
   * affichée aujourd'hui gardera son ancien libellé jusqu'à sa résolution.
   */
  const messagePipelineBloque = (campagnes: number): string => {
    const enCours = campagnes > 1 ? `${campagnes} campagnes en cours` : "1 campagne en cours";
    return rienDeLance
      ? `Chaîne de production à l'arrêt : ${enCours}, aucune génération lancée depuis 4 h.`
      : `Chaîne de production à vide : ${enCours}, ${createdDay} générations lancées sur 24 h et aucun contenu produit.`;
  };

  if (stall) {
    await prisma.contentGenConfig
      .upsert({
        where: { key: "alert_pipeline_stall" },
        create: {
          key: "alert_pipeline_stall",
          value: {
            active: true,
            runningCampaigns,
            detectedAt: new Date().toISOString(),
            message: messagePipelineBloque(runningCampaigns),
          },
          updatedBy: "content-monitoring-worker",
        },
        update: {
          value: {
            active: true,
            runningCampaigns,
            detectedAt: new Date().toISOString(),
            message: messagePipelineBloque(runningCampaigns),
          },
          updatedBy: "content-monitoring-worker",
        },
      })
      .catch(() => {});
    console.warn(
      `[content-monitoring] ALERT pipeline_stall campaigns=${runningCampaigns} ` +
        `lances4h=${recentJobs} lances24h=${createdDay} produits24h=${productiveDay}`,
    );
  } else {
    // Condition résolue — désactiver l'alerte si elle était active.
    await resolveAnomaly("alert_pipeline_stall");
  }
}

/**
 * Détecte les campagnes ville running depuis ≥7j avec >30% des villes sans
 * aucun contenu généré — signe d'un déséquilibre géographique (Tier 1 saturé,
 * Tier 3/4 ignorés). Alerte Telegram + upsert ContentGenConfig pour bandeau admin.
 */
async function checkCityEquity(): Promise<void> {
  const sevenDaysAgo = new Date(Date.now() - 7 * 86_400_000);
  const runningCampaigns = await prisma.coverageCampaign
    .findMany({
      where: { status: "running", startedAt: { lte: sevenDaysAgo }, scope: "ville" },
      select: { id: true, name: true, anchorVilleSlugs: true },
    })
    .catch(() => []);

  for (const campaign of runningCampaigns) {
    if (campaign.anchorVilleSlugs.length === 0) continue;

    const jobsByCity = await prisma.contentGenJob
      .groupBy({
        by: ["anchorVilleSlug"],
        where: {
          campaignId: campaign.id,
          anchorVilleSlug: { in: campaign.anchorVilleSlugs },
          status: { not: "cancelled" },
        },
        _count: { _all: true },
      })
      .catch(() => []);

    const covered = new Set(
      jobsByCity.filter((j) => j.anchorVilleSlug !== null).map((j) => j.anchorVilleSlug!),
    );
    const zeroCitiesCount = campaign.anchorVilleSlugs.filter((s) => !covered.has(s)).length;
    const ratio = zeroCitiesCount / campaign.anchorVilleSlugs.length;

    if (ratio > 0.3 && zeroCitiesCount >= 3) {
      await prisma.contentGenConfig
        .upsert({
          where: { key: "alert_city_equity" },
          create: {
            key: "alert_city_equity",
            value: {
              active: true,
              campaignId: campaign.id,
              campaignName: campaign.name,
              zeroCitiesCount,
              totalCities: campaign.anchorVilleSlugs.length,
              detectedAt: new Date().toISOString(),
              message: `Déséquilibre villes : ${zeroCitiesCount}/${campaign.anchorVilleSlugs.length} villes sans contenu`,
            },
            updatedBy: "content-monitoring-worker",
          },
          update: {
            value: {
              active: true,
              campaignId: campaign.id,
              campaignName: campaign.name,
              zeroCitiesCount,
              totalCities: campaign.anchorVilleSlugs.length,
              detectedAt: new Date().toISOString(),
              message: `Déséquilibre villes : ${zeroCitiesCount}/${campaign.anchorVilleSlugs.length} villes sans contenu`,
            },
            updatedBy: "content-monitoring-worker",
          },
        })
        .catch(() => {});
      void alertCityEquityImbalance(
        campaign.id,
        campaign.name,
        zeroCitiesCount,
        campaign.anchorVilleSlugs.length,
      ).catch(() => undefined);
      console.warn(
        `[content-monitoring] ALERT city_equity campaign=${campaign.id} zero=${zeroCitiesCount}/${campaign.anchorVilleSlugs.length}`,
      );
    } else {
      await resolveAnomaly("alert_city_equity");
    }
  }
}

/**
 * F6 complément (Fix 2026-08-15, audit e2e) — le bandeau « coût 80/100 % »
 * (`cost_cap_80_active`) est écrit `active:true` par le cost-tracker mais
 * n'était JAMAIS repassé à false : alerte périmée affichée indéfiniment dans
 * les layouts admin → accoutumance. Le reset mensuel l'éteint désormais
 * (cf. `resetMonthlyCostCounters`), et ce check couvre l'autre cas : un admin
 * qui relève le cap (ou remet le compteur) en cours de mois. Si la dépense du
 * provider concerné est repassée sous 80 % du cap, on résout l'alerte via le
 * même `resolveAnomaly` que les autres bandeaux.
 */
async function checkCostCapBannerStale(): Promise<void> {
  const row = await prisma.contentGenConfig
    .findUnique({ where: { key: "cost_cap_80_active" } })
    .catch(() => null);
  const value = row?.value as { active?: boolean; provider?: string } | null;
  if (value?.active !== true || !value.provider) return;

  const config = await prisma.providerConfig
    .findUnique({
      where: { provider: value.provider as never },
      select: { monthlyCapUsd: true, currentMonthSpentUsd: true },
    })
    .catch(() => null);
  if (!config) return;

  const cap = Number(config.monthlyCapUsd);
  const spent = Number(config.currentMonthSpentUsd);
  // Condition disparue (cap relevé, compteur remis à 0) → bandeau résolu.
  if (cap <= 0 || spent < cap * 0.8) {
    await resolveAnomaly("cost_cap_80_active");
    console.log(
      `[content-monitoring] cost_cap_80_active résolu (provider=${value.provider}, spent=${spent.toFixed(2)}/${cap.toFixed(2)})`,
    );
  }
}

async function processJob(job: Job<{ readonly trigger: string }>): Promise<void> {
  // Checks en parallèle (Promise.allSettled : un fail n'en bloque pas d'autres).
  //
  // Fix 2026-08-15 (audit e2e, F4) — les résultats étaient IGNORÉS : un check
  // qui rejetait disparaissait sans log ni Sentry, et le handler `failed` du
  // worker ne se déclenchait jamais (allSettled ne rejette pas). Le moniteur ne
  // se surveillait donc pas lui-même. On garde l'isolation (un check en échec
  // ne fait PAS échouer le tick — les autres checks ont tourné), mais chaque
  // rejet est désormais journalisé ET remonté à Sentry pour rougir quelque part.
  // P18 : la veille d'indexation a son cron hebdomadaire ; le tick horaire ne la lance plus.
  const checks: ReadonlyArray<readonly [string, Promise<void>]> =
    job.data?.trigger === INDEXATION_HEBDO_TRIGGER
      ? [
          ["indexationStagnant", checkIndexationStagnant()],
          // Q13 : les cohortes sont hebdomadaires ; le coupe-circuit se vérifie au
          // même rythme. Éteint tant que CONTENT_PORTE_QUALITE n'est pas « true ».
          ["coupeCircuitPorte", verifierCoupeCircuitPorte().then(() => undefined)],
        ]
      : [
          ["queueStuck", checkQueueStuck()],
          ["soft404", checkSoft404()],
          ["anomalies", checkAnomalies()],
          ["cityEquity", checkCityEquity()],
          ["costCapBannerStale", checkCostCapBannerStale()],
          ["sauvegardesArretees", surveillerSauvegardes()],
          ["releveEmailsArrete", surveillerReleveNonRanges()],
        ];
  const results = await Promise.allSettled(checks.map(([, p]) => p));
  results.forEach((result, i) => {
    if (result.status !== "rejected") return;
    const checkName = checks[i]?.[0] ?? `check#${i}`;
    const cause = result.reason instanceof Error ? result.reason : new Error(String(result.reason));
    // Le nom du check est préfixé dans le message (et non dans le workerName,
    // typé union `WorkerName`) — il entre ainsi dans le fingerprint Sentry, qui
    // groupe par les 100 premiers caractères du message.
    const err = new Error(`check ${checkName} failed: ${cause.message}`, { cause });
    console.error(`[content-monitoring] check ${checkName} FAILED:`, cause);
    captureWorkerError("content-monitoring", QUEUE_NAME, job, err);
  });
}

let workerInstance: Worker | null = null;

export function startContentMonitoringWorker(): Worker {
  if (workerInstance) return workerInstance;
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) throw new Error("REDIS_URL not set — content-monitoring-worker cannot start");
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
    console.error(`[content-monitoring-worker] job ${job?.id} failed:`, err);
    captureWorkerError("content-monitoring", QUEUE_NAME, job, err);
  });
  return workerInstance;
}

export async function stopContentMonitoringWorker(): Promise<void> {
  if (workerInstance) {
    await workerInstance.close();
    workerInstance = null;
  }
}

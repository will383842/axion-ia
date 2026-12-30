/**
 * Dépôt — ports réels (Prisma). Aucune migration : `ContentGenJob`, `ReviewQueue` et
 * `ContentQualityVerdict` existants. Aucun appel payant, aucune file BullMQ.
 */

import { Queue } from "bullmq";
import { prisma } from "@/lib/prisma";
import { reglageConsoleAllume } from "../chaine/branchement/execution-io";
import {
  NOM_TACHE_RELECTURE,
  idTacheRelecture,
  replierEnRelectureHumaine,
} from "../chaine/branchement/repli-depot-io";
import { chaineDoitTraiterDepot } from "../chaine/branchement/selection";
import { CONTENT_GEN_JOB_OPTIONS } from "../queue/job-options";
import { readContentGenConfigDirect } from "@/server/content-gen/config-store";
import { checkDedup, checkOutlineDedup } from "../quality/dedup-guard";
import { checkDoctrine, financementPublicAutoriseAujourdhui } from "../quality/doctrine-check";
import { CLE_CONFIG_PORTE } from "../porte-qualite/observation";
import { chargeUtilePlan365 } from "../plan-365/plan-365";
import { secteurDuSujet } from "../plan-365/rubrique";
import { lireAutresPages } from "../plan-365/controle-doublon-io";
import { selectHeroImage } from "../images/select-hero-image";
import { altHeroFrancais, altImageDeHero } from "../images/alt-hero-francais";
import { altImageDescriptif } from "../chaine/branchement/alt-image-io";
import { decisionFactCheckClaude } from "../fact-check/fact-check-claude";
import { MARQUEUR_FACT_CHECK_CLAUDE } from "../fact-check/fact-check-claude-drapeau";
import { CLE_AFFIRMATIONS_VERIFIEES } from "../fact-check/couverture-faits";
import { logStep } from "../shared/generation-log";
import { CREATEUR_DEPOT, type PortsDepot } from "./depot";
import {
  DELAI_VERIFICATION_EN_COURS_MS,
  texteAVerifier,
  type PortsVerification,
} from "./verification";
import type { PortsReparation } from "./reparation";
import { verificationEnCours, type PortsRemplacement } from "./remplacement";

/**
 * Émission de la tâche `chaine-relecture` (lot L6b). La file reçoit UNIQUEMENT l'identifiant du job :
 * un worker qui ne connaîtrait pas ce nom échouerait tout de suite, sans toucher au texte déposé.
 * Un `jobId` BullMQ fixe rend l'émission idempotente. Redis absent ou en panne : `false`.
 */
export async function emettreChaineRelecture(
  contentGenJobId: string,
  env: Readonly<Record<string, string | undefined>> = process.env,
): Promise<boolean> {
  const url = env["REDIS_URL"];
  if (!url) return false;
  const queue = new Queue("content-gen", {
    connection: { url },
    defaultJobOptions: CONTENT_GEN_JOB_OPTIONS,
  });
  try {
    await queue.add(
      NOM_TACHE_RELECTURE,
      { contentGenJobId },
      { jobId: idTacheRelecture(contentGenJobId) },
    );
    return true;
  } catch {
    return false;
  } finally {
    await queue.close().catch(() => undefined);
  }
}

const estContrainteUnique = (e: unknown): boolean =>
  typeof e === "object" && e !== null && (e as { code?: unknown }).code === "P2002";

export function creerPortsDepot(): PortsDepot {
  return {
    env: process.env,
    maintenant: () => new Date(),
    jobExistant: async (cle) =>
      prisma.contentGenJob.findUnique({
        where: { idempotencyKey: cle },
        select: { id: true, status: true },
      }),
    articlesPublies: async () => {
      const lignes = await prisma.articleTranslation.findMany({
        where: { locale: "fr", article: { status: "published" } },
        select: { title: true, slug: true },
      });
      return lignes.map((l) => ({ titre: l.title, slug: l.slug }));
    },
    autresPages: lireAutresPages,
    doublonJobs: async (titre, motCle, excludeJobId) => {
      const r = await checkDedup({
        title: titre,
        primaryKeyword: motCle,
        ...(excludeJobId ? { excludeJobId } : {}),
      });
      return { passed: r.passed, ...(r.reason ? { reason: r.reason } : {}) };
    },
    structure: async (bodyHtml) => {
      const r = await checkOutlineDedup({ bodyHtml });
      return {
        tropProche: r.verdict === "duplicate_template",
        simhash: r.outlineSimhash ?? null,
        verdict: r.verdict,
        articleProcheId: r.matchedArticleId ?? null,
      };
    },
    poserCouverture: async (cle, { motCle, contentType, titre }) => {
      try {
        const job = await prisma.contentGenJob.findUnique({
          where: { idempotencyKey: cle },
          select: { id: true },
        });
        if (!job) return null;
        // Même sélection que la génération (Unsplash, gratuit ; jamais d'image générée).
        const hero = await selectHeroImage({
          jobId: job.id,
          contentType,
          primaryKeyword: motCle,
        });
        if (!hero) return null;
        // Lot 10D : alt descriptif en français ; repli sur l'alt du fournisseur, jamais bloquant.
        const altReformule = await altImageDescriptif({
          altActuel: altHeroFrancais(hero.alt, {
            primaryKeyword: motCle,
            ...(titre ? { titre } : {}),
          }),
          ...(titre ? { titre } : {}),
          jobId: job.id,
          contentType,
        });
        const altHero = altImageDeHero(hero, altReformule, titre || motCle);
        await fusionnerSortie(job.id, (sortie) => ({
          ...sortie,
          heroImageAssetId: hero.assetId,
          heroImageFilePath: hero.url,
          heroImageAlt: altHero,
          heroImageSource: hero.source,
          heroImagePhotographerName: hero.photographerName,
          heroImagePhotographerUrl: hero.photographerUrl,
        }));
        return { source: hero.source };
      } catch {
        return null;
      }
    },
    // Après la couverture (qui réécrit `outputJsonRaw`) : jamais deux écrivains en même temps.
    finaliser: async (cle) => {
      const job = await prisma.contentGenJob.findUnique({
        where: { idempotencyKey: cle },
        select: { id: true, status: true },
      });
      if (!job || job.status !== "running_qa") return;
      if (!(await emettreChaineRelecture(job.id))) {
        await replierEnRelectureHumaine(job.id, "chaine_emission_impossible");
      }
    },
    declarerIntention: async (cle, motCle) => {
      const job = await prisma.contentGenJob.findUnique({
        where: { idempotencyKey: cle },
        select: { id: true },
      });
      if (!job) return "job introuvable";
      const { declarerIntentionReelle, libelleDeclaration } =
        await import("../porte-qualite-contexte-reel-io");
      return libelleDeclaration(await declarerIntentionReelle(job.id, motCle));
    },
    corpusPublie: async () => {
      const rows = await prisma.article.findMany({
        where: {
          status: "published",
          indexationTier: { in: ["tier_1_indexable", "tier_2_noindex_follow"] },
        },
        orderBy: { publishedAt: "desc" },
        take: 200,
        include: {
          translations: {
            where: { locale: "fr" },
            select: { slug: true, bodyText: true, body: true },
            take: 1,
          },
        },
      });
      const corpus = new Map<string, string>();
      for (const row of rows) {
        const tr = row.translations[0];
        if (!tr) continue;
        const texte =
          tr.bodyText ??
          tr.body
            .replace(/<[^>]+>/g, " ")
            .replace(/\s+/g, " ")
            .trim();
        if (texte.length > 100) corpus.set(tr.slug, texte);
      }
      return corpus;
    },
    doctrine: (texte) => checkDoctrine(texte),
    configPorte: () => readContentGenConfigDirect<unknown>(CLE_CONFIG_PORTE, {}),
    financementPublicAutorise: financementPublicAutoriseAujourdhui,
    creer: async (d) => {
      const c = chargeUtilePlan365(d.sujet);
      const maintenant = new Date();
      // Chaîne allumée (interrupteurs, six rôles et réglage console) : le job naît `running_qa`, SANS
      // fiche de relecture (ni approuvable ni publiable pendant la relecture) ; la tâche suit.
      // Éteinte : exactement le comportement d'avant (`needs_review` + fiche en attente).
      const parChaine = chaineDoitTraiterDepot(process.env) && (await reglageConsoleAllume());
      let jobId: string;
      try {
        // Job et fiche de relecture ensemble : jamais l'un sans l'autre.
        jobId = await prisma.$transaction(async (tx) => {
          const job = await tx.contentGenJob.create({
            data: {
              idempotencyKey: d.cle,
              contentType: c.contentType,
              status: parChaine ? "running_qa" : "needs_review",
              priority: 4,
              inputPayload: c.inputPayload as never,
              targetLocale: "fr",
              targetSearchIntent: c.targetSearchIntent,
              targetAudienceSize: c.targetAudienceSize,
              primaryProvider: "anthropic",
              modelUsed: CREATEUR_DEPOT,
              startedAt: maintenant,
              completedAt: maintenant,
              durationMs: 0,
              qualityScore: d.scores.quality,
              seoScore: d.scores.seo,
              readabilityScore: d.scores.readability,
              doctrineCheckPassed: d.scores.doctrinePassee,
              costUsd: 0,
              outputJsonRaw: d.sortie as never,
              createdBy: CREATEUR_DEPOT,
              ...secteurDuSujet(d.sujet),
            },
            select: { id: true },
          });
          if (!parChaine)
            await tx.reviewQueue.create({ data: { jobId: job.id, status: "pending" } });
          return job.id;
        });
      } catch (e) {
        if (estContrainteUnique(e)) return "deja_present";
        throw e;
      }
      if (d.verdictPorte) {
        // Verdict de la porte : consigné après coup, jamais bloquant (table absente = ignorée).
        const v = d.verdictPorte;
        await prisma.contentQualityVerdict
          .create({
            data: {
              jobId,
              contentKind: v.contentKind,
              versionPorte: v.versionPorte,
              mode: v.mode,
              verdict: v.verdict,
              note: v.note,
              criteres: v.criteres as never,
              seuilsFiges: v.seuilsFiges as never,
            },
          })
          .catch(() => undefined);
      }
      return "cree";
    },
  };
}

/** Lecture-modification-écriture de `outputJsonRaw` dans une transaction (jamais d'écrasement aveugle). */
async function fusionnerSortie(
  jobId: string,
  f: (sortie: Record<string, unknown>) => Record<string, unknown>,
): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    // Même verrou que le remplacement de texte : lecture-modification-écriture sans écrasement.
    await tx.$queryRaw`SELECT id FROM "content_gen_jobs" WHERE id = ${jobId} FOR UPDATE`;
    const job = await tx.contentGenJob.findUnique({
      where: { id: jobId },
      select: { outputJsonRaw: true },
    });
    const sortie = job?.outputJsonRaw;
    if (!sortie || typeof sortie !== "object" || Array.isArray(sortie)) return false;
    await tx.contentGenJob.update({
      where: { id: jobId },
      data: { outputJsonRaw: f(sortie as Record<string, unknown>) as never },
    });
    return true;
  });
}

const CLES_VERDICT = [
  "sourcesFactCheck",
  "coutFactCheckUsd",
  "barrieresRelecture",
  MARQUEUR_FACT_CHECK_CLAUDE,
  CLE_AFFIRMATIONS_VERIFIEES,
  "verificationDepot",
] as const;

export function creerPortsVerification(): PortsVerification {
  return {
    env: process.env,
    maintenant: () => new Date(),
    chargerJob: async (cle) => {
      const job = await prisma.contentGenJob.findUnique({
        where: { idempotencyKey: cle },
        select: {
          id: true,
          status: true,
          createdBy: true,
          contentType: true,
          outputJsonRaw: true,
        },
      });
      if (!job) return null;
      const article = await prisma.article.findFirst({
        where: { generatedByJobId: job.id },
        select: { id: true },
      });
      const o = job.outputJsonRaw;
      return {
        id: job.id,
        status: job.status,
        createdBy: job.createdBy,
        contentType: job.contentType,
        sortie:
          o && typeof o === "object" && !Array.isArray(o) ? (o as Record<string, unknown>) : null,
        articleExiste: article !== null,
      };
    },
    marquerDebut: async (jobId, debutLe, texte) => {
      let pris = true;
      const ok = await fusionnerSortie(jobId, (sortie) => {
        // Le texte a été remplacé depuis la lecture : ce qu'on vérifierait n'est plus le texte du job.
        if (texte !== undefined && texteAVerifier(sortie) !== texte) {
          pris = false;
          return sortie;
        }
        const v = sortie.verificationDepot as { debutLe?: unknown; finLe?: unknown } | undefined;
        if (v && typeof v.debutLe === "string" && !v.finLe) {
          const age = Date.parse(debutLe) - Date.parse(v.debutLe);
          if (Number.isFinite(age) && age < DELAI_VERIFICATION_EN_COURS_MS) {
            pris = false;
            return sortie;
          }
        }
        return { ...sortie, verificationDepot: { debutLe } };
      });
      return ok && pris;
    },
    verifier: (args) => decisionFactCheckClaude(args),
    enregistrer: async (jobId, fusion, texteVerifie) => {
      await fusionnerSortie(jobId, (sortie) => {
        // Texte remplacé pendant l'appel : le verdict portait sur l'ancien, jamais posé sur le nouveau.
        if (texteVerifie !== undefined && texteAVerifier(sortie) !== texteVerifie) return sortie;
        const frais: Record<string, unknown> = { ...sortie };
        for (const k of CLES_VERDICT) delete frais[k];
        for (const k of CLES_VERDICT) if (k in fusion.sortie) frais[k] = fusion.sortie[k];
        return frais;
      });
      if (fusion.coutUsd > 0) {
        await prisma.contentGenJob.update({
          where: { id: jobId },
          data: { costUsd: { increment: fusion.coutUsd } },
        });
      }
      await prisma.reviewQueue
        .updateMany({
          where: { jobId, status: "pending" },
          data: {
            reviewNotes:
              `[vérification des faits] ${fusion.passe ? "aboutie" : "avec réserve"} : ${fusion.resume}`.slice(
                0,
                1000,
              ),
          },
        })
        .catch(() => undefined);
      await logStep(jobId, "validation", `Fact-check par Claude (dépôt) : ${fusion.resume}`, {
        depot: true,
        cout_usd: fusion.coutUsd,
        passe: fusion.passe,
      });
    },
  };
}

/** Accès base de la réparation d'un job déjà déposé (B07 + B05). */
export function creerPortsReparation(): PortsReparation {
  return {
    chargerJob: creerPortsVerification().chargerJob,
    poserApports: async (jobId, apports) => {
      await fusionnerSortie(jobId, (sortie) => ({
        ...sortie,
        apportsMarques: apports.map((a) => ({ type: a.type, html: a.html })),
      }));
    },
    declarer: async (jobId, motCle, ecrire) => {
      const { declarerIntention } = await import("../porte-qualite/declarer-intention");
      const { libelleDeclaration, portsDeclarationReels } =
        await import("../porte-qualite-contexte-reel-io");
      const reels = portsDeclarationReels();
      // Essai à blanc : mêmes lectures, aucune écriture.
      const ports = ecrire
        ? reels
        : {
            ...reels,
            creer: async () => "cree" as const,
            reserverSiLibre: async () => true,
          };
      return libelleDeclaration(await declarerIntention(ports, { jobId, motCle }));
    },
  };
}

/** Accès base du remplacement de texte d'un job déjà déposé (contrôles gratuits + écriture). */
export function creerPortsRemplacement(): PortsRemplacement {
  const {
    creer: _creer,
    jobExistant: _jobExistant,
    poserCouverture: _couverture,
    finaliser: _finaliser,
    declarerIntention: _intention,
    ...controles
  } = creerPortsDepot();
  void [_creer, _jobExistant, _couverture, _finaliser, _intention];
  return {
    ...controles,
    chargerJob: creerPortsVerification().chargerJob,
    declarer: creerPortsReparation().declarer,
    ficheEnAttente: async (jobId) =>
      (await prisma.reviewQueue.count({ where: { jobId, status: "pending" } })) > 0,
    appliquer: async (jobId, d) => {
      const maintenant = new Date();
      const r = await prisma.$transaction(async (tx) => {
        // Verrou de ligne : un `--verifier` ou une couverture concurrents attendent la fin de
        // l'écriture. Une vérification qui avait lu l'ancien texte le reconnaît (`marquerDebut` et
        // `enregistrer` comparent le texte) et ne pose aucune preuve sur le nouveau.
        await tx.$queryRaw`SELECT id FROM "content_gen_jobs" WHERE id = ${jobId} FOR UPDATE`;
        // Tout est relu DANS la transaction : un état qui a bougé depuis le contrôle = rien d'écrit.
        const job = await tx.contentGenJob.findUnique({
          where: { id: jobId },
          select: { status: true, createdBy: true, outputJsonRaw: true },
        });
        const o = job?.outputJsonRaw;
        if (
          !job ||
          job.createdBy !== CREATEUR_DEPOT ||
          job.status !== "needs_review" ||
          !o ||
          typeof o !== "object" ||
          Array.isArray(o)
        )
          return "etat_change" as const;
        const sortie = o as Record<string, unknown>;
        if (verificationEnCours(sortie, maintenant)) return "etat_change" as const;
        if ((await tx.article.count({ where: { generatedByJobId: jobId } })) > 0)
          return "etat_change" as const;
        const fiche = await tx.reviewQueue.updateMany({
          where: { jobId, status: "pending" },
          data: { reviewNotes: d.note.slice(0, 1000) },
        });
        if (fiche.count === 0) return "etat_change" as const;
        // Ni statut, ni file, ni coût : le texte et ses scores seulement.
        await tx.contentGenJob.update({
          where: { id: jobId },
          data: {
            outputJsonRaw: d.fusionner(sortie) as never,
            qualityScore: d.scores.quality,
            seoScore: d.scores.seo,
            readabilityScore: d.scores.readability,
            doctrineCheckPassed: d.scores.doctrinePassee,
          },
        });
        return "ecrit" as const;
      });
      if (r === "ecrit" && d.verdictPorte) {
        // Nouveau verdict de la porte (mode ombre) : l'ancien reste au registre. Jamais bloquant.
        const v = d.verdictPorte;
        await prisma.contentQualityVerdict
          .create({
            data: {
              jobId,
              contentKind: v.contentKind,
              versionPorte: v.versionPorte,
              mode: v.mode,
              verdict: v.verdict,
              note: v.note,
              criteres: v.criteres as never,
              seuilsFiges: v.seuilsFiges as never,
            },
          })
          .catch(() => undefined);
      }
      return r;
    },
  };
}

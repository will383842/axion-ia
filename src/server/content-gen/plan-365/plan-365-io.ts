/**
 * Plan 365 — ports réels (Prisma + file content-gen). docs/contenu/PROD-365-BRANCHEMENT.md § 4.3.
 * Aucune migration : `ContentGenJob` et `ContentGenConfig` existants.
 */

import { noteEstUnRetrait } from "../publication/retrait-marque";
import { HORS_ATTENTE_SANS_TEXTE } from "../queue/budget-article-motif";
import type { Queue } from "bullmq";
import { prisma } from "@/lib/prisma";
import { requeueContentGenJob } from "../recovery/backlog-recovery";
import { lirePlafondsBlogExistants } from "../providers/blog-claude-plafonds";
import { typeClaudeAutorise } from "../providers/types-claude";
import { alertPlan365Reportes } from "../shared/content-gen-alerts";
import {
  chargeUtilePlan365,
  cleIdempotencePlan365,
  CLE_VERROU_JOUR_PLAN_365,
  debutJourParis,
  debutMoisParisPlan365,
  FILE_RELECTURE_FENETRE_JOURS,
  PREFIXE_CLE_PLAN_365,
  plan365Allume,
  SUJETS_PLAN_PAR_JOUR,
  type PortsPlan365,
  type RefusPreControle,
} from "./plan-365";
import {
  CLE_ALERTE_PLAN_365,
  CLE_REMISES_PLAN_365,
  type BudgetCout,
  type JobPlanVue,
} from "./reprise";
import { readContentGenConfigDirect } from "../config-store";
import {
  CLE_PLAN_2027_REGLAGES,
  lireReglagesPlan2027,
  type ReglagesPlan2027,
} from "./reglages-console";
import {
  capaciteVoieApiPlan365,
  fileRelectureMaxReglee,
  compterReportesVoieApiPlan365,
  noterJobReprisPlan365,
  placesPrisesHorsPlanAujourdhui,
} from "./capacite-voie-api-io";
import { enregistrerDerniereIssuePlan365 } from "./derniere-issue-io";
import { lireArticlesPublies, lireAutresPages, lireContenusEnFile } from "./controle-doublon-io";
import { enrichirPagesCitees } from "./pages-citees-io";
import { suffixePage } from "../quality/garde-doublon-sujet";
import { lireJoursDeplacesBase } from "./jours-deplaces-io";
import type { SujetPlan365 } from "./types";
import { ErreurSujetIsole } from "./erreur-sujet";
import { secteurDuSujet } from "./rubrique";
import { leverBudget, signalerBudget } from "../alertes-budget";

export async function prendreVerrouJourPlan365(
  jour: string,
  maxParJour: number = SUJETS_PLAN_PAR_JOUR,
): Promise<boolean> {
  // Création si absente (valeur vide). Deux workers au premier allumage : l'un perd la course
  // sur la clé unique (P2002), ce qui est sans gravité — on continue vers le compare-and-set (D4).
  try {
    await prisma.contentGenConfig.upsert({
      where: { key: CLE_VERROU_JOUR_PLAN_365 },
      create: { key: CLE_VERROU_JOUR_PLAN_365, value: { jour: "", n: 0 }, updatedBy: "plan-365" },
      update: {},
    });
  } catch (e) {
    if (!estContrainteUnique(e)) throw e;
  }
  // Compteur atomique, en SQL, en UNE instruction (le verrou de ligne sérialise deux ticks
  // simultanés : le second relit la valeur déjà incrémentée). Une place est prise si le jour
  // diffère (compteur remis à 1) ou si le compteur du jour est sous le maximum. `IS DISTINCT
  // FROM` traite aussi une valeur sans clé `jour` (D3). Ancien format `{jour}` sans `n` :
  // compté pour 1 place déjà prise (l'ancien verrou n'en laissait qu'une).
  const lignes = await prisma.$executeRaw`
    UPDATE content_gen_config
       SET value = jsonb_build_object(
             'jour', ${jour}::text,
             'n', CASE WHEN (value->>'jour') IS NOT DISTINCT FROM ${jour}::text
                       THEN COALESCE((value->>'n')::int, 1) + 1 ELSE 1 END),
           "updatedBy" = 'plan-365',
           "updatedAt" = now()
     WHERE key = ${CLE_VERROU_JOUR_PLAN_365}
       AND ((value->>'jour') IS DISTINCT FROM ${jour}::text
            OR COALESCE((value->>'n')::int, 1) < ${maxParJour}::int)`;
  return lignes === 1;
}

/** Rend UNE place du jour (jamais sous zéro, jamais pour un autre jour que `jour`). */
export async function rendreVerrouJourPlan365(jour: string): Promise<void> {
  await prisma.$executeRaw`
    UPDATE content_gen_config
       SET value = jsonb_build_object(
             'jour', ${jour}::text,
             'n', GREATEST(COALESCE((value->>'n')::int, 1) - 1, 0)),
           "updatedBy" = 'plan-365',
           "updatedAt" = now()
     WHERE key = ${CLE_VERROU_JOUR_PLAN_365}
       AND (value->>'jour') = ${jour}::text`;
}

function nombre(v: unknown): number {
  if (typeof v === "number") return v;
  if (v && typeof v === "object" && "toNumber" in v) {
    return (v as { toNumber: () => number }).toNumber();
  }
  return Number.NaN;
}

async function sommeAnthropicUsd(depuis: Date, contenuSeulement: boolean): Promise<number> {
  const lignes = contenuSeulement
    ? await prisma.$queryRaw<Array<{ total: number | string | null }>>`
        SELECT COALESCE(SUM("costUsd"), 0)::float8 AS total FROM cost_ledger
         WHERE provider::text = 'anthropic' AND "timestamp" >= ${depuis}
           AND "jobId" IN (SELECT id FROM content_gen_jobs)`
    : await prisma.$queryRaw<Array<{ total: number | string | null }>>`
        SELECT COALESCE(SUM("costUsd"), 0)::float8 AS total FROM cost_ledger
         WHERE provider::text = 'anthropic' AND "timestamp" >= ${depuis}`;
  return Number(lignes[0]?.total ?? Number.NaN);
}

/**
 * Reste à dépenser aujourd'hui et ce mois (le plus strict des plafonds du chemin Claude, réserve
 * Qualiopi déduite). `non_applicable` quand le texte ne passe pas par Claude (les plafonds de ce
 * chemin ne s'appliquent pas) ; `null` quand un plafond est absent ou la base illisible : le
 * sujet est alors REPORTÉ, jamais enfilé à l'aveugle.
 */
export async function lireBudgetPlan365(
  maintenant: Date = new Date(),
): Promise<BudgetCout | "non_applicable" | null> {
  if (process.env["CONTENT_GEN_BLOG_CLAUDE"] !== "true" || !typeClaudeAutorise("blog_from_title")) {
    return "non_applicable";
  }
  return lireRestesClaude(maintenant);
}

/** Restes des plafonds du chemin Claude, sans regarder l'interrupteur. `null` = absent ou illisible. */
export async function lireRestesClaude(maintenant: Date): Promise<BudgetCout | null> {
  try {
    const ligne = await prisma.providerConfig.findUnique({
      where: { provider: "anthropic" },
      select: { enabled: true, monthlyCapUsd: true, extraConfig: true },
    });
    if (!ligne?.enabled) return null;
    const p = lirePlafondsBlogExistants(ligne.extraConfig);
    const globalMois = nombre(ligne.monthlyCapUsd);
    if (p.jour === null || p.mois === null || p.reserve === null || !Number.isFinite(globalMois)) {
      return null;
    }
    const [jour, moisContenu, moisTout] = await Promise.all([
      sommeAnthropicUsd(debutJourParis(maintenant), true),
      sommeAnthropicUsd(debutMoisParisPlan365(maintenant), true),
      sommeAnthropicUsd(debutMoisParisPlan365(maintenant), false),
    ]);
    return {
      resteJourUsd: p.jour - jour,
      resteMoisUsd: Math.min(p.mois - moisContenu, globalMois - p.reserve - moisTout),
    };
  } catch {
    return null;
  }
}

const cleRemises = CLE_REMISES_PLAN_365;

function lireIdsConfig(valeur: unknown): ReadonlySet<string> {
  const ids =
    valeur && typeof valeur === "object" && !Array.isArray(valeur)
      ? (valeur as { ids?: unknown }).ids
      : null;
  return new Set(Array.isArray(ids) ? ids.filter((x): x is string => typeof x === "string") : []);
}

function estContrainteUnique(e: unknown): boolean {
  return typeof e === "object" && e !== null && (e as { code?: unknown }).code === "P2002";
}

/** Réglages de la console : lecture directe, l'erreur remonte (le tick reste alors éteint). */
export async function lireReglagesPlan2027Io(): Promise<ReglagesPlan2027> {
  return lireReglagesPlan2027(
    await readContentGenConfigDirect<unknown>(CLE_PLAN_2027_REGLAGES, null),
  );
}

/**
 * Le plan est-il allumé pour publier seul ? Variable d'environnement ET interrupteur de la
 * console. Lecture en échec = NON (échec fermé).
 */
export async function planAllumePourPublicationIo(
  env: Readonly<Record<string, string | undefined>> = process.env,
  lire: () => Promise<ReglagesPlan2027> = lireReglagesPlan2027Io,
): Promise<boolean> {
  if (!plan365Allume(env)) return false;
  try {
    return (await lire()).allume === true;
  } catch {
    return false;
  }
}

export function creerPortsPlan365(queue: Queue | null): PortsPlan365 {
  return {
    env: process.env,
    maintenant: () => new Date(),
    // L2 : seuls les contenus RÉCENTS du plan comptent ; un refus ancien ne gèle plus le plan.
    compterEnAttenteRelecture: () =>
      prisma.contentGenJob.count({
        where: {
          status: "needs_review",
          ...HORS_ATTENTE_SANS_TEXTE,
          idempotencyKey: { startsWith: PREFIXE_CLE_PLAN_365 },
          createdAt: { gte: new Date(Date.now() - FILE_RELECTURE_FENETRE_JOURS * 86_400_000) },
        },
      }),
    compterFileRelectureTotale: () =>
      prisma.contentGenJob.count({
        where: { status: "needs_review", ...HORS_ATTENTE_SANS_TEXTE },
      }),
    compterPlanCreesDepuis: (debut) =>
      prisma.contentGenJob.count({
        where: {
          idempotencyKey: { startsWith: PREFIXE_CLE_PLAN_365 },
          createdAt: { gte: debut },
          status: { not: "cancelled" },
        },
      }),
    identifiantsDejaEnfiles: async () => {
      const lignes = await prisma.contentGenJob.findMany({
        where: { idempotencyKey: { startsWith: PREFIXE_CLE_PLAN_365 } },
        select: { idempotencyKey: true },
      });
      return new Set(lignes.map((l) => l.idempotencyKey.slice(PREFIXE_CLE_PLAN_365.length)));
    },
    volumesMotsCles: async () => {
      try {
        const { lireCarte } = await import("@/server/seo-pilotage/volumes-mots-cles/stockage");
        const carte = await lireCarte(prisma, true);
        const m = new Map<string, number>();
        for (const [cle, e] of Object.entries(carte)) {
          if (typeof e?.v === "number") m.set(cle, e.v);
        }
        return m;
      } catch {
        console.error("[plan365] volumes des mots-clés indisponibles");
        return new Map<string, number>();
      }
    },
    prendreVerrouJour: prendreVerrouJourPlan365,
    rendreVerrouJour: rendreVerrouJourPlan365,
    jobsPlanTermines: async () => {
      const lignes = await prisma.contentGenJob.findMany({
        where: {
          idempotencyKey: { startsWith: PREFIXE_CLE_PLAN_365 },
          status: { in: ["failed", "cancelled"] },
        },
        select: {
          id: true,
          idempotencyKey: true,
          status: true,
          errorMessage: true,
          retryCount: true,
          reviewQueue: { select: { reviewNotes: true } },
        },
      });
      return enrichirPagesCitees(
        lignes.map((l): JobPlanVue => ({
          id: l.id,
          idSujet: l.idempotencyKey.slice(PREFIXE_CLE_PLAN_365.length),
          status: l.status,
          errorMessage: l.errorMessage,
          retryCount: l.retryCount,
          ...(noteEstUnRetrait(l.reviewQueue?.reviewNotes) ? { retire: true } : {}),
        })),
      );
    },
    reprendreJob: async (job: JobPlanVue) => {
      if (!queue) throw new Error("plan365 : file content-gen indisponible (Redis)");
      const ligne = await prisma.contentGenJob.findUnique({
        where: { id: job.id },
        select: {
          id: true,
          contentType: true,
          targetSearchIntent: true,
          inputPayload: true,
          retryCount: true,
          status: true,
          outputJsonRaw: true,
        },
      });
      if (!ligne) return false;
      let repris: boolean;
      try {
        repris = await requeueContentGenJob(queue, {
          ...ligne,
          targetSearchIntent: String(ligne.targetSearchIntent),
        });
      } catch (e) {
        // Échec du seul job : la ligne n'a pas bougé ET la file répond. Sinon (ligne déjà passée à
        // `queued`, file en panne), l'erreur arrête le tick : continuer remettrait d'autres lignes.
        const [relue, fileRepond] = await Promise.all([
          prisma.contentGenJob
            .findUnique({ where: { id: ligne.id }, select: { status: true } })
            .catch(() => null),
          queue.getJob(`gen-${ligne.id}`).then(
            () => true,
            () => false,
          ),
        ]);
        if (fileRepond && relue?.status === ligne.status)
          throw new ErreurSujetIsole(job.idSujet, e);
        throw e;
      }
      if (repris) await noterJobReprisPlan365(ligne.id);
      return repris;
    },
    remisEnJeu: async () => {
      const l = await prisma.contentGenConfig.findUnique({
        where: { key: cleRemises },
        select: { value: true },
      });
      return lireIdsConfig(l?.value);
    },
    budget: () => lireBudgetPlan365(),
    // C33 — l'alerte ne décide jamais : le tick l'appelle sous .catch.
    signalerBudget: (b) => signalerBudget(b).then(() => undefined),
    leverBudget: async () => {
      await leverBudget("jour_generateur");
      await leverBudget("blog_mois");
      await leverBudget("registre_depenses");
    },
    capaciteVoieApi: () => capaciteVoieApiPlan365(),
    fileRelectureMax: () => fileRelectureMaxReglee(),
    compterReportesVoieApi: compterReportesVoieApiPlan365,
    placesPrisesHorsPlanAujourdhui: (debutJour) => placesPrisesHorsPlanAujourdhui(debutJour),
    enregistrerIssue: enregistrerDerniereIssuePlan365,
    derniereSignatureAlerte: async () => {
      const l = await prisma.contentGenConfig.findUnique({
        where: { key: CLE_ALERTE_PLAN_365 },
        select: { value: true },
      });
      const v = l?.value as { signature?: unknown } | null | undefined;
      return typeof v?.signature === "string" ? v.signature : null;
    },
    alerter: async (signature, resume, jour) => {
      await alertPlan365Reportes(resume, jour);
      await prisma.contentGenConfig.upsert({
        where: { key: CLE_ALERTE_PLAN_365 },
        create: { key: CLE_ALERTE_PLAN_365, value: { signature }, updatedBy: "plan-365" },
        update: { value: { signature }, updatedBy: "plan-365" },
      });
    },
    reglagesConsole: lireReglagesPlan2027Io,
    joursDeplaces: lireJoursDeplacesBase,
    articlesPublies: lireArticlesPublies,
    autresPages: lireAutresPages,
    contenusEnFile: () => lireContenusEnFile({}),
    ecarter: async (s: SujetPlan365, refus: RefusPreControle) => {
      const c = chargeUtilePlan365(s);
      const repere = "page" in refus && refus.page ? suffixePage(refus.page) : "";
      try {
        await prisma.contentGenJob.create({
          data: {
            idempotencyKey: cleIdempotencePlan365(s.id),
            contentType: c.contentType,
            status: "cancelled",
            priority: 4,
            inputPayload: c.inputPayload as never,
            targetLocale: "fr",
            targetSearchIntent: c.targetSearchIntent,
            targetAudienceSize: c.targetAudienceSize,
            primaryProvider: "openai",
            fallbackProvider: "anthropic",
            errorMessage:
              `plan365_${refus.code}: ${refus.detail}`.slice(0, 500 - repere.length) + repere,
            createdBy: "plan-365",
            ...secteurDuSujet(s),
          },
        });
      } catch (e) {
        if (!estContrainteUnique(e)) throw e;
      }
    },
    enfiler: async (s: SujetPlan365) => {
      if (!queue) throw new Error("plan365 : file content-gen indisponible (Redis)");
      const c = chargeUtilePlan365(s);
      let id: string;
      try {
        const cree = await prisma.contentGenJob.create({
          data: {
            idempotencyKey: cleIdempotencePlan365(s.id),
            contentType: c.contentType,
            status: "queued",
            priority: 4,
            inputPayload: c.inputPayload as never,
            targetLocale: "fr",
            targetSearchIntent: c.targetSearchIntent,
            targetAudienceSize: c.targetAudienceSize,
            primaryProvider: "openai",
            fallbackProvider: "anthropic",
            createdBy: "plan-365",
            ...secteurDuSujet(s),
          },
          select: { id: true },
        });
        id = cree.id;
      } catch (e) {
        if (estContrainteUnique(e)) return "deja_present";
        throw new ErreurSujetIsole(s.id, e); // rien n'est écrit : le tick peut passer au suivant
      }
      await queue.add(
        "generate",
        {
          contentGenJobId: id,
          contentType: c.contentType,
          targetSearchIntent: c.targetSearchIntent,
          inputPayload: c.inputPayload,
        },
        { jobId: `gen-${id}` },
      );
      return "enfile";
    },
    // eslint-disable-next-line no-console
    journal: (evenement, detail) => console.log(`[plan365] ${evenement}`, JSON.stringify(detail)),
  };
}

/**
 * Plan 365 — lecture et remise en jeu pour la console (Prisma). Aucune migration : `ContentGenJob`
 * et `ContentGenConfig` existants. Appelé par les Server Actions (qui font `requireAdmin`).
 */

import { MESSAGE_RETIRE, noteEstUnRetrait } from "../publication/retrait-marque";
import { prisma } from "@/lib/prisma";
import { PLAN_COMPLET } from "./plan-complet";
import { lirePlanEffectif } from "./jours-deplaces-io";
import { enrichirPagesCitees } from "./pages-citees-io";
import { cadencePlan365, PREFIXE_CLE_PLAN_365 } from "./plan-365";
import {
  CLE_INSTANTANE_DRAPEAUX_PLAN_2027,
  envAvecInstantane,
  lireInstantane,
} from "./instantane-drapeaux";
import { CLE_PLAN_2027_REGLAGES, lireReglagesPlan2027, parJourEffectif } from "./reglages-console";
import {
  CLE_REMISES_PLAN_365,
  diagnostiquerJobPlan,
  PREFIXE_REMISE_EN_JEU,
  type JobPlanVue,
} from "./reprise";
import { construireVuePlan365, type VuePlan365 } from "./vue-console";

const cle = CLE_REMISES_PLAN_365;

export async function lireVuePlan365(maintenant: Date = new Date()): Promise<VuePlan365> {
  const [lignes, config] = await Promise.all([
    prisma.contentGenJob.findMany({
      where: { idempotencyKey: { startsWith: PREFIXE_CLE_PLAN_365 } },
      select: {
        id: true,
        idempotencyKey: true,
        status: true,
        errorMessage: true,
        retryCount: true,
        reviewQueue: { select: { reviewNotes: true } },
      },
    }),
    prisma.contentGenConfig.findUnique({
      where: { key: cle },
      select: { value: true },
    }),
  ]);
  const ids = (config?.value as { ids?: unknown } | null | undefined)?.ids;
  const jobs: JobPlanVue[] = await enrichirPagesCitees(
    lignes
      .filter((l) => l.status === "failed" || l.status === "cancelled")
      // Retiré « pour de bon » : plus dans les sujets bloqués (le sujet reste « déjà enfilé »).
      .filter((l) => !noteEstUnRetrait(l.reviewQueue?.reviewNotes))
      .map((l) => ({
        id: l.id,
        idSujet: l.idempotencyKey.slice(PREFIXE_CLE_PLAN_365.length),
        status: l.status,
        errorMessage: l.errorMessage,
        retryCount: l.retryCount,
      })),
  );
  const reportesVoieApi: JobPlanVue[] = lignes
    .filter((l) => l.status === "queued" && (l.errorMessage ?? "").startsWith("chaine_reportee"))
    .map((l) => ({
      id: l.id,
      idSujet: l.idempotencyKey.slice(PREFIXE_CLE_PLAN_365.length),
      status: l.status,
      errorMessage: l.errorMessage,
      retryCount: l.retryCount,
    }));
  return construireVuePlan365({
    plan: await lirePlanEffectif(),
    jobs,
    reportesVoieApi,
    dejaEnfiles: new Set(lignes.map((l) => l.idempotencyKey.slice(PREFIXE_CLE_PLAN_365.length))),
    remisEnJeu: new Set(
      Array.isArray(ids) ? ids.filter((x): x is string => typeof x === "string") : [],
    ),
    maintenant,
  });
}

export type ResultatRemise =
  { readonly ok: true } | { readonly ok: false; readonly raison: string };

/**
 * Remet en jeu un job `failed`/`cancelled` du plan : compteur d'essais à zéro, marqueur écrit.
 * La reprise automatique le reprend au prochain tick, sur une place du jour (jamais de rafale).
 */
export async function remettreJobEnJeu(jobId: string): Promise<ResultatRemise> {
  const job = await prisma.contentGenJob.findUnique({
    where: { id: jobId },
    select: {
      id: true,
      idempotencyKey: true,
      status: true,
      errorMessage: true,
      reviewQueue: { select: { reviewNotes: true } },
    },
  });
  if (!job || !job.idempotencyKey.startsWith(PREFIXE_CLE_PLAN_365)) {
    return { ok: false, raison: "Ce n'est pas un job du plan 365" };
  }
  if (noteEstUnRetrait(job.reviewQueue?.reviewNotes)) {
    return { ok: false, raison: MESSAGE_RETIRE };
  }
  if (job.status !== "failed" && job.status !== "cancelled") {
    return { ok: false, raison: `Le job est « ${job.status} » : rien à remettre en jeu` };
  }
  // Un abandon de la chaîne est terminal : la remise en jeu reprendrait la chaîne, qui relirait
  // son issue déjà écrite (`deja_traite`), annulerait de nouveau le job et brûlerait une place
  // du jour, en boucle. Le sujet se retitre ou s'écarte dans le plan.
  const diagnostic = diagnostiquerJobPlan({
    id: job.id,
    idSujet: job.idempotencyKey.slice(PREFIXE_CLE_PLAN_365.length),
    status: job.status,
    errorMessage: job.errorMessage,
    retryCount: 0,
  });
  if (diagnostic.categorie === "abandon_chaine") {
    return {
      ok: false,
      raison:
        "La chaîne a abandonné ce contenu : il ne se remet pas en jeu (à retitrer ou écarter)",
    };
  }
  const ancien = (job.errorMessage ?? "").replace(PREFIXE_REMISE_EN_JEU, "");
  // Garde l'état de départ : si un tick a déjà repris ce job, le statut a changé et rien n'est écrit.
  const r = await prisma.contentGenJob.updateMany({
    where: { id: job.id, status: job.status },
    data: {
      status: "failed",
      retryCount: 0,
      errorMessage: `${PREFIXE_REMISE_EN_JEU}${ancien}`.slice(0, 500),
    },
  });
  return r.count === 1 ? { ok: true } : { ok: false, raison: "Le job a changé entre-temps" };
}

/** Remet en jeu un sujet au titre daté périmé : il redevient dû (titre inchangé, à la charge de la personne). */
export async function remettrePerimeEnJeu(idSujet: string): Promise<ResultatRemise> {
  if (!PLAN_COMPLET.some((s) => s.id === idSujet)) return { ok: false, raison: "Sujet inconnu" };
  const l = await prisma.contentGenConfig.findUnique({
    where: { key: cle },
    select: { value: true },
  });
  const ids = (l?.value as { ids?: unknown } | null | undefined)?.ids;
  const actuels = Array.isArray(ids) ? ids.filter((x): x is string => typeof x === "string") : [];
  if (actuels.includes(idSujet)) return { ok: true };
  const value = { ids: [...actuels, idSujet] };
  await prisma.contentGenConfig.upsert({
    where: { key: cle },
    create: { key: cle, value, updatedBy: "console" },
    update: { value, updatedBy: "console" },
  });
  return { ok: true };
}

/**
 * Nombre de sujets par jour RÉELLEMENT appliqué (réglage de la console, sinon cadence du worker lue
 * dans son instantané, sinon 5), pour la phrase de l'écran. Jamais un « 5 » écrit en dur.
 */
export async function lireParJourPlan365(maintenant: Date = new Date()): Promise<number> {
  const [reglages, instantane] = await Promise.all([
    prisma.contentGenConfig.findUnique({
      where: { key: CLE_PLAN_2027_REGLAGES },
      select: { value: true },
    }),
    prisma.contentGenConfig.findUnique({
      where: { key: CLE_INSTANTANE_DRAPEAUX_PLAN_2027 },
      select: { value: true },
    }),
  ]);
  const env = envAvecInstantane({}, lireInstantane(instantane?.value ?? null, maintenant));
  return parJourEffectif(
    lireReglagesPlan2027(reglages?.value ?? null),
    cadencePlan365(env).parJour,
  );
}

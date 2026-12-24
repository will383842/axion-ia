/**
 * Formateurs indépendants — l'indemnité d'annulation, lue et ÉCRITE sur
 * décision de l'administrateur (lot D, M11).
 *
 * Le moteur des missions ne décide jamais seul : lettre signée
 * (`MOTIF_FERMEE_LETTRE_SIGNEE`) ou annulation peut-être à moins de 72 heures
 * (`MOTIF_INDEMNITE_A_DECIDER`), il prévient. C'est ici que
 * la décision humaine — instant de l'annulation, annulation par Axion — devient
 * une ligne `indemnite_annulation`, par LA fonction existante
 * (`ecrireIndemniteAnnulation` : une ligne par formateur et session, relevé du
 * mois de l'annulation, échéance à 30 jours), sous les verrous de rémunération
 * (période puis formateur). Idempotent : un rejeu rend « déjà écrite ».
 */

import { prisma } from "@/lib/prisma";
import type { TvaRegimeHonoraires } from "@/server/qualiopi/remuneration/calcul";
import {
  DELAIS_TRANSACTION_SOUS_VERROU_REMUNERATION,
  prendreVerrousRemuneration,
} from "@/server/qualiopi/remuneration/verrou-remuneration";

import { MOTIF_FERMEE_LETTRE_SIGNEE, MOTIF_INDEMNITE_A_DECIDER } from "../moteur-mission";
import { ecrireIndemniteAnnulation, type IssueIndemnite } from "./corrections-mission";
import { apercuIndemniteAnnulation, type ApercuIndemnite } from "./indemnite-annulation-decision";
import {
  contresignaturesDeLaMission,
  journeesDeLaMission,
  type MissionIndemnisable,
} from "./indemnite-peut-etre-due";
import { instantAnnulation } from "./instant-annulation";

/** Les marqueurs du moteur qui attendent une décision. */
const EN_ATTENTE = () => [MOTIF_FERMEE_LETTRE_SIGNEE, MOTIF_INDEMNITE_A_DECIDER];

export interface DecisionIndemnite {
  readonly missionId: string;
  readonly annuleeA: Date;
  readonly parAxion: boolean;
  /**
   * Le HT que l'administrateur a vu à l'aperçu, à CET instant et avec CETTE case.
   * Différent du HT recalculé au clic : rien n'est écrit (« aperçu périmé »).
   */
  readonly montantVuHtCents?: number;
}

export type IssueDecisionIndemnite =
  | {
      readonly issue:
        | "refusee"
        | "non_due"
        | "apercu_perime"
        | "instant_anterieur_signature"
        /** Tarif ou régime de TVA non figé : rien ne se calcule ici. */
        | "a_la_main";
    }
  | {
      readonly issue: IssueIndemnite;
      readonly montantHtCents: number;
      readonly totalTtcCents: number;
    };

const SELECT_MISSION = {
  id: true,
  trainerId: true,
  sessionId: true,
  tarifHtCents: true,
  regimeTvaFige: true,
  lettreBlocageMotif: true,
  session: {
    select: {
      dateDebut: true,
      sessionFormateurs: { select: { trainerId: true } },
      jours: { select: { date: true, heureDebut: true, heureFin: true, trainerId: true } },
      // Chantier C4 (défaut 2) : une demi-journée signée n'est jamais « annulée ».
      emargementContresignatures: {
        where: { revokedAt: null },
        select: { trainerId: true, date: true, demiJournee: true },
      },
    },
  },
} as const;

type MissionLue = MissionIndemnisable & {
  id: string;
  tarifHtCents: number | null;
  regimeTvaFige: string | null;
  lettreBlocageMotif: string | null;
};

/**
 * L'aperçu d'une décision, ou `null` si la mission n'attend pas de décision.
 * Une mission ne se ferme ainsi qu'après un accord (une lettre n'existe qu'après
 * « J'accepte » ou un accord hors outil) : `accepteeAvant` est donc acquis.
 */
async function apercuDe(m: MissionLue | null, d: Omit<DecisionIndemnite, "missionId">) {
  if (
    m === null ||
    !EN_ATTENTE().includes(m.lettreBlocageMotif ?? "") ||
    m.tarifHtCents === null ||
    m.regimeTvaFige === null
  ) {
    return null;
  }
  const regimeTva = m.regimeTvaFige as TvaRegimeHonoraires;
  const apercu: ApercuIndemnite = apercuIndemniteAnnulation({
    annuleeA: d.annuleeA,
    journeesPrevues: await journeesDeLaMission(m),
    tarifJourneeHtCents: m.tarifHtCents,
    accepteeAvant: true,
    parAxion: d.parAxion,
    regimeTva,
    contresignatures: contresignaturesDeLaMission(m),
  });
  return { apercu, regimeTva };
}

/** L'aperçu affiché avant la décision (lecture seule). */
export async function apercuDecisionIndemnite(
  d: DecisionIndemnite,
): Promise<ApercuIndemnite | null> {
  const m = (await prisma.missionFormateur.findUnique({
    where: { id: d.missionId },
    select: SELECT_MISSION,
  })) as MissionLue | null;
  return (await apercuDe(m, d))?.apercu ?? null;
}

export async function ecrireIndemniteDecidee(
  d: DecisionIndemnite,
): Promise<IssueDecisionIndemnite> {
  const m = (await prisma.missionFormateur.findUnique({
    where: { id: d.missionId },
    select: SELECT_MISSION,
  })) as MissionLue | null;
  if (
    m !== null &&
    EN_ATTENTE().includes(m.lettreBlocageMotif ?? "") &&
    (m.tarifHtCents === null || m.regimeTvaFige === null)
  ) {
    return { issue: "a_la_main" };
  }
  const lu = await apercuDe(m, d);
  if (lu === null) return { issue: "refusee" };
  const { apercu, regimeTva } = lu;
  // Chantier C4 (défaut 2) : l'instant saisi précède une demi-journée signée.
  if (apercu.refus !== null) return { issue: "instant_anterieur_signature" };
  const htRecalcule = apercu.indemnite.due ? apercu.totaux.totalHtCents : 0;
  if (d.montantVuHtCents !== undefined && d.montantVuHtCents !== htRecalcule) {
    return { issue: "apercu_perime" };
  }
  if (!apercu.indemnite.due || apercu.indemnite.montantHtCents <= 0) return { issue: "non_due" };
  const [annee, mois] = apercu.indemnite.jourAnnulation.split("-").map(Number) as [number, number];
  const issue = await prisma.$transaction(async (tx) => {
    await prendreVerrousRemuneration(tx, {
      periodes: [{ year: annee, month: mois }],
      trainerIds: [m!.trainerId],
    });
    // Relus SOUS le verrou : une autre décision a pu passer depuis l'aperçu.
    const relue = await tx.missionFormateur.findUnique({
      where: { id: m!.id },
      select: { lettreBlocageMotif: true },
    });
    if (!EN_ATTENTE().includes(relue?.lettreBlocageMotif ?? "")) return "refusee" as const;
    const ligne = await tx.trainerFeeLine.findFirst({
      where: {
        trainerId: m!.trainerId,
        sessionId: m!.sessionId,
        objet: "indemnite_annulation",
        statut: { not: "annule" },
      },
      select: { id: true },
    });
    if (ligne !== null) return "deja_ecrite" as const;
    return ecrireIndemniteAnnulation(tx, {
      trainerId: m!.trainerId,
      sessionId: m!.sessionId,
      indemnite: apercu.indemnite,
      regimeTva,
      tarifJourneeHtCents: m!.tarifHtCents!,
      maintenant: new Date(),
    });
  }, DELAIS_TRANSACTION_SOUS_VERROU_REMUNERATION);
  if (issue === "refusee") return { issue };
  return {
    issue,
    montantHtCents: apercu.totaux.totalHtCents,
    totalTtcCents: apercu.totaux.totalTtcCents,
  };
}

/** Une mission qui attend la décision d'indemnité, pour l'écran « Missions ». */
export interface MissionAIndemniser {
  readonly missionId: string;
  readonly sessionId: string;
  readonly numero: string;
  readonly intitule: string;
  readonly formateur: string;
  /** L'instant réel de l'annulation, ou `null` s'il est introuvable (à saisir). */
  readonly annuleeAProposee: Date | null;
  /** Tarif ou régime de TVA non figé : l'indemnité s'écrit à la main. */
  readonly aTraiterALaMain: boolean;
}

/**
 * Au plus 50 : la liste est un tri de décisions, pas un registre. Les missions dont
 * la ligne est écrite sont écartées EN BASE, avant le plafond. Une erreur de base
 * REMONTE : l'écran la dit, il n'affiche jamais une liste vide à sa place.
 */
export async function lireMissionsAIndemniser(): Promise<ReadonlyArray<MissionAIndemniser>> {
  const enAttente = await prisma.missionFormateur.findMany({
    where: { lettreBlocageMotif: { in: EN_ATTENTE() } },
    select: { trainerId: true, sessionId: true },
  });
  if (enAttente.length === 0) return [];
  const ecrites = await prisma.trainerFeeLine.findMany({
    where: {
      objet: "indemnite_annulation",
      statut: { not: "annule" },
      OR: enAttente.map((m) => ({ trainerId: m.trainerId, sessionId: m.sessionId })),
    },
    select: { trainerId: true, sessionId: true },
  });
  const ms = await prisma.missionFormateur.findMany({
    where: {
      lettreBlocageMotif: { in: EN_ATTENTE() },
      ...(ecrites.length > 0
        ? { NOT: ecrites.map((l) => ({ trainerId: l.trainerId, sessionId: l.sessionId! })) }
        : {}),
    },
    orderBy: { lettreBlocageNotifieAt: "desc" },
    take: 50,
    select: {
      id: true,
      trainerId: true,
      sessionId: true,
      statut: true,
      reponduAt: true,
      accordHorsOutilAt: true,
      tarifHtCents: true,
      regimeTvaFige: true,
      trainer: { select: { prenom: true, nom: true } },
      session: {
        select: { numero: true, titreSession: true, statut: true, formateurPrincipalId: true },
      },
    },
  });
  return Promise.all(
    ms.map(async (m) => ({
      missionId: m.id,
      sessionId: m.sessionId,
      numero: m.session.numero,
      intitule: m.session.titreSession,
      formateur: `${m.trainer.prenom} ${m.trainer.nom}`.trim(),
      annuleeAProposee: await instantAnnulation(faitsInstant(m)),
      aTraiterALaMain: m.tarifHtCents === null || m.regimeTvaFige === null,
    })),
  );
}

function faitsInstant(m: {
  trainerId: string;
  sessionId: string;
  statut: string;
  reponduAt: Date | null;
  accordHorsOutilAt: Date | null;
  session: { statut: string; formateurPrincipalId: string | null };
}) {
  return {
    sessionId: m.sessionId,
    trainerId: m.trainerId,
    sessionStatut: m.session.statut,
    retire: m.statut === "retiree" || m.session.formateurPrincipalId !== m.trainerId,
    accepteeAt: m.reponduAt ?? m.accordHorsOutilAt ?? null,
  };
}

/** L'instant exact que l'écran propose pour cette mission, recalculé côté serveur. */
export async function instantProposeDeLaMission(missionId: string): Promise<Date | null> {
  const m = await prisma.missionFormateur.findUnique({
    where: { id: missionId },
    select: {
      trainerId: true,
      sessionId: true,
      statut: true,
      reponduAt: true,
      accordHorsOutilAt: true,
      session: { select: { statut: true, formateurPrincipalId: true } },
    },
  });
  return m === null ? null : instantAnnulation(faitsInstant(m));
}

/**
 * Rattrapage des e-mails d'appel (régime « appel_v4 »).
 *
 * Un e-mail d'appel part APRÈS la transaction qui pose sa colonne de réservation (`appelPrisAt`, `repriseAt`,
 * `c2DemandeAt`). Si le processus meurt entre les deux, la ligne dit « fait » et l'e-mail n'existe nulle part. Ce passage,
 * appelé par `demandes-reprise` après l'échéance et sa réparation, le remet en file.
 *
 * UN E-MAIL EST « ABSENT » quand :
 *  · aucune ligne du journal (`EmailLog`) ne porte son `jobId` ET son gabarit, ou que celle qui existe a été close par
 *    `MOTIF_MISE_EN_FILE` (la mise en file avait échoué) ; ET
 *  · aucune ligne de la corbeille de validation (`EmailOutbox`) ne porte ce `jobId` (l'e-mail est alors gardé pour une
 *    validation humaine : le remettre en file la contournerait).
 *
 * DÉCISIONS :
 *  - Délai : 10 minutes après la colonne de réservation (le temps qu'un envoi normal laisse sa ligne au journal). Fenêtre :
 *    2 jours au plus ; au-delà, l'état de la demande a de toute façon changé.
 *  - Au plus TROIS rattrapages par demande et par gabarit, comptés EN BASE (`team_member_events`,
 *    `demande.email_rattrape`), espacés d'au moins 10 minutes : deux passages simultanés ne consomment qu'un essai. Au
 *    4e constat : une trace d'abandon (`demande.email_rattrape_abandon`), signalée UNE SEULE FOIS à Sentry, sans envoi.
 *  - L'essai est écrit AVANT la mise en file (dans la transaction Serializable, verrou en première requête) : un
 *    processus qui meurt au milieu consomme un essai, il n'en envoie pas deux. La mise en file, elle, vient après.
 *  - Avant toute mise en file, la règle de retenue partagée avec le worker d'e-mails (`motifRetenueAppel`) est appliquée
 *    à la ligne : on ne remet pas en file un e-mail que le worker clorait « annulé ».
 *  - Interrupteur `equipe.garde_demandes` éteint : aucun rattrapage (comme le worker, qui retiendrait l'envoi).
 *  - Requêtes bornées : `LOT` lignes par gabarit, fenêtre de 2 jours.
 *  - Erreurs : nom seulement (jamais de message, d'adresse ni d'identifiant).
 */
import { nomErreurNeutre } from "@/features/apporteurs-reseau/nom-erreur-neutre";
import { REGIME_APPEL_V4, verrouillerDemande } from "@/features/apporteurs-reseau/option-appel";
import {
  avecRelanceSerialisation,
  OPTIONS_SERIALIZABLE,
} from "@/features/apporteurs-reseau/serialisation";
import {
  NOM_APPEL_CLIENT_ESSAI,
  NOMS_APPEL_APPORTEUR,
} from "@/lib/email/templates/demande-appel-noms";
import { prisma } from "@/lib/prisma";
import { EmailLogStatus } from "../../../../prisma/generated/client";
import { MOTIF_MISE_EN_FILE } from "@/server/email/email-log";
import { jobIdSansDeuxPoints } from "@/server/email/envoi-monde";
import { motifRetenueAppel, type LigneRegleAppel } from "@/server/email/motif-retenue-appel";
import {
  emettreCoordonnees,
  emettreDelaiFini,
  enfilerMessageClient,
  jobIdClientEssai,
  jobIdCoordonnees,
  jobIdDelaiFini,
} from "@/server/equipe/demandes/emetteurs-appel";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";

export const ACTION_EMAIL_RATTRAPE = "demande.email_rattrape";
/** Colonne `action` : VARCHAR(40). */
export const ACTION_EMAIL_ABANDONNE = "demande.email_rattrape_abandon";

export const DELAI_RATTRAPAGE_MS = 10 * 60_000;
export const ESSAIS_RATTRAPAGE_MAX = 3;
const FENETRE_MS = 2 * 86_400_000;
const LOT = 100;

type Colonne = "appelPrisAt" | "repriseAt" | "c2DemandeAt";

export interface Cible {
  gabarit: string;
  /** La colonne de réservation : elle date l'attente. */
  colonne: Colonne;
  /** Filtre SQL préalable (le reste se lit dans la règle partagée). */
  filtre: Record<string, unknown>;
  jobId: (demandeId: string) => string;
}

export const CIBLES: readonly Cible[] = [
  {
    gabarit: NOMS_APPEL_APPORTEUR.coordonnees,
    colonne: "appelPrisAt",
    filtre: { repriseAt: null },
    jobId: jobIdCoordonnees,
  },
  {
    gabarit: NOMS_APPEL_APPORTEUR.delaiFini,
    colonne: "repriseAt",
    filtre: { appelEtat: "echue" },
    jobId: jobIdDelaiFini,
  },
  {
    gabarit: NOM_APPEL_CLIENT_ESSAI,
    colonne: "c2DemandeAt",
    filtre: { repriseAt: null, appelEtat: "essai" },
    jobId: jobIdClientEssai,
  },
];

const SELECTION = {
  id: true,
  memberId: true,
  siren: true,
  submissionId: true,
  regime: true,
  apporteurId: true,
  appelEtat: true,
  appelJusquAt: true,
  appelContactId: true,
  appelPrisAt: true,
  gardeJusquAt: true,
  repriseAt: true,
  affectation: true,
  c2DemandeAt: true,
} as const;

type Db = Pick<
  typeof prisma,
  | "teamMemberDemande"
  | "teamMemberEvent"
  | "emailLog"
  | "emailOutbox"
  | "apporteurAffectationForcee"
>;
type Tx = Db & { $executeRaw: (q: TemplateStringsArray, ...v: unknown[]) => Promise<number> };
type LigneLue = {
  [K in keyof typeof SELECTION]: K extends "regime"
    ? string | null
    : K extends "id" | "memberId" | "submissionId"
      ? string
      : K extends "siren" | "apporteurId" | "appelEtat" | "appelContactId" | "affectation"
        ? string | null
        : Date | null;
};

export interface ResultatRattrapageAppel {
  /** E-mails remis en file (ou tentés : l'essai est compté dès qu'il est écrit). */
  rattrapes: number;
  /** Demandes dont le 4e constat vient d'être tracé (une seule fois chacune). */
  abandons: number;
  /** Noms d'erreurs seulement, à signaler par l'appelant (Sentry), une fois chacune. */
  echecs: Error[];
}

function neutre(e: unknown, etape: string): Error {
  const nom = nomErreurNeutre(e);
  const n = new Error(`[demandes-appel] ${etape} ${nom}`);
  n.name = nom;
  n.stack = `${nom}: [demandes-appel] ${etape}`;
  return n;
}

function codeAbsent(e: unknown): boolean {
  const code = (e as { code?: unknown } | null)?.code;
  return code === "P2021" || code === "P2022";
}

/** La ligne pour la règle partagée : l'apporteur visé est celui de la ligne, la limite celle de la colonne. */
export function ligneRegle(l: LigneLue): LigneRegleAppel {
  return { ...l, apporteurAttendu: l.apporteurId, limiteCharge: l.appelJusquAt };
}

/** L'e-mail existe-t-il déjà (journal vivant, ou corbeille de validation) ? */
async function dejaPresent(
  db: Pick<Db, "emailLog" | "emailOutbox">,
  jobId: string,
  gabarit: string,
): Promise<boolean> {
  const cle = jobIdSansDeuxPoints(jobId)!;
  const lignes = await db.emailLog.findMany({
    where: { jobId: cle, template: gabarit },
    select: { status: true, error: true },
    take: 10,
  });
  // Une ligne close « mise en file impossible » : l'e-mail n'est jamais parti, il compte comme absent.
  // (Filtré ici et non en SQL : `NOT (status = … AND error = …)` écarte les lignes dont `error` est NULL.)
  if (lignes.some((x) => !(x.status === EmailLogStatus.failed && x.error === MOTIF_MISE_EN_FILE))) {
    return true;
  }
  const garde = await db.emailOutbox.findFirst({
    where: { jobId: { in: [...new Set([jobId, cle])] } },
    select: { id: true },
  });
  return garde !== null;
}

function filtreEvenement(action: string, l: { id: string; memberId: string }, gabarit: string) {
  return {
    memberId: l.memberId,
    action,
    AND: [
      { details: { path: ["demandeId"], equals: l.id } },
      { details: { path: ["gabarit"], equals: gabarit } },
    ],
  };
}

type Decision = { quoi: "rien" } | { quoi: "abandon" } | { quoi: "rattrape"; ligne: LigneLue };

/** La décision pour une demande, dans une transaction Serializable (exportée pour les tests : elle relit tout). */
export async function decider(
  cible: Cible,
  pre: { id: string; siren: string | null },
  db: Pick<typeof prisma, "$transaction">,
): Promise<Decision> {
  return avecRelanceSerialisation(() =>
    db.$transaction(async (raw) => {
      const tx = raw as unknown as Tx;
      // Le verrou, en PREMIÈRE requête (instantané Serializable). SIREN puis demande.
      await verrouillerDemande(tx, { siren: pre.siren, demandeId: pre.id, avecDemande: true });
      const maintenant = new Date();
      const l = (await tx.teamMemberDemande.findUnique({
        where: { id: pre.id },
        select: SELECTION,
      })) as LigneLue | null;
      if (!l || l.regime !== REGIME_APPEL_V4) return { quoi: "rien" };
      const reserveeA = l[cible.colonne];
      if (!reserveeA || reserveeA.getTime() > maintenant.getTime() - DELAI_RATTRAPAGE_MS) {
        return { quoi: "rien" };
      }
      if (motifRetenueAppel(cible.gabarit, ligneRegle(l), maintenant) !== null) {
        return { quoi: "rien" };
      }
      if (cible.gabarit === NOMS_APPEL_APPORTEUR.delaiFini && l.apporteurId) {
        const forcee = await tx.apporteurAffectationForcee.findFirst({
          where: { demandeId: l.id, apporteurId: l.apporteurId },
          select: { id: true },
        });
        if (forcee) return { quoi: "rien" };
      }
      if (await dejaPresent(tx, cible.jobId(l.id), cible.gabarit)) return { quoi: "rien" };

      const filtre = filtreEvenement(ACTION_EMAIL_RATTRAPE, l, cible.gabarit);
      const derniere = await tx.teamMemberEvent.findFirst({
        where: filtre,
        orderBy: { createdAt: "desc" },
        select: { createdAt: true },
      });
      // Un essai doit avoir eu le temps d'aboutir : deux passages rapprochés ne consomment qu'un essai.
      if (derniere && derniere.createdAt.getTime() > maintenant.getTime() - DELAI_RATTRAPAGE_MS) {
        return { quoi: "rien" };
      }
      const faits = await tx.teamMemberEvent.count({ where: filtre });
      const details = { demandeId: l.id, gabarit: cible.gabarit };
      if (faits >= ESSAIS_RATTRAPAGE_MAX) {
        const trace = await tx.teamMemberEvent.findFirst({
          where: filtreEvenement(ACTION_EMAIL_ABANDONNE, l, cible.gabarit),
          select: { id: true },
        });
        if (trace) return { quoi: "rien" };
        await tx.teamMemberEvent.create({
          data: { memberId: l.memberId, action: ACTION_EMAIL_ABANDONNE, actor: "systeme", details },
        });
        return { quoi: "abandon" };
      }
      await tx.teamMemberEvent.create({
        data: { memberId: l.memberId, action: ACTION_EMAIL_RATTRAPE, actor: "systeme", details },
      });
      return { quoi: "rattrape", ligne: l };
    }, OPTIONS_SERIALIZABLE),
  );
}

async function remettreEnFile(cible: Cible, l: LigneLue): Promise<void> {
  if (cible.gabarit === NOMS_APPEL_APPORTEUR.coordonnees) {
    await emettreCoordonnees(l.id);
  } else if (cible.gabarit === NOMS_APPEL_APPORTEUR.delaiFini) {
    await emettreDelaiFini(l.id);
  } else {
    await enfilerMessageClient(l);
  }
}

/** Un passage. Ne contacte personne par lui-même : il remet en file ce qui n'est jamais parti. */
export async function passerRattrapageEmailsAppel(
  maintenant: Date = new Date(),
  db: Pick<typeof prisma, "teamMemberDemande" | "$transaction"> = prisma,
): Promise<ResultatRattrapageAppel> {
  const res: ResultatRattrapageAppel = { rattrapes: 0, abandons: 0, echecs: [] };
  if (!(await interrupteurEquipeActif(CLES_EQUIPE.gardeDemandes))) return res;

  for (const cible of CIBLES) {
    let candidates: { id: string; siren: string | null }[];
    try {
      candidates = await db.teamMemberDemande.findMany({
        where: {
          regime: REGIME_APPEL_V4,
          ...cible.filtre,
          [cible.colonne]: {
            lte: new Date(maintenant.getTime() - DELAI_RATTRAPAGE_MS),
            gte: new Date(maintenant.getTime() - FENETRE_MS),
          },
        },
        select: { id: true, siren: true },
        orderBy: { [cible.colonne]: "desc" },
        take: LOT,
      });
    } catch (e) {
      if (codeAbsent(e)) throw e;
      res.echecs.push(neutre(e, "rattrapage non lu"));
      continue;
    }
    for (const pre of candidates) {
      try {
        const d = await decider(cible, pre, db);
        if (d.quoi === "abandon") {
          res.abandons += 1;
          // Une seule fois par demande et gabarit : la trace d'abandon est écrite dans la transaction qui a décidé.
          const abandon = new Error(
            `[demandes-appel] e-mail non parti après ${ESSAIS_RATTRAPAGE_MAX} rattrapages : ${cible.gabarit}`,
          );
          abandon.name = "EmailAppelNonParti";
          abandon.stack = `${abandon.name}: ${cible.gabarit}`;
          res.echecs.push(abandon);
        } else if (d.quoi === "rattrape") {
          res.rattrapes += 1;
          try {
            await remettreEnFile(cible, d.ligne);
          } catch (e) {
            res.echecs.push(neutre(e, "remise en file"));
          }
        }
      } catch (e) {
        if (codeAbsent(e)) throw e;
        res.echecs.push(neutre(e, "rattrapage non écrit"));
      }
    }
  }
  return res;
}

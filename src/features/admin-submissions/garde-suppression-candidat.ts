/**
 * Garde-fous de la suppression d'un candidat apporteur (décisions de Will, 07/12/2026).
 *
 *   · un candidat qui a un DOSSIER apporteur (`ApporteurReseau` lié par `submissionId`) ne se
 *     supprime jamais définitivement, quel que soit le statut du dossier : il s'ARCHIVE ;
 *   · la corbeille est refusée dès qu'un dossier apporteur existe (tout statut) ou que le candidat
 *     est RETENU (décision « retenu » sur un échange Calendly lié) : archiver seulement ;
 *   · un échange Calendly à venir n'empêche rien, mais l'administrateur en est averti.
 *
 * Module SANS « use server » : la décision est une fonction pure de ce qu'on lit en base, donc
 * testable sans mock de Server Action. Aucune donnée personnelle n'y circule.
 */

import { prisma } from "@/lib/prisma";
import { decryptPii } from "@/lib/pii-crypto";
import { hashEmailForLookup } from "@/lib/security/email-hash";

/**
 * Même mot que `MOT_CONFIRMATION` de `dossier-client/suppression-manuelle.ts` (un spec le vérifie) :
 * ce module-là tire le chiffrement et la base, trop lourd pour une constante.
 */
export const MOT_CONFIRMATION = "EFFACER";

export const MOTIFS_EFFACEMENT = ["test", "doublon", "demande_personne", "autre"] as const;
export type MotifEffacement = (typeof MOTIFS_EFFACEMENT)[number];

/** Longueur minimale du détail exigé pour le motif « Autre ». */
export const DETAIL_AUTRE_MIN = 3;

export const LIBELLE_MOTIF: Readonly<Record<MotifEffacement, string>> = {
  test: "Test",
  doublon: "Doublon",
  demande_personne: "Demande de la personne",
  autre: "Autre",
};

/** Client de lecture : le client Prisma global ou celui d'une transaction. */
type ClientLecture = Pick<
  typeof prisma,
  "apporteurReseau" | "calendlyEvent" | "rendezVousSuivi" | "submission"
>;

export const REFUS_DOSSIER_OUVERT = "Dossier apporteur ouvert : archivez la fiche";
export const REFUS_RETENU = "Candidat retenu : archivez la fiche";

export interface FaitsCandidat {
  readonly dossier: { readonly statut: string } | null;
  readonly echangeAVenir: boolean;
  /** Un échange Calendly lié à la fiche porte la décision « retenu ». */
  readonly retenu: boolean;
}

export interface DecisionSuppression {
  readonly corbeillePermise: boolean;
  readonly effacementPermis: boolean;
  /** Raison du refus (corbeille ou effacement), `null` si tout est permis. */
  readonly refus: string | null;
  /** Refus propre à l'effacement quand la corbeille, elle, reste permise. */
  readonly refusEffacement: string | null;
  /** Avertissement non bloquant (échange à venir). */
  readonly avertissement: string | null;
}

/** Fonction pure : transforme les faits lus en décision. */
export function decider(faits: FaitsCandidat): DecisionSuppression {
  const avertissement = faits.echangeAVenir
    ? "Un échange Calendly est prévu avec cette personne : pensez à le décommander."
    : null;
  if (!faits.dossier && faits.retenu) {
    return {
      corbeillePermise: false,
      effacementPermis: false,
      refus: REFUS_RETENU,
      refusEffacement: REFUS_RETENU,
      avertissement,
    };
  }
  if (!faits.dossier) {
    return {
      corbeillePermise: true,
      effacementPermis: true,
      refus: null,
      refusEffacement: null,
      avertissement,
    };
  }
  const refusEffacement = "Dossier apporteur existant : archivez-le, il ne se supprime pas ici.";
  return {
    corbeillePermise: false,
    effacementPermis: false,
    refus: REFUS_DOSSIER_OUVERT,
    refusEffacement,
    avertissement,
  };
}

/** Lit en base les faits d'un candidat. Lecture seule. */
export async function lireFaitsCandidat(
  submissionId: string,
  client: ClientLecture = prisma,
): Promise<FaitsCandidat> {
  // Le dossier est unique par EMPREINTE d'adresse (`ouvrirDossierDepuisCandidature`) : une 2e
  // candidature de la même personne n'y est pas reliée par `submissionId`. On cherche donc aussi
  // par empreinte, calculée à la volée si la fiche n'en porte pas.
  const sub = await client.submission.findUnique({
    where: { id: submissionId },
    select: { contactEmailHash: true, contactEmail: true },
  });
  let emailHash: string | null = sub?.contactEmailHash ?? null;
  if (!emailHash && sub?.contactEmail) {
    try {
      const clair = decryptPii(sub.contactEmail)?.trim();
      emailHash = clair ? hashEmailForLookup(clair) : null;
    } catch {
      emailHash = null;
    }
  }
  const dossier = await client.apporteurReseau.findFirst({
    where: { OR: [{ submissionId }, ...(emailHash ? [{ emailHash }] : [])] },
    select: { statut: true },
  });
  const retenus = await client.rendezVousSuivi.count({
    where: { decision: "retenu", calendlyEvent: { linkedSubmissionId: submissionId } },
  });
  const aVenir = await client.calendlyEvent.count({
    where: { linkedSubmissionId: submissionId, status: "scheduled", startTime: { gt: new Date() } },
  });
  return {
    dossier: dossier ? { statut: String(dossier.statut) } : null,
    echangeAVenir: aVenir > 0,
    retenu: retenus > 0,
  };
}

export async function garderSuppressionCandidat(
  submissionId: string,
  client: ClientLecture = prisma,
): Promise<DecisionSuppression> {
  return decider(await lireFaitsCandidat(submissionId, client));
}

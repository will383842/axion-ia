/**
 * Garde-fous de la suppression d'un candidat apporteur (décisions de Will, 07/12/2026).
 *
 *   · un candidat qui a un DOSSIER apporteur (`ApporteurReseau` lié par `submissionId`) ne se
 *     supprime jamais définitivement, quel que soit le statut du dossier : il s'ARCHIVE ;
 *   · la corbeille est refusée tant que le contrat est signé, à vérifier ou résilié ;
 *   · un échange Calendly à venir n'empêche rien, mais l'administrateur en est averti.
 *
 * Module SANS « use server » : la décision est une fonction pure de ce qu'on lit en base, donc
 * testable sans mock de Server Action. Aucune donnée personnelle n'y circule.
 */

import { prisma } from "@/lib/prisma";

/**
 * Même mot que `MOT_CONFIRMATION` de `dossier-client/suppression-manuelle.ts` (un spec le vérifie) :
 * ce module-là tire le chiffrement et la base, trop lourd pour une constante.
 */
export const MOT_CONFIRMATION = "EFFACER";

export const MOTIFS_EFFACEMENT = ["test", "doublon", "demande_personne", "autre"] as const;
export type MotifEffacement = (typeof MOTIFS_EFFACEMENT)[number];

export const LIBELLE_MOTIF: Readonly<Record<MotifEffacement, string>> = {
  test: "Test",
  doublon: "Doublon",
  demande_personne: "Demande de la personne",
  autre: "Autre",
};

/** Statuts du dossier pour lesquels la corbeille elle-même est refusée (archiver seulement). */
const STATUTS_SANS_CORBEILLE: ReadonlySet<string> = new Set(["signe", "a_verifier", "resilie"]);

export interface FaitsCandidat {
  readonly dossier: { readonly statut: string; readonly numero: string } | null;
  readonly echangeAVenir: boolean;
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

export function formaterNumeroDossier(rang: number): string {
  return `AXI-APT-${String(rang).padStart(3, "0")}`;
}

/** Fonction pure : transforme les faits lus en décision. */
export function decider(faits: FaitsCandidat): DecisionSuppression {
  const avertissement = faits.echangeAVenir
    ? "Un échange Calendly est prévu avec cette personne : pensez à le décommander."
    : null;
  if (!faits.dossier) {
    return {
      corbeillePermise: true,
      effacementPermis: true,
      refus: null,
      refusEffacement: null,
      avertissement,
    };
  }
  const refusEffacement = `Dossier ${faits.dossier.numero} : archivez-le, il ne se supprime pas ici.`;
  const corbeillePermise = !STATUTS_SANS_CORBEILLE.has(faits.dossier.statut);
  return {
    corbeillePermise,
    effacementPermis: false,
    refus: corbeillePermise ? null : refusEffacement,
    refusEffacement,
    avertissement,
  };
}

/** Lit en base les faits d'un candidat. Lecture seule. */
export async function lireFaitsCandidat(submissionId: string): Promise<FaitsCandidat> {
  const dossier = await prisma.apporteurReseau.findFirst({
    where: { submissionId },
    select: { statut: true, creeAt: true },
  });
  let numero = "";
  if (dossier) {
    // Pas de colonne de numéro : le rang de création fait foi (stable, les dossiers ne se suppriment pas).
    const rang = await prisma.apporteurReseau.count({ where: { creeAt: { lte: dossier.creeAt } } });
    numero = formaterNumeroDossier(Math.max(rang, 1));
  }
  const aVenir = await prisma.calendlyEvent.count({
    where: { linkedSubmissionId: submissionId, status: "scheduled", startTime: { gt: new Date() } },
  });
  return {
    dossier: dossier ? { statut: String(dossier.statut), numero } : null,
    echangeAVenir: aVenir > 0,
  };
}

export async function garderSuppressionCandidat(
  submissionId: string,
): Promise<DecisionSuppression> {
  return decider(await lireFaitsCandidat(submissionId));
}

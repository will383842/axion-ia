/**
 * Réseau d'apporteurs — le SUIVI d'envoi du contrat et des documents, pour la fiche de la
 * console : ce qui est déjà parti, quand, et les relances automatiques qui ont suivi.
 *
 * Source de vérité : la MÊME que « Lien déjà envoyé le … » (`verification.ts`,
 * `dernierLienEnvoyeLe`) — le journal des e-mails (`EmailLog`), en LECTURE SEULE. Aucune table
 * nouvelle, aucune migration : la trace existe déjà. Comme là-bas, on lit `createdAt` (et non
 * `sentAt`) pour que le suivi et l'avertissement de l'aperçu ne se contredisent jamais, et on
 * retient les lignes `pending` comme `sent` : une ligne en attente est un envoi engagé, que le
 * worker ne rejouera pas.
 */

import "server-only";

import type { EmailLogStatus } from "../../../prisma/generated/client";

import { prisma } from "@/lib/prisma";

import { DOCUMENTS_ANNEXES } from "./documents-joints";
import { PREFIXE_JOB_RAPPEL_DOSSIER } from "./passage-quotidien";

/** Gabarit du lien du dossier : il porte la fiche des commissions, le livret et le guide. */
const GABARIT_LIEN_DOSSIER = "apporteur-dossier-lien";
/** Gabarit du lien de son ESPACE (dossier signé) : ni pièce jointe, ni texte à réécrire. */
const GABARIT_LIEN_ESPACE = "apporteur-lien-espace";
/** L'e-mail « Retenu » porte lui-même le lien du dossier : c'est le chemin principal du réseau. */
const GABARIT_RETENU = "apporteur-issue-retenu";

/**
 * Dernière « demande de pièces » (gabarit `apporteur-pieces-a-renvoyer`), lue au journal des
 * e-mails comme le reste du suivi : partie (en file ou envoyée), ou en échec (on peut réessayer).
 */
export type EtatDemandePieces = "envoyee" | "echec" | "rejetee" | "annulee" | "en_attente";

/** Table exhaustive : un nouveau statut du journal ne compile plus sans être rangé ici. */
export function etatDemandePieces(statut: EmailLogStatus): EtatDemandePieces {
  switch (statut) {
    case "sent":
      return "envoyee";
    case "failed":
      return "echec";
    case "bounced":
      return "rejetee";
    case "cancelled":
      return "annulee";
    case "pending":
      return "en_attente";
    default: {
      const inattendu: never = statut;
      return inattendu;
    }
  }
}

export async function lireSuiviDemandePieces(apporteurId: string): Promise<{
  etat: EtatDemandePieces;
  le: Date;
  emailLogId: string;
} | null> {
  const l = await prisma.emailLog.findFirst({
    where: {
      template: "apporteur-pieces-a-renvoyer",
      entityType: "ApporteurReseau",
      entityId: apporteurId,
    },
    orderBy: { createdAt: "desc" },
    select: { id: true, status: true, createdAt: true },
  });
  if (!l) return null;
  return { etat: etatDemandePieces(l.status), le: l.createdAt, emailLogId: l.id };
}

/** Nom de fichier joint → libellé de la console ; un fichier inconnu garde son nom. */
export function libellePiece(nomFichier: string): string {
  return DOCUMENTS_ANNEXES.find((d) => d.nomFichier === nomFichier)?.libelleConsole ?? nomFichier;
}

/** Un envoi retrouvé au journal, tel que la fiche l'affiche. */
export interface EnvoiTrace {
  /** Date de la ligne du journal. */
  le: Date;
  /** Ligne du journal : « Voir l'e-mail envoyé ». */
  emailLogId: string;
  /**
   * Pièces réellement jointes, lues dans la copie de l'e-mail (`EmailLogContent`), nommées pour
   * la console (« le livret » ; le nom de fichier brut si inconnu). `[]` = parti sans pièce
   * jointe. Absent = copie pas (encore) écrite : on ne devine rien.
   */
  pieces?: string[];
}

export interface SuiviEnvoiContrat {
  /** Dernier envoi du contrat ET des documents annexes (lien du dossier, ou « Retenu »). */
  envoiDossier: EnvoiTrace | null;
  /** Dernier envoi du lien de son espace (dossier signé). */
  envoiEspace: EnvoiTrace | null;
  /** Relances du dossier déjà parties, en jours (3 et/ou 7). */
  relances: number[];
}

/**
 * Les jours d'une relance, lus dans la clé d'envoi du rappel (`…-j3`, `…-j7`, posée par
 * `passage-quotidien.ts`). `null` pour tout autre envoi.
 */
export function joursDuRappel(jobId: string | null): number | null {
  const trouve = /-j(\d+)$/.exec(jobId ?? "");
  return trouve ? Number(trouve[1]) : null;
}

/**
 * Le suivi d'envoi d'un apporteur : deux lectures, jamais d'écriture.
 *
 * Les relances du passage quotidien portent le MÊME gabarit que le lien : elles sont écartées
 * de l'origine (clé d'envoi préfixée) mais comptées comme relances — exactement la règle du
 * passage (`rappelDossierAEnvoyer`), sans quoi une relance daterait l'envoi du contrat.
 */
export async function lireSuiviEnvoiContrat(apporteurId: string): Promise<SuiviEnvoiContrat> {
  const a = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: { submissionId: true },
  });
  const lignes = await prisma.emailLog.findMany({
    where: {
      status: { in: ["pending", "sent"] },
      OR: [
        {
          template: GABARIT_LIEN_DOSSIER,
          entityType: "ApporteurReseau",
          entityId: apporteurId,
        },
        {
          template: GABARIT_LIEN_ESPACE,
          entityType: "ApporteurReseau",
          entityId: apporteurId,
        },
        ...(a?.submissionId
          ? [
              {
                template: GABARIT_RETENU,
                entityType: "Submission",
                entityId: a.submissionId,
              },
            ]
          : []),
      ],
    },
    orderBy: { createdAt: "desc" },
    // Deux relances au plus, plus les envois à la main : 20 lignes couvrent largement.
    take: 20,
    select: {
      id: true,
      template: true,
      jobId: true,
      createdAt: true,
      contenu: { select: { attachmentNames: true } },
    },
  });
  const trace = (l: (typeof lignes)[number]): EnvoiTrace => ({
    le: l.createdAt,
    emailLogId: l.id,
    ...(l.contenu ? { pieces: l.contenu.attachmentNames.map(libellePiece) } : {}),
  });
  const duDossier = lignes.filter((l) => l.template !== GABARIT_LIEN_ESPACE);
  const origine = duDossier.find((l) => !(l.jobId ?? "").startsWith(PREFIXE_JOB_RAPPEL_DOSSIER));
  const espace = lignes.find((l) => l.template === GABARIT_LIEN_ESPACE);
  const relances = [
    ...new Set(
      duDossier
        .filter((l) => (l.jobId ?? "").startsWith(PREFIXE_JOB_RAPPEL_DOSSIER))
        .map((l) => joursDuRappel(l.jobId))
        .filter((j): j is number => j !== null),
    ),
  ].sort((x, y) => x - y);
  return {
    envoiDossier: origine ? trace(origine) : null,
    envoiEspace: espace ? trace(espace) : null,
    relances,
  };
}

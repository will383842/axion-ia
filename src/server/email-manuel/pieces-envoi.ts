/**
 * Les pièces d'un e-mail au moment de le montrer ou de l'envoyer. La liste rendue est TOUTES les
 * pièces acceptées : le worker n'envoie que celles que la tâche nomme, un oubli partirait sans
 * aucun signal.
 */

import {
  NOMBRE_MAX_PIECES_EMAIL,
  TAILLE_MAX_TOTALE_EMAIL_OCTETS,
} from "@/lib/email-manuel/pieces-jointes";
import { prisma } from "@/lib/prisma";

export interface PieceMontree {
  readonly id: string;
  readonly nomFichier: string;
  readonly tailleOctets: number;
  /** `false` : reçue ou annoncée mais pas vérifiée ; elle bloque l'envoi tant qu'elle reste. */
  readonly prete?: boolean;
}

type Client = Pick<typeof prisma, "emailManuelPieceJointe">;

/** Pièces qui partiraient : acceptées ET saines. */
export async function piecesJoignables(
  emailManuelId: string,
  client: Client = prisma,
): Promise<PieceMontree[]> {
  return client.emailManuelPieceJointe.findMany({
    where: { emailManuelId, statut: "acceptee", antivirus: "sain" },
    orderBy: { creeLe: "asc" },
    select: { id: true, nomFichier: true, tailleOctets: true },
  });
}

/**
 * Ce que le composeur liste : TOUT ce qui compte à l'envoi, prêt ou non, pour que chaque pièce qui
 * bloque puisse être retirée.
 */
export async function piecesDuBrouillon(emailManuelId: string): Promise<PieceMontree[]> {
  const lignes = await prisma.emailManuelPieceJointe.findMany({
    where: { emailManuelId, statut: { in: ["attendue", "controle", "acceptee"] } },
    orderBy: { creeLe: "asc" },
    select: { id: true, nomFichier: true, tailleOctets: true, statut: true, antivirus: true },
  });
  return lignes.map(({ id, nomFichier, tailleOctets, statut, antivirus }) => ({
    id,
    nomFichier,
    tailleOctets,
    prete: statut === "acceptee" && antivirus === "sain",
  }));
}

/** Les pièces à envoyer, ou `null` si l'une n'est pas prête ou si les limites sont dépassées. */
export async function piecesAEnvoyer(
  emailManuelId: string,
  client: Client = prisma,
): Promise<PieceMontree[] | null> {
  const lignes = await client.emailManuelPieceJointe.findMany({
    where: { emailManuelId, statut: { in: ["attendue", "controle", "acceptee"] } },
    orderBy: { creeLe: "asc" },
    select: { id: true, nomFichier: true, tailleOctets: true, statut: true, antivirus: true },
  });
  if (lignes.some((l) => l.statut !== "acceptee" || l.antivirus !== "sain")) return null;
  if (lignes.length > NOMBRE_MAX_PIECES_EMAIL) return null;
  if (lignes.reduce((t, l) => t + l.tailleOctets, 0) > TAILLE_MAX_TOTALE_EMAIL_OCTETS) return null;
  return lignes.map(({ id, nomFichier, tailleOctets }) => ({ id, nomFichier, tailleOctets }));
}

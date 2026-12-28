/**
 * Pièces dont la signature n'a plus d'objet : l'alerte demandait de relancer quelqu'un qui ne peut
 * plus signer, ou qui a déjà signé la version suivante.
 *
 * Plus STRICT que `retirerPiecesRemplacees` (liste « À traiter ») : cette alerte est le dernier filet.
 * La version signée doit viser la même partie et être au moins aussi récente ; une session peut porter
 * une convention par client, et une pièce refaite après signature attend vraiment.
 * Un relevé de connexion n'est JAMAIS remplacé : il en naît un par import, avec la session seule.
 */
import { prisma } from "@/lib/prisma";
import { devisPorteClos } from "@/server/qualiopi/documents/signature/pieces-en-attente";
import type { DocumentType } from "../../../../prisma/generated/client";

interface Parties {
  readonly sessionId: string | null;
  readonly clientId: string | null;
  readonly traineeId: string | null;
  readonly trainerId: string | null;
  readonly sousTraitantId: string | null;
}

export interface PieceEnAttente extends Parties {
  readonly type: DocumentType;
  readonly createdAt: Date;
  readonly signatures: ReadonlyArray<{ readonly partie: string }>;
  readonly devisPortes: ReadonlyArray<{ readonly statut: string }>;
}

const cle = (p: Parties & { type: DocumentType }): string =>
  [p.type, p.sessionId, p.clientId, p.traineeId, p.trainerId, p.sousTraitantId].join("::");

export async function retirerPiecesSansObjet<T extends PieceEnAttente>(pieces: T[]): Promise<T[]> {
  const vivantes = pieces.filter((p) => !devisPorteClos(p));
  const sessionIds = [...new Set(vivantes.flatMap((p) => (p.sessionId ? [p.sessionId] : [])))];
  if (sessionIds.length === 0) return vivantes;
  try {
    const lues = await prisma.documentGenere.findMany({
      where: {
        sessionId: { in: sessionIds },
        statutSignature: "signee",
        annuleeAt: null,
        type: { in: [...new Set(vivantes.map((p) => p.type))] },
      },
      select: {
        type: true,
        statutSignature: true,
        createdAt: true,
        sessionId: true,
        clientId: true,
        traineeId: true,
        trainerId: true,
        sousTraitantId: true,
      },
    });
    const signees = lues.filter((s) => s.statutSignature === "signee");
    return vivantes.filter(
      (p) =>
        !p.sessionId ||
        p.type === "releve_connexion" ||
        !signees.some((s) => cle(s) === cle(p) && s.createdAt.getTime() >= p.createdAt.getTime()),
    );
  } catch {
    // Dans le doute, on garde : mieux vaut une alerte en trop qu'une signature due oubliée.
    return vivantes;
  }
}

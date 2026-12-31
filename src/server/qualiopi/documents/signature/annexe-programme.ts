/**
 * Le programme ANNEXÉ à une convention : la pièce « programme » déjà enregistrée pour la session
 * de CETTE convention. Rien n'est jamais produit ici : sans fichier, pas de programme.
 */

import { prisma } from "@/lib/prisma";

const TYPES_AVEC_PROGRAMME: readonly string[] = ["convention", "convention_tripartite"];

export interface PieceAvecAnnexes {
  type: string;
  sessionId: string | null;
  clientId: string | null;
  session: { clientId: string | null } | null;
}

export function estConvention(type: string): boolean {
  return TYPES_AVEC_PROGRAMME.includes(type);
}

/** La pièce « programme » à servir, ou `null` (pas une convention, ou aucun fichier enregistré). */
export async function programmeDeLaConvention(piece: PieceAvecAnnexes) {
  if (!estConvention(piece.type) || piece.sessionId === null) return null;
  const clientId = piece.clientId ?? piece.session?.clientId ?? null;
  const candidats = await prisma.documentGenere.findMany({
    where: {
      type: "programme",
      sessionId: piece.sessionId,
      annuleeAt: null,
      remplaceeParNumero: null,
      pdfUrl: { not: null },
      traineeId: null,
      // Commun à la session, ou au nom du client de la convention : jamais à un autre.
      OR: [{ clientId: null }, ...(clientId !== null ? [{ clientId }] : [])],
    },
    // L'original avant ses duplicatas, puis le plus récent.
    orderBy: [{ estCopie: "asc" }, { createdAt: "desc" }],
    select: { type: true, numero: true, pdfUrl: true, createdAt: true, metadata: true },
  });
  // Un SPÉCIMEN n'est pas une pièce valable. Filtré ici : en SQL, les pièces sans la clé sauteraient.
  return (
    candidats.find(
      (c) => c.pdfUrl !== "" && (c.metadata as { specimen?: unknown } | null)?.specimen !== true,
    ) ?? null
  );
}

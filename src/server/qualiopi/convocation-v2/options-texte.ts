/**
 * Le texte à imprimer sur une convocation ou un livret d'accueil produits HORS de l'envoi
 * (bouton de la console, passage horaire du worker) : le même que celui de l'envoi
 * (`pieces.ts`), selon l'interrupteur `qualiopi.convocation_v2.actif`.
 *
 * Sans cela, une pièce refaite au bouton gardait l'ancien texte et l'ancien dessin, puis
 * l'envoi la rectifiait. La marque `MARQUE_TEXTE_V2` est posée avec le texte : l'envoi
 * réutilise la pièce au lieu d'en établir une autre.
 *
 * Éteint, ou hors banc d'essai en `essai` : rien n'est ajouté, la pièce est inchangée.
 *
 * ⚠️ Atteint par le WORKER : aucun import `server-only`, Next ni Server Action.
 */

import { prisma } from "@/lib/prisma";
import type { OptionsProduction } from "@/server/qualiopi/documents/production/producteurs";
import { cibleEssaiConvocation, convocationV2Applique, etatConvocationV2 } from "./interrupteur";
import { estTexteV2, MARQUE_TEXTE_V2 } from "./pieces";

export type PieceATexte =
  | { readonly type: "convocation"; readonly enrollmentId: string }
  | { readonly type: "livret_accueil"; readonly sessionId: string };

async function cibleDEssai(piece: PieceATexte): Promise<{ estTestInterne: boolean }> {
  if (piece.type === "livret_accueil") {
    const session = await prisma.trainingSession.findUnique({
      where: { id: piece.sessionId },
      select: { estTestInterne: true },
    });
    return { estTestInterne: session?.estTestInterne === true };
  }
  const inscription = await prisma.enrollment.findUnique({
    where: { id: piece.enrollmentId },
    select: { estTestInterne: true, session: { select: { estTestInterne: true } } },
  });
  // Inscription introuvable : hors banc d'essai, comme la session introuvable ci-dessus.
  return cibleEssaiConvocation(
    { estTestInterne: inscription?.estTestInterne === true },
    { estTestInterne: inscription?.session.estTestInterne === true },
  );
}

/** L'original en vigueur, dont un nouveau tirage sans motif est le duplicata. */
async function originalEnVigueur(piece: PieceATexte): Promise<{ metadata: unknown } | null> {
  const commun = { annuleeAt: null, estCopie: false };
  if (piece.type === "livret_accueil") {
    return prisma.documentGenere.findFirst({
      where: { type: "livret_accueil", sessionId: piece.sessionId, ...commun },
      orderBy: { createdAt: "desc" },
      select: { metadata: true },
    });
  }
  const inscription = await prisma.enrollment.findUnique({
    where: { id: piece.enrollmentId },
    select: { sessionId: true, traineeId: true },
  });
  if (inscription === null) return null;
  return prisma.documentGenere.findFirst({
    where: {
      type: "convocation",
      sessionId: inscription.sessionId,
      traineeId: inscription.traineeId,
      ...commun,
    },
    orderBy: { createdAt: "desc" },
    select: { metadata: true },
  });
}

/**
 * Les options de production, complétées du texte v2 et de sa marque quand il s'applique.
 * Un duplicata (aucun motif, un original en vigueur) garde le texte de son original.
 */
export async function avecTexteConvocation(
  piece: PieceATexte,
  opts: OptionsProduction,
): Promise<OptionsProduction> {
  const etat = await etatConvocationV2();
  if (etat === "eteint") return opts;
  // Actif : la cible d'essai ne change rien, elle n'est pas lue.
  if (etat === "essai" && !convocationV2Applique(etat, await cibleDEssai(piece))) return opts;
  if (opts.rectificationMotif === undefined) {
    const original = await originalEnVigueur(piece);
    if (original !== null && !estTexteV2(original.metadata)) return opts;
  }
  return {
    ...opts,
    versionTexte: 2,
    metadata: { ...(opts.metadata ?? {}), [MARQUE_TEXTE_V2]: true },
  };
}

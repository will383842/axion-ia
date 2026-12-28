/**
 * Qualiopi — périmètre d'un dossier de financement : lectures en base.
 *
 * Une seule règle (`motifHorsPerimetre`), appliquée quand le dossier se compose ET à chaque
 * téléchargement. Atteint par le WORKER : aucun import Next.
 */

import { prisma } from "@/lib/prisma";
import { chargerFichesSurvivantes } from "@/server/qualiopi/crm/fiche-survivante";
import {
  MOTIFS_PERIMETRE,
  motifHorsPerimetre,
  numerosDuZip,
  perimetreDe,
  type PieceAControler,
  type SessionPerimetre,
} from "./perimetre-entreprise";

/** Pour chaque pièce, dans l'ordre : pourquoi l'écarter, ou `null` si elle peut être remise. */
export async function motifsHorsPerimetre(
  session: SessionPerimetre,
  pieces: readonly PieceAControler[],
): Promise<(string | null)[]> {
  // Une seule entreprise, le cas courant : aucune lecture.
  if (
    !session.interEntreprises &&
    pieces.every((p) => p.clientId === null || p.clientId === session.clientId)
  ) {
    return pieces.map(() => null);
  }
  const perimetres = session.interEntreprises ? pieces.map((p) => perimetreDe(p.metadata)) : [];
  const ids = [...new Set(perimetres.flatMap((p) => p?.inscriptions ?? []))];
  // Par identifiant et non par session : un report déplace les inscriptions.
  const inscriptions =
    ids.length === 0
      ? []
      : await prisma.enrollment.findMany({
          where: { id: { in: ids } },
          select: { id: true, clientId: true },
        });
  const fiches = await chargerFichesSurvivantes([
    session.clientId,
    ...pieces.map((p) => p.clientId),
    ...perimetres.map((p) => p?.clientId ?? null),
    ...inscriptions.map((i) => i.clientId),
  ]);
  if (!fiches.ok) return pieces.map(() => MOTIFS_PERIMETRE.fusions);
  const employeurs = new Map(inscriptions.map((i) => [i.id, i.clientId]));
  return pieces.map((p) => motifHorsPerimetre(session, p, fiches.de, employeurs));
}

/**
 * Le dossier de financement et sa session désignent-ils la même entreprise ? Les pièces sont celles
 * du client de la SESSION, l'e-mail part au client du DOSSIER.
 */
export async function memeEntrepriseQueLaSession(
  clientDossierId: string | null,
  clientSessionId: string | null,
): Promise<boolean> {
  if (clientDossierId === null || clientSessionId === null) return true;
  if (clientDossierId === clientSessionId) return true;
  const fiches = await chargerFichesSurvivantes([clientDossierId, clientSessionId]);
  return fiches.ok && fiches.de(clientDossierId) === fiches.de(clientSessionId);
}

/** Toutes ces pièces, désignées par leur numéro, peuvent-elles être remises à l'entreprise ? */
export async function piecesRemisables(
  session: SessionPerimetre,
  numeros: readonly string[],
): Promise<boolean> {
  if (!session.interEntreprises) return true;
  const pieces = await prisma.documentGenere.findMany({
    where: { numero: { in: [...numeros] } },
    select: { type: true, clientId: true, metadata: true },
  });
  if (pieces.length !== new Set(numeros).size) return false;
  return (await motifsHorsPerimetre(session, pieces)).every((m) => m === null);
}

/** Le ZIP déposé peut-il être remis MAINTENANT à l'entreprise du dossier ? */
export async function zipRemisable(input: {
  readonly zipKey: string | null;
  readonly clientDossierId: string | null;
  readonly session: SessionPerimetre | null;
}): Promise<boolean> {
  const { zipKey, session } = input;
  if (zipKey === null || session === null) return false;
  if (!(await memeEntrepriseQueLaSession(input.clientDossierId, session.clientId))) return false;
  if (!session.interEntreprises) return true;
  const numeros = numerosDuZip(zipKey);
  return numeros !== null && (await piecesRemisables(session, numeros));
}

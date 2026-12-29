// Faut-il montrer le bloc « attestation », et dans quel état ? Mêmes sources que le reste de l'espace :
// la demande de l'accueil (`vigilanceDemandeeA`) et les commissions qui l'attendent. Une panne : rien
// de plus (la liste des pièces reste).
import { vigilanceDemandeeA, type PieceVue } from "@/features/apporteurs-reseau/donnees";
import { signalerErreurReseau } from "@/features/apporteurs-reseau/signaler";
import { libelleMotif } from "@/features/apporteurs-reseau/signature-regles";
import { prisma } from "@/lib/prisma";

export type EtatAttestationB =
  { genre: "demandee" | "bloquee" | "recue" } | { genre: "renvoyer"; motif: string | null };

export async function lireAttestationB(
  apporteurId: string,
  pieces: readonly PieceVue[],
): Promise<EtatAttestationB | null> {
  const piece = pieces.find((p) => p.type === "vigilance") ?? null;
  if (piece?.statut === "a_retransmettre")
    return { genre: "renvoyer", motif: libelleMotif(piece.motif) };
  if (piece?.statut === "deposee") return { genre: "recue" };
  try {
    const [demandee, enAttente] = await Promise.all([
      vigilanceDemandeeA(apporteurId),
      prisma.commissionApporteur.count({
        where: { apporteurId, statut: "en_attente_vigilance" },
      }),
    ]);
    if (enAttente > 0) return { genre: "bloquee" };
    return demandee && piece === null ? { genre: "demandee" } : null;
  } catch (e) {
    signalerErreurReseau("mes documents : attente d'attestation illisible", e);
    return null;
  }
}

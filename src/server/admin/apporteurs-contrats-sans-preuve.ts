/**
 * Dossiers signés ou résiliés dont la preuve du contrat est incomplète (essais marqués exclus). La
 * MÊME liste sert au compte « À traiter » et à la liste filtrée. Compté en mémoire : peu de dossiers,
 * et aucun filtre JSON fragile.
 */
import { estDossierEssaiPoseParLEquipe } from "@/features/apporteurs-reseau/dossier-essai";
import { preuveContrat } from "@/features/apporteurs-reseau/preuve-contrat";
import { prisma } from "@/lib/prisma";

export const FILE_CONTRATS_SANS_PREUVE = "contrats-sans-preuve";

export async function idsContratsSansPreuve(): Promise<string[]> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) return [];
  const dossiers = await prisma.apporteurReseau.findMany({
    where: { statut: { in: ["signe", "resilie"] }, effaceLe: null },
    orderBy: [{ creeAt: "asc" }, { id: "asc" }],
    select: { id: true, signatureApporteur: true, contratSigneCle: true, noteInterne: true },
  });
  return dossiers
    .filter(
      (d) =>
        !estDossierEssaiPoseParLEquipe({ noteInterne: d.noteInterne }) &&
        preuveContrat(d) !== "complete",
    )
    .map((d) => d.id);
}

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
  // La signature porte le TEXTE du contrat (environ 110 Ko) : la base n'en rend que la version, car ce
  // compte est lu à chaque page de la console. `jsonb_typeof` garde le sens de `preuveContrat`.
  const dossiers = await prisma.$queryRaw<
    Array<{
      id: string;
      signatureApporteur: unknown;
      contratSigneCle: string | null;
      noteInterne: string | null;
    }>
  >`SELECT id,
      CASE WHEN jsonb_typeof(signature_apporteur) = 'object'
        THEN jsonb_build_object('version', signature_apporteur -> 'version') END AS "signatureApporteur",
      contrat_signe_cle AS "contratSigneCle", note_interne AS "noteInterne"
    FROM apporteurs_reseau
    WHERE statut IN ('signe', 'resilie') AND efface_le IS NULL
    ORDER BY cree_at ASC, id ASC`;
  return dossiers
    .filter(
      (d) =>
        !estDossierEssaiPoseParLEquipe({ noteInterne: d.noteInterne }) &&
        preuveContrat(d) !== "complete",
    )
    .map((d) => d.id);
}

// Lit l'état de la page liée au dossier (provisoire, validée, retirée, aucune) et rend le geste de retrait.
// Composant SERVEUR, lecture seule ; une panne de lecture n'affiche rien (le reste de la fiche est inchangé).

import { prisma } from "@/lib/prisma";
import { RetraitPageProvisoire } from "./RetraitPageProvisoire";

export async function BlocPageProvisoire({ apporteurId }: { apporteurId: string }) {
  let etat: "provisoire" | "publiee" | "retiree" | "aucune" = "aucune";
  let adresse: string | null = null;
  try {
    const m = await prisma.teamMember.findUnique({
      where: { apporteurReseauId: apporteurId },
      select: { slug: true, status: true, provisoireEnLigneAt: true },
    });
    if (m) {
      adresse = `/equipe/${m.slug}`;
      etat =
        m.status === "publie"
          ? "publiee"
          : m.status === "retire"
            ? "retiree"
            : m.provisoireEnLigneAt
              ? "provisoire"
              : "aucune";
    }
  } catch {
    return null;
  }
  return <RetraitPageProvisoire apporteurId={apporteurId} etat={etat} adresse={adresse} />;
}

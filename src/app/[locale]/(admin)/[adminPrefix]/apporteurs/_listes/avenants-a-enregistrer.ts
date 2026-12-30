import "server-only";

import { LIBELLE_STATUT_APPORTEUR } from "@/features/apporteurs-reseau/requetes-console";
import { idsRetires } from "@/features/apporteurs-reseau/retrait";
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { lireAvenantsAEnregistrer } from "@/server/admin/apporteurs-files-oubliees";

/** La liste filtrée de la ligne « Avenants acceptés à enregistrer » : la MÊME sélection que le compte. */
export async function lireLignesAvenantsAEnregistrer() {
  const lus = await lireAvenantsAEnregistrer(await idsRetires());
  if (lus.length === 0) return [];
  const fiches = await prisma.apporteurReseau.findMany({
    where: { id: { in: lus.map((l) => l.apporteurId) } },
    select: { id: true, prenom: true, nom: true, statut: true },
  });
  const parId = new Map(fiches.map((f) => [f.id, f]));
  return lus.flatMap((l) => {
    const f = parId.get(l.apporteurId);
    return f
      ? [
          {
            id: f.id,
            nom: `${decryptPii(f.prenom) ?? ""} ${decryptPii(f.nom) ?? ""}`.trim() || "(sans nom)",
            etat: LIBELLE_STATUT_APPORTEUR[f.statut],
          },
        ]
      : [];
  });
}

import "server-only";

import { LIBELLE_STATUT_APPORTEUR } from "@/features/apporteurs-reseau/requetes-console";
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { idsContratsSansPreuve } from "@/server/admin/apporteurs-contrats-sans-preuve";

/** Les lignes de la liste filtrée. L'appelant a DÉJÀ vérifié le rôle (administrateurs). */
export async function lireLignesSansPreuve() {
  const ids = await idsContratsSansPreuve();
  if (ids.length === 0) return [];
  const fiches = await prisma.apporteurReseau.findMany({
    where: { id: { in: ids } },
    orderBy: [{ creeAt: "asc" }, { id: "asc" }],
    select: { id: true, prenom: true, nom: true, statut: true },
  });
  return fiches.map((f) => ({
    id: f.id,
    nom: `${decryptPii(f.prenom) ?? ""} ${decryptPii(f.nom) ?? ""}`.trim() || "(sans nom)",
    etat: LIBELLE_STATUT_APPORTEUR[f.statut],
  }));
}

/**
 * Espace client (ADR 0086, lot L9) : les prochaines rencontres de la personne connectée avec l'équipe.
 *
 * Seulement celles dont elle est participante, sur sa fiche. Ni objet, ni lieu, ni lien, ni participant
 * n'est lu. `null` : accès retiré ; une panne lève (contrat de `types.ts`).
 */
import { HORS_RENCONTRES_DE_TEST } from "@/features/dossier-client/client-test";
import { prisma } from "@/lib/prisma";

import type { MembreConnecte } from "../acces/session";
import { debutDuJourParis, MAX_DATES, type RencontreVue } from "./dates";
import { lirePerimetre } from "./perimetre";

export async function lireMesRencontres(
  membre: Pick<MembreConnecte, "membreId" | "clientId">,
  maintenant: Date,
): Promise<readonly RencontreVue[] | null> {
  if ((await lirePerimetre(membre.clientId)) === null) return null;
  // La personne se relit par le membre, jamais par un paramètre venu de la page.
  const lu = await prisma.espaceClientMembre.findFirst({
    where: { id: membre.membreId, clientId: membre.clientId, retireLe: null },
    select: { contactId: true },
  });
  if (lu === null) return null;

  const rencontres = await prisma.rencontre.findMany({
    where: {
      clientId: membre.clientId,
      rattachementStatut: "valide",
      ...HORS_RENCONTRES_DE_TEST,
      fusionneeDansId: null,
      debutPrevu: { gte: debutDuJourParis(maintenant) },
      // `statut` reste nul tant que le lien Calendly vit : l'annulation se lit alors chez Calendly.
      OR: [
        { statut: "planifie" },
        { statut: null, calendlyEvent: { is: { status: "scheduled" } } },
      ],
      participants: { some: { role: "client", contactId: lu.contactId } },
    },
    orderBy: [{ debutPrevu: "asc" }, { id: "asc" }],
    take: MAX_DATES,
    select: { id: true, debutPrevu: true },
  });
  return rencontres.flatMap(({ id, debutPrevu }) =>
    debutPrevu === null ? [] : [{ id, debutPrevu }],
  );
}

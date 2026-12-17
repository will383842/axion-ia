/**
 * Une AUTRE personne occupe-t-elle déjà cette entreprise ? (lot L3, correction de relecture n° 4)
 *
 * Le conflit se tranche à la réception (`poserGarde`), pas au clic : l'apporteur n'est jamais refusé à l'acceptation
 * pour une raison qu'il ne pouvait pas connaître. Même lecture que la présentation (`occupation.ts`). On ne nomme jamais l'occupant.
 * Sans `server-only` : tourne dans le worker.
 */
import { lireAutresOccupants } from "@/features/apporteurs-reseau/occupation";
import {
  presentationOccupe,
  versReservationProvisoire,
} from "@/features/apporteurs-reseau/regle-attribution";
import { lireReservations } from "@/features/apporteurs-reseau/reservation-presentation";

type DbOccupation = Parameters<typeof lireAutresOccupants>[0];

export async function occupeeParUnAutre(
  db: DbOccupation,
  e: { siren: string; siret: string | null; apporteurId: string; maintenant: Date },
): Promise<boolean> {
  const { autres, reservations } = await lireAutresOccupants(db, {
    siren: e.siren,
    saufApporteurId: e.apporteurId,
    perimetre: { siret: e.siret, entreprise: false, exclus: [] },
  });
  const manquantes = autres.filter((a) => a.statut === "reservee" && !reservations.has(a.id));
  if (manquantes.length > 0) {
    for (const [k, v] of await lireReservations(manquantes.map((a) => a.id)))
      reservations.set(k, v);
  }
  return autres.some((a) =>
    presentationOccupe(
      { statut: a.statut, protegeeJusquAt: a.protegeeJusquAt },
      e.maintenant,
      versReservationProvisoire(a.recueAt, reservations.get(a.id)),
    ),
  );
}

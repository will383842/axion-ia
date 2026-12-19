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
import { fenetreOuverteParUnAutre } from "@/features/apporteurs-reseau/file-attente";
import { premierRangEnAttenteQuiSeraitInforme } from "@/features/apporteurs-reseau/reponse-presentation";
import { optionAppelOccupe } from "@/features/apporteurs-reseau/option-appel";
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
    for (const [k, v] of await lireReservations(
      manquantes.map((a) => a.id),
      (db as unknown as { presentationReservation?: unknown }).presentationReservation
        ? (db as unknown as Parameters<typeof lireReservations>[1])
        : undefined,
    ))
      reservations.set(k, v);
  }
  const occupee = autres.some((a) =>
    presentationOccupe(
      { statut: a.statut, protegeeJusquAt: a.protegeeJusquAt },
      e.maintenant,
      versReservationProvisoire(a.recueAt, reservations.get(a.id)),
    ),
  );
  if (occupee) return true;
  // Une option d'appel d'un autre (même échue, tant qu'elle n'est pas reprise) occupe aussi l'entreprise.
  if (
    await optionAppelOccupe(db as Parameters<typeof optionAppelOccupe>[0], {
      siren: e.siren,
      siret: e.siret,
      saufApporteurId: e.apporteurId,
      maintenant: e.maintenant,
    })
  )
    return true;
  // Verdict n° 3 (C4), avenant [X].10 : le délai de quinze jours du premier rang (art. 3.5) exclut aussi l'offre et
  // l'acceptation, comme il exclut la déclaration ordinaire (`reponse-presentation.ts`). Même périmètre, mêmes deux contrôles.
  const perimetre = { siret: e.siret, entreprise: false, exclus: [] };
  const p = { siren: e.siren, apporteurId: e.apporteurId };
  if (await fenetreOuverteParUnAutre(p, perimetre, e.maintenant, db as never)) return true;
  return premierRangEnAttenteQuiSeraitInforme(
    db as unknown as Parameters<typeof premierRangEnAttenteQuiSeraitInforme>[0],
    p,
    perimetre,
  );
}

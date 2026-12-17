/**
 * Une AUTRE personne occupe-t-elle déjà cette entreprise ? (lot L3, correction de relecture n° 4)
 *
 * Le conflit se tranche à la réception (`poserGarde`), pas au clic : l'apporteur n'est jamais refusé puis bloqué 60 jours
 * pour une faute qu'il n'a pas commise. Même lecture que la présentation (`occupation.ts`). On ne nomme jamais l'occupant.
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

/**
 * Cet apporteur occupe-t-il DÉJÀ cette entreprise par une présentation (réservée ou protégée) ?
 * Même lecture que `occupeeParUnAutre`, mais pour lui-même (correction de relecture L4, n° 1) : une entreprise qu'il
 * a déclarée lui-même ne lui est pas « reprise » faute de clic, donc aucun blocage ne naît contre lui. Entreprise =
 * SIREN, sinon empreinte de l'e-mail du contact de la présentation.
 */
export async function occupeeParLuiMeme(
  db: DbOccupation,
  e: {
    apporteurId: string;
    siren: string | null;
    empreinteEmail: string | null;
    /** L'instant de réception de la demande. */
    recuAt: Date;
    maintenant: Date;
  },
): Promise<boolean> {
  const entreprise = e.siren
    ? { siren: e.siren }
    : e.empreinteEmail
      ? { personneEmailHash: e.empreinteEmail }
      : null;
  if (!entreprise) return false;
  const siennes = await db.presentationEntreprise.findMany({
    where: {
      apporteurId: e.apporteurId,
      ...entreprise,
      statut: { in: ["reservee", "confirmee"] },
      // Née AVANT la réception : une déclaration faite PENDANT la garde, sans clic, reste bloquée.
      recueAt: { lte: e.recuAt },
    },
    select: { id: true, statut: true, recueAt: true, protegeeJusquAt: true },
    take: 50,
  });
  if (siennes.length === 0) return false;
  const reservations = await lireReservations(
    siennes.filter((a) => a.statut === "reservee").map((a) => a.id),
  );
  return siennes.some((a) =>
    presentationOccupe(
      { statut: a.statut, protegeeJusquAt: a.protegeeJusquAt },
      e.maintenant,
      versReservationProvisoire(a.recueAt, reservations.get(a.id)),
    ),
  );
}

/**
 * Réseau d'apporteurs — la DÉCLARATION D'ENTREPRISE : états montrés à l'apporteur.
 * Le schéma des champs (partagé serveur / navigateur) vit dans `declaration-champs.ts`, ré-exporté ici.
 */

import type { EtatDeclaration } from "./declaration-libelles";
import { type ReservationProvisoire, reservationOccupe } from "./regle-attribution";
import { finDeProtection, RAPPEL_SANS_REPONSE_JOURS } from "./regles";

export * from "./declaration-champs";
export * from "./declaration-libelles";

/**
 * `null` pour un état qu'on ne montre pas (démentie : un litige ne s'affiche pas).
 *
 * `reservation` (facultatif, règle par rendez-vous, cf. `regle-attribution.ts`) : une présentation
 * au statut `reservee` est « Réservée » tant que `reservationOccupe` le dit (réservation en cours,
 * ou rendez-vous pris pendant la réservation et encore à tenir), puis « Expirée ». `jusquAu` vaut
 * `null` quand le terme est passé mais que le rendez-vous à tenir garde le droit vivant. Sans ce
 * troisième argument, le résultat est celui d'avant.
 */
export function etatPourApporteur(
  p: {
    statut: string;
    contactEnvoyeAt: Date | null;
    recueAt: Date;
    protegeeJusquAt: Date | null;
  },
  maintenant: Date = new Date(),
  reservation?: ReservationProvisoire | null,
): { etat: EtatDeclaration; jusquAu: Date | null } | null {
  const fin = p.protegeeJusquAt ?? finDeProtection(p.recueAt);
  switch (p.statut) {
    case "reservee":
      if (reservation) {
        const terme = reservation.reserveeJusquAt;
        if (!reservationOccupe(reservation, maintenant)) return { etat: "expiree", jusquAu: terme };
        // Terme passé (rendez-vous à tenir) ou illisible : aucune date de fin à annoncer.
        const termeAVenir = terme.getTime() >= maintenant.getTime();
        return { etat: "reservee", jusquAu: termeAVenir ? terme : null };
      }
      if (!p.contactEnvoyeAt) {
        const attente = maintenant.getTime() - p.recueAt.getTime();
        return {
          etat: attente >= RAPPEL_SANS_REPONSE_JOURS * 86_400_000 ? "sans_reponse" : "a_l_etude",
          jusquAu: null,
        };
      }
      return { etat: fin.getTime() < maintenant.getTime() ? "expiree" : "reservee", jusquAu: fin };
    case "confirmee":
      if (reservation?.validee && fin.getTime() >= maintenant.getTime())
        return { etat: "validee", jusquAu: fin };
      return { etat: fin.getTime() < maintenant.getTime() ? "expiree" : "confirmee", jusquAu: fin };
    case "terminee":
      // Ligne validée : la protection a couru jusqu'à `fin` (plusieurs mois après le 60e jour).
      if (reservation)
        return {
          etat: "terminee",
          jusquAu: reservation.validee
            ? (p.protegeeJusquAt ?? reservation.reserveeJusquAt)
            : reservation.reserveeJusquAt,
        };
      // Sans ligne de réservation : « Expirée » seul. `fin` (protection à 6 mois) peut être dans le
      // futur ; une date d'expiration à venir serait fausse.
      return { etat: "expiree", jusquAu: null };
    case "deja_connue":
    case "hors_champ":
      return { etat: "non_disponible", jusquAu: null };
    default:
      return null;
  }
}

/**
 * Réseau d'apporteurs — la DÉCLARATION D'ENTREPRISE : états montrés à l'apporteur.
 * Le schéma des champs (partagé serveur / navigateur) vit dans `declaration-champs.ts`, ré-exporté ici.
 */

import { type ReservationProvisoire, reservationOccupe } from "./regle-attribution";
import { finDeProtection, RAPPEL_SANS_REPONSE_JOURS } from "./regles";

export * from "./declaration-champs";

/**
 * L'état montré à l'apporteur : jamais d'autre information que la sienne.
 *
 * 2026-10-07 (décision de Will) : un état EN CLAIR, avec la date de fin.
 *   · « À l'étude » : déclaration reçue, pas encore traitée ;
 *   · « Réservée jusqu'au … » : six mois À COMPTER DE LA DÉCLARATION (contrat 2.2,
 *     art. 3.4) — la date enregistrée à la confirmation fait foi quand elle existe ;
 *   · « Non disponible » : déjà présentée ou déjà connue, ou hors champ ;
 *   · « Expirée » : période échue (ou attribution terminée), avec sa date de fin.
 */
export type EtatDeclaration =
  | "a_l_etude"
  | "sans_reponse"
  | "reservee"
  | "confirmee"
  | "non_disponible"
  | "expiree"
  | "terminee"
  | "validee"
  | "en_attente";

export const LIBELLE_ETAT_DECLARATION: Record<EtatDeclaration, string> = {
  a_l_etude: "À l'étude",
  // Après RAPPEL_SANS_REPONSE_JOURS sans réponse (relecture de a1, 08/10). Délai de GESTION, pas
  // du contrat : le libellé ne cite aucun délai.
  sans_reponse: "En attente d'une réponse — nous revenons vers vous",
  reservee: "Réservée",
  confirmee: "Confirmée",
  non_disponible: "Non disponible",
  expiree: "Expirée",
  // Avec une réservation seulement (jamais pour un apporteur sans ligne) : la date est le terme.
  terminee: "Terminée",
  validee: "Validée",
  // Art. 3.5 : déclaration conservée en attente. Ne dit rien du rang ni de l'occupant.
  en_attente: "En attente (l'entreprise n'est pas disponible pour le moment)",
};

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
          jusquAu: reservation.validee ? fin : reservation.reserveeJusquAt,
        };
      return { etat: "expiree", jusquAu: fin };
    case "deja_connue":
    case "hors_champ":
      return { etat: "non_disponible", jusquAu: null };
    default:
      return null;
  }
}

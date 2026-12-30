/**
 * Réseau d'apporteurs — la DÉCLARATION D'ENTREPRISE : états montrés à l'apporteur.
 * Le schéma des champs (partagé serveur / navigateur) vit dans `declaration-champs.ts`, ré-exporté ici.
 */

import type { EtatDeclaration } from "./declaration-libelles";
import { type ReservationProvisoire, jourParis, reservationOccupe } from "./regle-attribution";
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
): { etat: EtatDeclaration; jusquAu: Date | null; joursRestants?: number } | null {
  const e = etatBrut(p, maintenant, reservation);
  if (!e) return null;
  // Contrat 2.6 (sans ligne de réservation) : la sortie d'avant, à l'identique, sans cette clé.
  if (!reservation) return e;
  const n = joursRestantsParis(e.etat, e.jusquAu, maintenant);
  return n === null ? e : { ...e, joursRestants: n };
}

/**
 * Tant que l'équipe n'a pas répondu (`contactEnvoyeAt` nul), une réservation n'est pas ANNONCÉE comme
 * acquise : « Reçue, en vérification », pour tous, sans rien révéler d'un occupant (art. 3.5). La date
 * et les jours restants, dus par le contrat (art. 3.2), restent portés, écrits au conditionnel.
 * Un rendez-vous pris vaut réponse.
 */
export function etatAvantReponse(
  etat: EtatDeclaration,
  contactEnvoyeAt: Date | null,
  rendezVousPris: boolean,
): EtatDeclaration {
  return etat === "reservee" && contactEnvoyeAt === null && !rendezVousPris ? "a_l_etude" : etat;
}

/**
 * Jours de Paris qui restent pour un rendez-vous : nombre de jours calendaires entre aujourd'hui et
 * le jour du terme (0 = dernier jour : un rendez-vous réservé avant minuit compte). Calculé côté
 * serveur, jamais dans le navigateur. `null` hors réservation en cours.
 */
export function joursRestantsParis(
  etat: EtatDeclaration,
  jusquAu: Date | null,
  maintenant: Date,
): number | null {
  if (etat !== "reservee" || !jusquAu) return null;
  const jour = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
  const n = Math.round((jour(jourParis(jusquAu)) - jour(jourParis(maintenant))) / 86_400_000);
  return n >= 0 ? n : null;
}

function etatBrut(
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

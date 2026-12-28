/**
 * Réseau d'apporteurs — états et libellés de la déclaration. Module PUR (aucun import) : il est lu par
 * des composants navigateur, donc il ne doit jamais tirer `regle-attribution` (→ `node:crypto`).
 */

/**
 * L'état montré à l'apporteur : jamais d'autre information que la sienne.
 *
 * 2026-10-07 (décision de Will) : un état EN CLAIR, avec la date de fin.
 *   · « Reçue, en vérification » : déclaration reçue, l'équipe n'a pas répondu (dite à TOUS, même
 *     quand l'entreprise est déjà prise : rien n'est révélé) ;
 *   · « Protégée » : mot UNIQUE pour une attribution confirmée ou validée (EN-B8) ;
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
  a_l_etude: "Reçue, en vérification",
  // Après RAPPEL_SANS_REPONSE_JOURS sans réponse (relecture de a1, 08/10). Délai de GESTION, pas
  // du contrat : le libellé ne cite aucun délai.
  sans_reponse: "En attente d'une réponse — nous revenons vers vous",
  reservee: "Réservée",
  confirmee: "Protégée",
  non_disponible: "Non disponible",
  expiree: "Expirée",
  // Avec une réservation seulement (jamais pour un apporteur sans ligne) : la date est le terme.
  terminee: "Terminée",
  validee: "Protégée",
  // Art. 3.5 : déclaration conservée en attente. Ne dit rien du rang ni de l'occupant.
  en_attente: "En attente (l'entreprise n'est pas disponible pour le moment)",
};

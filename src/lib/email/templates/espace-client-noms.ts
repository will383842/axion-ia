// Espace client entreprise (ADR 0086, lot L3)  : noms des deux gabarits et durées annoncées.
// Module PUR, sans aucun import : lu par le worker, la politique de l'outbox et le masquage des journaux.
//
// AUCUN ÉMETTEUR avant le lot L4 : `espace-client-aucun-emetteur.spec.ts` rougit si un autre fichier
// que ceux de sa liste cite l'un de ces noms. Aucun repli (`gabaritRepli`) : exception écrite dans AGENTS.md.
//
// Les noms sont entre accents graves : la garde des gabarits dormants lit les noms entre guillemets.

export const NOM_ESPACE_CLIENT_INVITATION = `espace-client-invitation`;
export const NOM_ESPACE_CLIENT_LIEN = `espace-client-lien`;

export const NOMS_ESPACE_CLIENT: readonly string[] = [
  NOM_ESPACE_CLIENT_INVITATION,
  NOM_ESPACE_CLIENT_LIEN,
];

/**
 * Durées de validité (ADR 0086, Q9). L'e-mail les annonce : le service qui crée le lien (L4) doit
 * lire CES constantes, jamais les recopier.
 */
export const JOURS_VALIDITE_INVITATION = 7;
export const HEURES_VALIDITE_LIEN = 24;

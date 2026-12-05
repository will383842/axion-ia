/**
 * Le « dossier d'essai » de la Société. Son propre fichier : le worker (annonce d'un challenge) en a besoin
 * sans tirer les modules de l'avenant (PDF, stockage), qui importent `server-only`.
 */

/** SIREN de la Société (en-tête du contrat). Un « dossier d'essai » ouvert pendant le
 *  démarrage manuel porte ce SIREN (jamais celui d'un tiers réel) : on ne lui propose pas
 *  l'avenant, ni l'annonce d'un challenge. */
export const SIREN_SOCIETE = "108018631";

export function estDossierEssai(siren: string | null): boolean {
  return siren !== null && siren.replace(/\s+/g, "") === SIREN_SOCIETE;
}

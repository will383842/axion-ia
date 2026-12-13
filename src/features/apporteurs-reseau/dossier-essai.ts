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

/** Nom clair et note interne des dossiers d'essai créés par la console pour la recette (déplacés ici
 *  depuis `scripts/e2e-prod/marquer-dossiers-essai.ts`, que le worker ne peut pas importer). */
export const NOM_ESSAI = "ESSAI";
export const PREFIXE_NOTE_ESSAI = "ESSAI recette ";
export const NOTE_ESSAI = "ESSAI recette 10/12/2026 : dossier d'essai, à retirer le jour même";
const ADRESSE_ESSAI = /\+essai@/i;

/** Vrai pour un dossier d'essai reconnu par son identité : SIREN de la Société, OU note interne
 *  commençant par `PREFIXE_NOTE_ESSAI`, OU nom « ESSAI » avec une adresse `+essai@`. Valeurs en clair. */
export function estDossierEssaiParIdentite(a: {
  siren: string | null;
  nomClair: string | null;
  emailClair: string | null;
  noteInterne: string | null;
}): boolean {
  if (estDossierEssai(a.siren)) return true;
  if (a.noteInterne !== null && a.noteInterne.startsWith(PREFIXE_NOTE_ESSAI)) return true;
  return a.nomClair === NOM_ESSAI && ADRESSE_ESSAI.test(a.emailClair ?? "");
}

/** Dossier d'essai reconnu par le SEUL critère posé par l'équipe : une note interne commençant par
 *  `PREFIXE_NOTE_ESSAI`. Ni le SIREN (un candidat peut saisir celui de la Société : l'ancien critère
 *  « SIREN seul » a été retiré, N2 du 2026-12-12), ni le nom ni l'adresse, saisis par le candidat,
 *  ne comptent. Utilisé par « voir en tant que », où « essai » ouvre toutes les écritures. */
export function estDossierEssaiPoseParLEquipe(a: {
  siren?: string | null;
  noteInterne: string | null;
}): boolean {
  return a.noteInterne !== null && a.noteInterne.startsWith(PREFIXE_NOTE_ESSAI);
}

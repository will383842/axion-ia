/**
 * Le LIEN SIGNÉ de l'e-mail « après notre échange » (chantier e-mail après l'échange, 2026-12-08).
 *
 *     https://axion-ia.com/apporteur/dossier/demande-contrat/<idFiche>/<signature>
 *
 * - domaine PROPRE `apporteur-demande-contrat` (jamais celui du lien personnel du dossier) ;
 * - charge = l'identifiant de la fiche candidat, en minuscules ; **aucune donnée personnelle**
 *   dans l'URL ;
 * - échéance signée de 60 jours (le dernier rappel part à J+5, la marge couvre une lecture tardive) ;
 * - la page ouverte par ce lien n'écrit RIEN : seul le bouton (POST) enregistre la demande.
 *
 * Module serveur léger (`node:crypto` via la fabrique) : ni Prisma, ni `next/headers`.
 */

import { fabriqueLienSigne } from "@/lib/security/lien-signe";
import { SITE_URL } from "@/lib/site-url";

/** Durée de validité du lien, en jours. */
export const VALIDITE_LIEN_DEMANDE_CONTRAT_JOURS = 60;

const LIEN = fabriqueLienSigne({
  domaine: "apporteur-demande-contrat",
  version: 1,
  cle: "axion-apporteur-demande-contrat",
});

const charge = (submissionId: string): string => submissionId.toLowerCase();

/** Le lien du bouton, ou `null` sans secret en production. */
export function lienDemandeContrat(submissionId: string, maintenant: Date): string | null {
  const expireA = Math.floor(
    (maintenant.getTime() + VALIDITE_LIEN_DEMANDE_CONTRAT_JOURS * 86_400_000) / 1000,
  );
  const signature = LIEN.signer(charge(submissionId), { expireA });
  if (signature === null) return null;
  return `${SITE_URL.replace(/\/+$/, "")}/apporteur/dossier/demande-contrat/${submissionId.toLowerCase()}/${signature}`;
}

/** `maintenantSecondes` : seulement pour les tests (secondes epoch). */
export function signatureDemandeValide(
  submissionId: string,
  signature: string,
  maintenantSecondes?: number,
): boolean {
  return LIEN.verifier(charge(submissionId), signature, {
    ...(maintenantSecondes !== undefined ? { maintenant: maintenantSecondes } : {}),
  });
}

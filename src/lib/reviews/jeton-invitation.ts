/**
 * Jeton d'une invitation à donner un avis (lot L0 du chantier « Avis »).
 *
 *   /fr/avis/donner/<idInvitation>/<jeton>         (clients)
 *   /fr/avis/collaborateur/<idInvitation>/<jeton>  (collaborateurs)
 *
 * - domaine PROPRE `avis-invitation` (jamais celui d'un autre lien signé) ;
 * - charge = identifiant de l'invitation (minuscules) ; l'échéance est TOUJOURS signée
 *   (`expire_at` de la ligne) : un jeton sans échéance est refusé ici ;
 * - ce module ne vérifie QUE la signature et l'échéance. À la lecture, l'appelant doit aussi
 *   exiger une ligne non utilisée, non révoquée, non expirée (`review_invitations`) ; la
 *   contrainte unique `invitation_id` garantit un seul avis par jeton ;
 * - aucune donnée de personne dans le jeton ni dans l'URL.
 *
 * Module serveur léger (`node:crypto` via la fabrique) : ni Prisma, ni `next/headers`.
 */

import { fabriqueLienSigne } from "@/lib/security/lien-signe";
import { SITE_URL } from "@/lib/site-url";

const LIEN = fabriqueLienSigne({
  domaine: "avis-invitation",
  version: 1,
  cle: "axion-avis-invitation",
});

const AVEC_ECHEANCE = /^\d{1,15}\.[A-Za-z0-9_-]{43}$/;

/** Le jeton d'une invitation valable jusqu'à `expireASecondes` (secondes epoch), ou `null` sans secret en production. */
export function signerInvitation(invitationId: string, expireASecondes: number): string | null {
  return LIEN.signer(invitationId.toLowerCase(), { expireA: expireASecondes });
}

/** `maintenantSecondes` : seulement pour les tests (secondes epoch). */
export function verifierInvitation(
  invitationId: string,
  jeton: string,
  maintenantSecondes?: number,
): boolean {
  if (!AVEC_ECHEANCE.test(jeton)) return false;
  return LIEN.verifier(invitationId.toLowerCase(), jeton, {
    ...(maintenantSecondes !== undefined ? { maintenant: maintenantSecondes } : {}),
  });
}

export type PublicInvitation = "client" | "collaborateur";

/** L'URL complète du lien d'avis. */
export function lienInvitation(
  publicCible: PublicInvitation,
  invitationId: string,
  jeton: string,
): string {
  const segment = publicCible === "client" ? "donner" : "collaborateur";
  return `${SITE_URL.replace(/\/+$/, "")}/fr/avis/${segment}/${invitationId.toLowerCase()}/${jeton}`;
}

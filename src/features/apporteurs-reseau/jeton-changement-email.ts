/**
 * Les LIENS SIGNÉS du changement d'adresse e-mail (plan `PLAN-CHANGEMENT-EMAIL-APPORTEUR-2026-12-12`, lot 2).
 *
 *     https://axion-ia.com/apporteur/dossier/email/<idDemande>/<signature>
 *
 * - domaine PROPRE `apporteur-email` (jamais celui du lien personnel `apporteur-dossier` ni celui du compte
 *   bancaire `apporteur-compte`) ;
 * - charge `<idDemande>:<apporteurId>:<action>:<empreinteAncienne>:<empreinteNouvelle>`, **sans `versionLien`** :
 *   couper le lien personnel ne coupe pas le lien « Ce n'est pas moi » ; les deux empreintes sont celles de la
 *   LIGNE : une ligne modifiée ne valide plus sa signature ;
 * - **ne contient jamais le jeton personnel** de l'espace ;
 * - « confirmer » porte une échéance signée de 24 h (celle de la demande) ; « opposer » n'en porte aucune : la
 *   durée de validité (7 jours après la confirmation) se lit en base.
 *
 * Module serveur léger (`node:crypto` via la fabrique) : ni Prisma, ni `next/headers`.
 */

import { fabriqueLienSigne } from "@/lib/security/lien-signe";
import { SITE_URL } from "@/lib/site-url";

import { echeanceConfirmation } from "./changement-email-regles";

const LIEN = fabriqueLienSigne({
  domaine: "apporteur-email",
  version: 1,
  cle: "axion-apporteur-email",
});

export interface EmpreintesDemande {
  readonly demandeId: string;
  readonly apporteurId: string;
  readonly ancienEmailHash: string;
  readonly nouvelEmailHash: string;
}

const charge = (d: EmpreintesDemande, action: "confirmer" | "opposer") =>
  `${d.demandeId.toLowerCase()}:${d.apporteurId.toLowerCase()}:${action}:${d.ancienEmailHash}:${d.nouvelEmailHash}`;

function url(demandeId: string, signature: string | null): string | null {
  if (signature === null) return null;
  return `${SITE_URL.replace(/\/+$/, "")}/apporteur/dossier/email/${demandeId.toLowerCase()}/${signature}`;
}

/** Le lien « Je confirme cette adresse » (échéance : 24 h après la demande), ou `null` sans secret en production. */
export function lienConfirmerChangementEmail(
  d: EmpreintesDemande,
  demandeeAt: Date,
): string | null {
  const expireA = Math.floor(echeanceConfirmation(demandeeAt).getTime() / 1000);
  return url(d.demandeId, LIEN.signer(charge(d, "confirmer"), { expireA }));
}

/** Le lien « Ce n'est pas moi » (sans échéance signée). */
export function lienOpposerChangementEmail(d: EmpreintesDemande): string | null {
  return url(d.demandeId, LIEN.signer(charge(d, "opposer")));
}

/** `maintenantSecondes` : seulement pour les tests (secondes epoch). */
export function signatureConfirmerEmailValide(
  d: EmpreintesDemande,
  signature: string,
  maintenantSecondes?: number,
): boolean {
  return LIEN.verifier(charge(d, "confirmer"), signature, {
    ...(maintenantSecondes !== undefined ? { maintenant: maintenantSecondes } : {}),
  });
}

export function signatureOpposerEmailValide(d: EmpreintesDemande, signature: string): boolean {
  return LIEN.verifier(charge(d, "opposer"), signature);
}

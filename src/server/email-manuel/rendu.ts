/**
 * Rendu d'un e-mail écrit à la main : UNE seule fonction pour l'aperçu de la console et pour le
 * gel qui précède l'envoi. Le worker n'a rien à rendre : il envoie le HTML figé que
 * l'administrateur a vu.
 */

import { createHash } from "node:crypto";

import { renderEmailTemplate } from "@/lib/email/templates";

export interface EntreeRendu {
  readonly objet: string;
  readonly corpsSource: string;
  readonly signature: string;
  /** Adresse du destinataire : le châssis en tire son lien d'opposition personnel. */
  readonly destinataire: string;
}

export interface RenduFige {
  readonly objet: string;
  readonly html: string;
  readonly texte: string;
}

export async function rendreEmailManuel(entree: EntreeRendu): Promise<RenduFige> {
  const { subject, html, text } = await renderEmailTemplate(
    "email-manuel",
    "fr",
    { objet: entree.objet, bodyMarkdown: entree.corpsSource, signature: entree.signature },
    { destinataire: entree.destinataire },
  );
  return { objet: subject, html, texte: text };
}

/**
 * Empreinte de ce que l'administrateur a sous les yeux : objet, HTML figé, pièces montrées.
 * L'envoi la redemande : si quelque chose a bougé depuis l'aperçu, rien ne part.
 */
export function empreinteApercu(
  objet: string,
  html: string,
  piecesIds: ReadonlyArray<string>,
): string {
  return createHash("sha256")
    .update(JSON.stringify([objet, html, [...piecesIds].sort()]))
    .digest("hex");
}

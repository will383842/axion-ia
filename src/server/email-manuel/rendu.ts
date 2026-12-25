/**
 * Rendu d'un e-mail écrit à la main : UNE seule fonction pour l'aperçu de la console et pour le
 * gel qui précède l'envoi. Le worker n'a rien à rendre : il envoie le HTML figé que
 * l'administrateur a vu.
 */

import { createHash } from "node:crypto";

import { adressesWeb } from "@/lib/email-manuel/composeur";
import { renderEmailTemplate } from "@/lib/email/templates";
import { LIENS_MAX_CORPS, LIENS_MAX_CORPS_SUITE } from "@/lib/email/templates/email-manuel";

export interface EntreeRendu {
  readonly objet: string;
  readonly corpsSource: string;
  readonly signature: string;
  /** Adresse du destinataire : le châssis en tire son lien d'opposition personnel. */
  readonly destinataire: string;
  readonly premierContact?: boolean;
  /** D'où vient l'adresse : requis au premier contact, sans adresse web. */
  readonly origineAdresse?: string | null | undefined;
}

export interface RenduFige {
  readonly objet: string;
  readonly html: string;
  readonly texte: string;
}

/** Un refus lisible : le message est montré tel quel à la personne qui écrit. */
export class RefusRendu extends Error {
  constructor(
    readonly refus: "liens" | "invalide",
    message: string,
  ) {
    super(message);
  }
}

export async function rendreEmailManuel(entree: EntreeRendu): Promise<RenduFige> {
  const premier = entree.premierContact === true;
  const origine = (entree.origineAdresse ?? "").trim();
  if (premier) {
    if (entree.destinataire.trim() === "") {
      throw new RefusRendu(
        "invalide",
        "Premier message sans destinataire : l'aperçu ne peut pas être préparé.",
      );
    }
    if (origine === "") {
      throw new RefusRendu(
        "invalide",
        "Premier message : précisez d'où vient l'adresse avant de continuer.",
      );
    }
    if (adressesWeb(origine, true).length > 0) {
      throw new RefusRendu(
        "invalide",
        "L'origine de l'adresse ne doit pas contenir d'adresse web.",
      );
    }
  }
  const max = premier ? LIENS_MAX_CORPS : LIENS_MAX_CORPS_SUITE;
  if (adressesWeb(entree.corpsSource).length > max) {
    throw new RefusRendu(
      "liens",
      max === 1
        ? "Au premier message, une seule adresse web est permise dans le texte."
        : `${max} adresses web au plus dans le texte.`,
    );
  }
  const { subject, html, text } = await renderEmailTemplate(
    "email-manuel",
    "fr",
    {
      objet: entree.objet,
      bodyMarkdown: entree.corpsSource,
      signature: entree.signature,
      ...(premier ? { premierContact: true, origineAdresse: origine } : {}),
    },
    { destinataire: entree.destinataire },
  );
  return { objet: subject, html, texte: text };
}

/**
 * Empreinte de ce que l'administrateur a sous les yeux : objet, HTML figé, destinataire, pièces.
 * L'envoi la redemande : si quelque chose a bougé depuis l'aperçu, rien ne part.
 */
export function empreinteApercu(
  objet: string,
  html: string,
  destinataireHash: string,
  piecesIds: ReadonlyArray<string>,
): string {
  return createHash("sha256")
    .update(JSON.stringify([objet, html, destinataireHash, [...piecesIds].sort()]))
    .digest("hex");
}

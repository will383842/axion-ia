/**
 * Depuis quelles fiches on écrit, et vers qui. Tout est relu en base à partir du couple
 * (type, identifiant) par `resoudreDestinataires` : rien ne vient du navigateur.
 *
 * Fiches ouvertes : client, contact, rendez-vous, apporteur, formateur, stagiaire.
 */

import { createHash } from "node:crypto";

import {
  ENTITES_DESTINATAIRE,
  resoudreDestinataires,
  type ChoixDestinataire,
  type EntiteDestinataire,
} from "./destinataires";
import { echec, type Echec } from "./commun";

export const ENTITES_OUVERTES = ENTITES_DESTINATAIRE;
export type EntiteOuverte = EntiteDestinataire;

export const estEntiteOuverte = (v: string): v is EntiteOuverte =>
  (ENTITES_OUVERTES as ReadonlyArray<string>).includes(v);

/** Une fiche client se lit par ses contacts ; les autres fiches portent une seule adresse. */
export const estFicheClient = (entiteType: string): boolean =>
  entiteType === "Client" || entiteType === "ClientContact";

/** Une adresse proposée au composeur : `adresseId` sert à la choisir. */
export type ChoixFiche = ChoixDestinataire & { readonly adresseId: string };

/**
 * Identifiant de l'adresse d'une fiche qui n'a pas de ligne `client_contact_adresses`. Il dépend de
 * l'empreinte : une adresse changée entre-temps n'est plus reconnue, rien ne part à la nouvelle.
 */
export function idAdresseDeLaFiche(
  entiteType: string,
  entiteId: string,
  empreinte: string,
): string {
  const h = createHash("sha256").update(`${entiteType}:${entiteId}:${empreinte}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}

export async function choixDeLaFiche(
  entiteType: string,
  entiteId: string,
): Promise<{ readonly ok: true; readonly choix: ReadonlyArray<ChoixFiche> } | Echec> {
  if (!estEntiteOuverte(entiteType)) return echec("type_ferme");
  const r = await resoudreDestinataires({ entiteType, entiteId });
  if (!r.ok) {
    return echec(r.motif === "aucune_adresse" ? "aucun_contact" : "inconnu", r.message);
  }
  const choix = r.choix.flatMap((c): ChoixFiche[] => {
    if (!estFicheClient(entiteType)) {
      return [{ ...c, adresseId: idAdresseDeLaFiche(entiteType, entiteId, c.empreinte) }];
    }
    return c.adresseId !== null && c.contactId !== null && c.clientId !== null
      ? [{ ...c, adresseId: c.adresseId }]
      : [];
  });
  return choix.length > 0 ? { ok: true, choix } : echec("aucun_contact");
}

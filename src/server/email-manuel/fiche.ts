/**
 * Depuis quelles fiches on écrit, et vers qui. Tout est relu en base à partir du couple
 * (type, identifiant) par `resoudreDestinataires` : rien ne vient du navigateur.
 *
 * Seuls les types ouverts par l'écran sont acceptés ici ; les autres (rendez-vous, apporteur,
 * formateur, stagiaire) sont refusés tant que leur fiche ne propose pas le bouton.
 */

import {
  resoudreDestinataires,
  type ChoixDestinataire,
  type EntiteDestinataire,
} from "./destinataires";
import { echec, type Echec } from "./commun";

export const ENTITES_OUVERTES = ["Client", "ClientContact"] as const;
export type EntiteOuverte = (typeof ENTITES_OUVERTES)[number];

export const estEntiteOuverte = (v: string): v is EntiteOuverte =>
  (ENTITES_OUVERTES as ReadonlyArray<string>).includes(v);

/** Une adresse de contact client : les deux identifiants sont présents. */
export type ChoixContact = ChoixDestinataire & {
  readonly adresseId: string;
  readonly contactId: string;
  readonly clientId: string;
};

export async function choixDeLaFiche(
  entiteType: string,
  entiteId: string,
): Promise<{ readonly ok: true; readonly choix: ReadonlyArray<ChoixContact> } | Echec> {
  if (!estEntiteOuverte(entiteType)) return echec("type_ferme");
  const r = await resoudreDestinataires({
    entiteType: entiteType as EntiteDestinataire,
    entiteId,
  });
  if (!r.ok) {
    return echec(r.motif === "aucune_adresse" ? "aucun_contact" : "inconnu", r.message);
  }
  const choix = r.choix.filter(
    (c): c is ChoixContact => c.adresseId !== null && c.contactId !== null && c.clientId !== null,
  );
  return choix.length > 0 ? { ok: true, choix } : echec("aucun_contact");
}

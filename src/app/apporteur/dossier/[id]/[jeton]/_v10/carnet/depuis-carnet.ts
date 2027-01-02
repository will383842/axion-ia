/** « Déclarer » depuis « Mon carnet » : la ligne désignée, lue dans SON carnet, pré-remplit la feuille. */

import { carnetOuvertPour } from "@/features/apporteurs-reseau/carnet/ouverture";
import { lireCarnet } from "@/features/apporteurs-reseau/carnet/service";
import { JETON_EMPRUNT } from "@/features/apporteurs-reseau/emprunt/jeton-emprunt";

import type { DepuisCarnet } from "../../DeclarationEntreprise";

export async function lireDepuisCarnet(
  apporteurId: string,
  jeton: string,
  listeId: string | undefined,
): Promise<DepuisCarnet | null> {
  if (!listeId || jeton === JETON_EMPRUNT) return null;
  // Un confort : une lecture en échec laisse la feuille vide, elle ne fait pas tomber la page.
  try {
    if (!(await carnetOuvertPour(apporteurId))) return null;
    const e = (await lireCarnet(apporteurId)).find((x) => x.id === listeId);
    if (!e) return null;
    return {
      siret: e.siret ?? "",
      denomination: e.entreprise,
      ville: e.ville ?? "",
      personnes: e.personnes.map(({ prenom, nom, fonction, email, telephone }) => ({
        prenom,
        nom,
        fonction,
        email,
        telephone,
      })),
    };
  } catch {
    return null;
  }
}

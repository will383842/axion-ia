/**
 * Pour qui « Trouver des entreprises » s'ouvre : interrupteur allumé ET contrat en vigueur en 2.13
 * (signée, ou mise en vigueur par l'avenant n° 4). Un contrat plus ancien attend l'avenant.
 * Lecture en échec ou signature illisible : fermé.
 */
import { contratEnVigueurParmi } from "../contrat-en-vigueur-parmi";
import type { DossierVue } from "../donnees";
import { annuaireActif } from "../interrupteur-annuaire";
import { etatDeLaPage } from "../signature-regles";

/** Liste EXPLICITE : une version suivante s'ajoute ici. */
const VERSIONS_AVEC_ANNUAIRE: readonly string[] = ["2.13"];

export async function annuaireOuvertPour(
  apporteurId: string,
  maintenant: Date = new Date(),
): Promise<boolean> {
  return (
    annuaireActif() &&
    (await contratEnVigueurParmi(
      apporteurId,
      VERSIONS_AVEC_ANNUAIRE,
      "apporteur-annuaire-ouverture",
      maintenant,
    ))
  );
}

/** Les conditions de `accesAnnuaire` : un onglet qui mènerait à un 404 n'est pas rendu. */
export const annuaireOuvert = async (
  dossier: Pick<DossierVue, "id" | "statut" | "restreint">,
): Promise<boolean> =>
  !dossier.restreint &&
  etatDeLaPage(dossier.statut) === "signe" &&
  (await annuaireOuvertPour(dossier.id));

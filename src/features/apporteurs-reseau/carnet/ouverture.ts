/**
 * Pour qui le carnet s'ouvre : interrupteur allumé ET contrat EN VIGUEUR qui le prévoit (article 7.9,
 * version 2.13, signée ou mise en vigueur par l'avenant n° 4). Sans cet article, rien ne couvre
 * l'hébergement des contacts. Lecture en échec ou signature illisible : fermé.
 */
import { contratEnVigueurParmi } from "../contrat-en-vigueur-parmi";
import { carnetActif } from "../interrupteur-carnet";

/** Liste EXPLICITE : une version suivante s'ajoute ici. */
const VERSIONS_AVEC_CARNET: readonly string[] = ["2.13"];

export async function carnetOuvertPour(
  apporteurId: string,
  maintenant: Date = new Date(),
): Promise<boolean> {
  return (
    carnetActif() &&
    (await contratEnVigueurParmi(
      apporteurId,
      VERSIONS_AVEC_CARNET,
      "apporteur-carnet-ouverture",
      maintenant,
    ))
  );
}

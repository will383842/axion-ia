/**
 * `/fr/catalogue` est-il ouvert ? Clé `catalogue` à « ancienne » : la page renvoie vers /fr/formations ; elle sort
 * alors du plan du site, du recensement, du pied de page, des fichiers llms, d'IndexNow et des liens des autres pages.
 * Module pur, imports relatifs : lu aussi par les scripts de `scripts/`.
 */
import { REFONTE, type ChoixRefonte } from "./pages";

export function catalogueOuvert(): boolean {
  return (REFONTE.pages.catalogue as ChoixRefonte) === "nouvelle";
}

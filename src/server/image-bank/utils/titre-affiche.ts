// Titre AFFICHÉ d'une image : une seule fonction pour le H1 de la fiche, le `name` du
// JSON-LD (fiche et liste) et le nom montré dans les grilles. Elle délègue à la règle de
// `title.ts` (qui décide, par exemple, si un logo garde la marque) : aucune règle recopiée ici.

import { cleanImageTitle } from "./title";

type CleanImageTitleSuivantLeType = (titre: string, options?: { logo?: boolean }) => string;

/** `module` = module de l'image (`image.module`) ; « logo » = image dont le nom est la marque. */
export function titreAffiche(titre: string, image: { module?: string | null } = {}): string {
  const nettoyer = cleanImageTitle as CleanImageTitleSuivantLeType;
  return nettoyer(titre, { logo: image.module === "logo" });
}

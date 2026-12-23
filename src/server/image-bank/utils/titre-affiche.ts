// Titre AFFICHÉ d'une image : une seule fonction pour le H1 et le `<title>` de la fiche, le `name` du
// JSON-LD (fiche et liste) et le nom montré dans les grilles. Elle délègue à la règle de
// `title.ts` (qui décide, par exemple, si un logo garde la marque) : aucune règle recopiée ici.

import { marqueEntiere } from "@/lib/galerie/typographie";
import { cleanImageTitle, IMAGE_TITLE_MAX_LENGTH } from "./title";

type CleanImageTitleSuivantLeType = (titre: string, options?: { logo?: boolean }) => string;

/** `module` = module de l'image (`image.module`) ; « logo » = image dont le nom est la marque. */
export function titreAffiche(titre: string, image: { module?: string | null } = {}): string {
  const nettoyer = cleanImageTitle as CleanImageTitleSuivantLeType;
  const propre = nettoyer(titre, { logo: image.module === "logo" });
  // Charte § 0 : « Axion-IA.com », jamais « Axion-IA » seul. Même limite que `ficheMarquee` : un titre
  // n'est pas allongé au-delà de sa longueur cible.
  const marque = marqueEntiere(propre);
  return marque.length > IMAGE_TITLE_MAX_LENGTH ? propre : marque;
}

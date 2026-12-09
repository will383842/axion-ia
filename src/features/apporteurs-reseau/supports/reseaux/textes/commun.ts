/** Phrases partagées du parcours (plan § 7) et adaptation des étapes à la personne. Pur. */
import type { EtapeParcours, PersonneKit, ReseauKit } from "../types";

export const ENTETE_FACULTATIF =
  "Facultatif. Faites-le si vous le souhaitez, à votre rythme, un réseau à la fois.";

export const TITRE_CARTE_TEXTE = "Votre texte, le même partout";

/** Remplace `{url}`, `{urlCourte}`, `{nom}` dans un texte de parcours. */
export function remplirVariables(texte: string, p: PersonneKit): string {
  return texte
    .replaceAll("{urlCourte}", p.urlCourte)
    .replaceAll("{url}", p.url)
    .replaceAll("{nom}", p.nom);
}

/** Les étapes d'un réseau, adaptées à la personne (le lien de SA page à la place des variables). */
export function parcoursPour(
  r: Pick<ReseauKit, "etapes">,
  p: PersonneKit,
): readonly EtapeParcours[] {
  return r.etapes.map((e) => ({
    ...e,
    titre: remplirVariables(e.titre, p),
    texte: remplirVariables(e.texte, p),
  }));
}

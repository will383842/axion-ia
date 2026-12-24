/**
 * Nom à l'écran du champ d'une modification (`seo_modifications.champ`). Les codes viennent de
 * plusieurs tâches (propositions, titres des pages fixes, retraits du plan) : une seule table.
 * Un code inconnu s'affiche tel quel, jamais un libellé deviné.
 */
const LIBELLES: Readonly<Record<string, string>> = {
  metaTitle: "Titre dans Google",
  title: "Titre dans Google",
  metaDescription: "Description dans Google",
  description: "Description dans Google",
  body: "Texte de l'article",
  alt: "Texte de remplacement d'une image",
  retrait_du_plan: "Retrait du plan du site",
  exclusion_plan: "Retrait du plan du site",
  correction: "Correction",
  redirection_301: "Redirection",
};

export const libelleChampModifie = (champ: string): string => LIBELLES[champ] ?? champ;

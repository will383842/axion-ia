/**
 * Textes de la galerie v2027 (maquettes `40-actualites-connaissances/maquette-galerie.html` et
 * `50-images-partage/maquette-galerie-fiche.html`). Les images, leurs crédits et leurs licences viennent de la base ;
 * ici : le cadre éditorial. Aucun prix, aucune durée.
 */
export const TITRE_GALERIE_2027 = "Banque d’images IA, CC BY 4.0 sauf réservées · Axion-IA.com";

export const DESCRIPTION_GALERIE_2027 =
  "Illustrations sur l’IA en entreprise, réutilisables sous licence CC BY 4.0, hors logos et images réservées. Images faites par IA : aucune licence annoncée.";

export const BREF_GALERIE_2027 =
  "La banque d’images d’Axion-IA.com propose des illustrations pour parler de l’IA en entreprise. Elles sont réutilisables sous licence CC BY 4.0, hors logos et images réservées, à condition de citer le crédit affiché sur la page de chaque image. Les images faites par IA n’annoncent aucune licence.";

/** H1 du hub nu : licence et exception (60 caractères au plus), jamais « libres de droits » (décision du 22/12/2026). */
export const H1_GALERIE_2027 = {
  avant: "Banque d’images sur l’IA, ",
  accent: "CC BY 4.0",
  apres: " sauf images réservées",
} as const;

export const PASTILLE_GALERIE_2027 = "CC BY 4.0, hors logos et images réservées";

/** Rubrique des logos : jamais « CC BY ». */
export const PASTILLE_LOGOS_2027 = "Tous droits réservés · presse et citation";

export const OG_ALT_GALERIE_2027 = "Banque d’images sur l’IA, Axion-IA.com";

/** Les trois gestes de la licence (maquette) : réutiliser, créditer, adapter. */
export const LICENCE_2027 = [
  {
    titre: "Réutiliser",
    texte:
      "Une image CC BY 4.0 sert en réunion, dans un article ou sur votre site, même à titre commercial.",
  },
  {
    titre: "Créditer",
    texte: "Copiez le crédit affiché sur la page de l’image, avec le lien.",
  },
  {
    titre: "Adapter",
    texte:
      "Vous pouvez modifier une image CC BY 4.0, en le signalant. Logos et images à droits réservés exceptés.",
  },
] as const;

export const FAQ_GALERIE_2027 = [
  {
    q: "Puis-je utiliser ces images pour mon entreprise ?",
    r: "Oui, y compris pour un usage commercial, si la licence indiquée sur la page de l’image est CC BY 4.0. Citez alors l’auteur : reprenez le crédit affiché, avec un lien vers la page. Les logos d’Axion-IA.com et les images à droits réservés sont exclus.",
  },
  {
    q: "Puis-je modifier une image ?",
    r: "Oui, si la licence indiquée sur sa page est CC BY 4.0. Citez l’auteur et indiquez que vous l’avez modifiée.",
  },
  {
    q: "Où trouver le crédit à citer ?",
    r: "Sur la page de chaque image, sous le visuel. Copiez-le tel quel, avec le lien vers la page de l’image, et ne le modifiez pas.",
  },
  {
    q: "Les logos sont-ils libres ?",
    r: "Non. Les logos d’Axion-IA.com et les images à droits réservés sont exclus de la licence. Ils sont signalés sur la page de l’image concernée.",
  },
] as const;

/** Rubriques proposées en pastilles (même liste que l'ancienne page). */
export const RUBRIQUES_2027 = [
  "audits",
  "implementations",
  "interventions",
  "un-a-un",
  "graphique",
  "logo",
  "proposition",
] as const;

export const FIN_GALERIE_2027 = { avant: "Des images, puis ", accent: "des actes" } as const;
export const FIN_FICHE_2027 = {
  avant: "Une image pour ",
  accent: "votre",
  apres: " présentation ?",
} as const;

export const SCENE_GALERIE_2027 = "/refonte/pages/ressources/scene-coaching.svg";
export const SCENE_ALT_2027 = "Illustration : deux personnes qui échangent à un bureau";

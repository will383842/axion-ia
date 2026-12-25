/**
 * Textes de la liste des actualités v2027 (maquette `40-actualites-connaissances/maquette-actualites.html`).
 * Les brèves elles-mêmes viennent de la base ; ici : le cadre éditorial. Aucun prix, aucune durée.
 */
export const TITRE_ACTUALITES_2027 = "Actualités IA pour dirigeants : l’essentiel · Axion-IA.com";

export const DESCRIPTION_ACTUALITES_2027 =
  "Les nouveautés de l’IA qui comptent pour un dirigeant, expliquées sans jargon. Chaque brève cite sa source et porte sa date. Pas d’effet de mode.";

export const BREF_ACTUALITES_2027 =
  "Axion-IA.com sélectionne les nouveautés de l’IA qui comptent pour un dirigeant d’entreprise, d’association ou de collectivité, et les explique sans jargon. Chaque brève cite sa source d’origine, sa date de publication et sa date de mise à jour.";

export const METHODE_ACTUALITES_2027 = [
  {
    titre: "Une source par brève",
    texte: "Le lien vers l’origine est toujours donné.",
    picto: "coche",
  },
  { titre: "Expliqué sans jargon", texte: "Des mots simples, pour décider.", picto: "aide" },
  {
    titre: "Ce que ça change pour vous",
    texte: "Chaque brève finit par un point concret.",
    picto: "balance",
  },
] as const;

export const FAQ_ACTUALITES_2027 = [
  {
    q: "À quelle fréquence les actualités IA sont-elles publiées ?",
    r: "Une sélection paraît régulièrement, sans rythme imposé : nous publions quand une nouveauté mérite l’attention d’un dirigeant, pas pour remplir une page. Chaque brève porte sa date de publication et sa date de mise à jour, pour que vous sachiez immédiatement ce qui est récent.",
  },
  {
    q: "Ces actualités sont-elles sourcées ?",
    r: "Oui. Chaque brève cite la source d’origine avec un lien vers elle, pour que vous puissiez vérifier par vous-même. Quand une information n’est pas confirmée ou reste une annonce d’éditeur, la brève le dit clairement, sans la présenter comme un fait établi.",
  },
  {
    q: "Pour qui est conçue cette veille ?",
    r: "Pour les dirigeants d’entreprises, d’associations, de collectivités et d’organisations qui veulent suivre l’IA sans y passer leurs soirées. Chaque terme technique est expliqué.",
  },
  {
    q: "Comment suivre les actualités d’Axion-IA.com ?",
    r: "Par le flux RSS de cette page, dans le lecteur de votre choix, ou en revenant ici. Les analyses plus longues sont sur le blog.",
  },
] as const;

/** Rédaction assistée par une IA : mention gardée sur chaque brève (registre : transparence). */
export const MENTION_IA_2027 =
  "Brève rédigée avec l’aide d’une IA générative, puis contrôlée avant publication.";

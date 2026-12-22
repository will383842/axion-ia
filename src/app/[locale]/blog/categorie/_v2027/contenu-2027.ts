/**
 * Textes de la vue d'ensemble des rubriques du blog v2027 (/fr/blog/categorie), « l'éventail ».
 * Chaque rubrique est présentée par la question du dirigeant, puis par ce qu'il y gagne ; le libellé de la rubrique
 * vient du registre (`RUBRIQUES_BLOG_2027`). Aucun prix, aucune durée, aucun chiffre de gain.
 */
export const CHEMIN_RUBRIQUES = "/blog/categorie";
export const TITRE_META_RUBRIQUES = "Rubriques du blog IA en entreprise";
export const DESCRIPTION_META_RUBRIQUES =
  "Les cinq rubriques du blog d’Axion-IA.com : audit, formations, mise en place, coaching et sites web. Partez de votre question de dirigeant.";

export const H1_RUBRIQUES = {
  avant: "Rubriques du blog : partez de ",
  accent: "votre question",
} as const;
export const APPUI_RUBRIQUES = "Cinq entrées, de vos marges à votre site web.";
export const BREF_RUBRIQUES_2027 =
  "Le blog d’Axion-IA.com est rangé en cinq rubriques : audit, formations, mise en place, coaching et sites web. Chacune part d’une question de dirigeant sur ses marges, ses charges ou son chiffre d’affaires, et réunit les articles qui y répondent.";

/** Par rubrique : la question du dirigeant, puis le gain visé. */
export const QUESTIONS_RUBRIQUES: Readonly<Record<string, { question: string; gain: string }>> = {
  "blog-audits-ia": {
    question: "Où part ma marge ?",
    gain: "Repérer le travail qui pèse sur chaque ligne de vos comptes.",
  },
  "blog-formations-ia": {
    question: "Mon équipe peut-elle produire plus ?",
    gain: "Plus d’activité sans recruter.",
  },
  "blog-implementations-ia": {
    question: "Que ne plus faire à la main ?",
    gain: "Devis, relances, dossiers : des charges allégées.",
  },
  "blog-coaching-1-to-1": {
    question: "Par où commencer, moi ?",
    gain: "Décider quoi garder et quoi confier.",
  },
  "blog-sites-web-augmentes": {
    question: "Mon site m’amène-t-il des clients ?",
    gain: "Une réponse à chaque demande, du chiffre d’affaires en plus.",
  },
};

export const FAQ_RUBRIQUES = [
  {
    q: "Comment choisir une rubrique ?",
    r: "Partez de votre question : voir où part votre marge (audit), faire produire plus à vos équipes (formations), ne plus faire une tâche à la main (mise en place), être accompagné comme dirigeant (coaching), ou gagner des clients par votre site. Si vous hésitez, commencez par le guide IA.",
  },
  {
    q: "Les articles sont-ils classés par date ?",
    r: "Dans chaque rubrique, les articles les plus récents sont en premier, et la date de mise à jour est visible. La page d’accueil du blog garde le classement général, de l’article le plus récent au plus ancien.",
  },
  {
    q: "Pour qui sont écrits ces articles ?",
    r: "Pour les dirigeants d’entreprise, de la personne seule à la PME, et pour ceux d’associations, de fédérations, de collectivités et d’administrations. Aucune connaissance technique n’est nécessaire : l’IA y est un moyen, le sujet est votre activité.",
  },
] as const;

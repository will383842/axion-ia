/**
 * Phrases des raisons montrées à Will dans l'examen avant mise en ligne : une phrase fixe par code, jamais le
 * texte d'un modèle. Module neutre (aucun nom de la chaîne de rédaction). Les mots interdits de la charte
 * n'y figurent pas (un test le vérifie) ; le mot « IA » n'y parle jamais de la façon dont la page est écrite.
 */

import { FAQ_REPONSE_MIN_CARACTERES, PRESENTATION_MIN_CARACTERES } from "./bornes";

/** Codes de l'étage 0 (interdits). Liste fermée, reprise telle quelle par `gardes.ts`. */
export const CODES_GARDE = [
  "accord_publication",
  "apercu_en_cours",
  "consentement_image",
  "photo_a_valider",
  "refus_page",
  "retrait_effacement",
  "siren",
  "coordonnee",
  "lien_reseau",
  "mot_interdit",
  "mention_ia",
  "prix",
] as const;
export type CodeGarde = (typeof CODES_GARDE)[number];

const GABARIT = " (à corriger dans le code du site, pas dans la page)";

export const PHRASES_RAISONS = {
  // Étage 0
  accord_publication: "L'accord de publication v2 n'est pas enregistré.",
  apercu_en_cours: "La personne n'a pas encore validé son aperçu.",
  consentement_image: "Le consentement à l'image n'est pas enregistré.",
  photo_a_valider:
    "La photo n'est pas encore validée : « Valider et mettre en ligne » la valide en même temps.",
  refus_page: "La personne a dit ne pas souhaiter de page.",
  retrait_effacement: "Un retrait ou un effacement est demandé.",
  siren: "Un numéro SIREN ou SIRET apparaît dans la page.",
  // Les examens d'avant « lien_reseau » portent ce code pour un simple lien : la phrase vaut pour les deux.
  coordonnee:
    "Une coordonnée apparaît dans la page : e-mail ou téléphone (sur un ancien examen, ce peut être un lien, LinkedIn, Instagram ou Facebook).",
  lien_reseau: "Un lien, ou le nom de LinkedIn, Instagram ou Facebook, apparaît dans la page.",
  mot_interdit: "Un mot interdit par la charte apparaît dans la page.",
  mention_ia: "Une mention sur la façon dont le texte a été écrit apparaît dans la page.",
  prix: "Un prix, un montant ou une commission apparaît dans la page.",
  // SEO, moitié code
  seo_titre_long: `Le titre de la page dépasse 60 caractères${GABARIT}.`,
  seo_meta_longue: `La description de la page dépasse 155 caractères${GABARIT}.`,
  seo_h1: `La page n'a pas exactement un titre principal conforme${GABARIT}.`,
  seo_saut_hn: `Un niveau de titre est sauté dans la page${GABARIT}.`,
  seo_lien_interne: `Un lien interne de la page est incorrect ou manque${GABARIT}.`,
  seo_non_indexable:
    "Google ne pourra pas afficher cette page : voir la raison donnée juste dessous.",
  seo_texte_propre: "La part de texte écrit par la personne est trop faible dans la page.",
  seo_paragraphe_long: "{Section} : un paragraphe dépasse 40 mots (charte).",
  seo_phrase_longue: "{Section} : une phrase dépasse 25 mots.",
  seo_section_maigre: `{Section} : le texte est court (moins de ${PRESENTATION_MIN_CARACTERES} caractères).`,
  seo_motcle_absent:
    "{Section} : le mot-clé principal du plan local n'est ni dans le titre, ni dans la description, ni dans la présentation.",
  seo_lieu_tete:
    "{Section} : le lieu affiché n'apparaît ni dans le titre, ni dans la description, ni dans la présentation.",
  seo_motcle_bourrage: "{Section} : le mot-clé principal revient trop souvent dans les textes.",
  seo_maillage_zone: "Le lien vers la page de la région de la personne manque.",
  // SEO, moitié modèle
  seo_sujet_flou: "{Section} : la première phrase ne dit pas clairement de quoi parle la section.",
  seo_lieu_absent: "{Section} : le lieu de la personne n'y est pas cité.",
  seo_secteur_imprecis: "{Section} : un secteur est nommé de façon vague, sans son nom exact.",
  seo_repetition: "{Section} : un même mot revient trop souvent.",
  seo_jargon: "{Section} : un mot technique n'est pas expliqué.",
  seo_promesse_implicite: "{Section} : une phrase peut se lire comme une promesse.",
  // GEO, moitié code
  geo_reponse_courte: `La réponse courte du haut de la page n'a pas la bonne longueur${GABARIT}.`,
  geo_faq_balisage: `Le balisage des questions fréquentes ne correspond pas à la page${GABARIT}.`,
  geo_entites_jsonld: `Les données structurées ne correspondent pas à la page${GABARIT}.`,
  geo_dates: `La date de mise à jour manque dans la page${GABARIT}.`,
  geo_reponse_faq_longue: "{Section} : la réponse dépasse 80 mots.",
  geo_reponse_faq_courte: `{Section} : la réponse fait moins de ${FAQ_REPONSE_MIN_CARACTERES} caractères.`,
  // GEO, moitié modèle
  geo_debut_sans_reponse:
    "{Section} : la réponse à la question n'arrive pas dès la première phrase.",
  geo_pronom_flou: "{Section} : une phrase ne se comprend pas sans la phrase d'avant.",
  geo_entite_implicite: "{Section} : un métier, un secteur ou un outil n'est pas nommé.",
  geo_hors_sujet: "{Section} : le texte ne répond pas à la question posée.",
  geo_non_attribuable: "{Section} : un avis général n'est pas porté par la personne.",
  geo_contradiction: "Deux sections se contredisent : à vérifier avec la personne.",
  // Images, moitié code
  img_absente: "Aucune photo réelle validée : la page sortirait avec un avatar.",
  img_alt: `Le texte alternatif de la photo n'est pas celui du gabarit${GABARIT}.`,
  img_legende: `La légende de la photo n'est pas celle du gabarit${GABARIT}.`,
  img_nom_fichier: `Le nom du fichier de la photo n'est pas celui du gabarit${GABARIT}.`,
  img_formats: `Un format d'image manque ou les dimensions ne correspondent pas${GABARIT}.`,
  img_objet: `Les données structurées de la photo sont incomplètes${GABARIT}.`,
  img_nettete: "La photo est floue ou trop petite.",
  img_partage: `L'image de partage de la page est absente${GABARIT}.`,
  // Images, moitié vision
  img_pas_un_portrait: "La photo n'est pas un portrait de face ou de trois quarts.",
  img_plusieurs_personnes: "La photo montre plusieurs personnes.",
  img_texte_incruste: "La photo porte du texte, un logo ou un filigrane.",
  img_cadrage: "Le visage est coupé, trop petit ou décentré sur la photo.",
  img_lumiere: "La photo est en contre-jour ou le visage est dans l'ombre.",
  // Fidélité (lot 10)
  fid_fait_absent:
    "{Section} : un fait daté, chiffré ou nommé n'est dans aucune réponse de la personne.",
  // Arbitre
  arb_ton: "Le ton de la page n'est pas assez direct, concret et chaleureux.",
  arb_incoherence: "Des passages de la page ne vont pas bien ensemble.",
  arb_lecture_difficile: "La page est difficile à lire d'un trait.",
  arb_mineurs_cumules: "Plusieurs petites remarques s'ajoutent les unes aux autres.",
  arb_autre: "Une autre remarque de la relecture : voir la précision ci-dessous.",
} as const satisfies Record<string, string>;

export type CodeRaison = keyof typeof PHRASES_RAISONS;

export const CODES_RAISONS = Object.keys(PHRASES_RAISONS) as CodeRaison[];

export function estCodeRaison(code: string): code is CodeRaison {
  return Object.prototype.hasOwnProperty.call(PHRASES_RAISONS, code);
}

/**
 * La phrase d'un code. `section` : nom lisible de la section (« Présentation »…), requis par les phrases qui
 * commencent par « {Section} » ; absent ou inconnu, on écrit « Une section ». Un code inconnu rend `null`.
 */
export function phraseDeRaison(code: string, section?: string): string | null {
  if (!estCodeRaison(code)) return null;
  const nom = section !== undefined && section.trim() !== "" ? section.trim() : "Une section";
  return PHRASES_RAISONS[code].replaceAll("{Section}", nom);
}

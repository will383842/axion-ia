/**
 * Bornes de l'examen d'une page avant mise en ligne. Un test les fige : en changer une demande une décision.
 * Module neutre (aucun nom de la chaîne de rédaction).
 */
export const REPRISES_MAX = 2;
export const SECTIONS_PAR_REPRISE_MAX = 4;
export const CODES_PAR_SECTION_MAX = 3;
export const DUREE_EXAMEN_MAX_MIN = 10;
export const EXAMEN_PERIME_APRES_MIN = 15;
/** Un passage `a_valider` répété ne vide pas le plafond : au-delà, seul « Relancer l'examen » lance. */
export const EXAMENS_AUTO_PAR_FICHE_ET_MOIS = 2;

/** Seuils des mesures (charte : paragraphes de 40 mots, phrases de 25 mots ; titre 60, méta 155). */
export const MOTS_PARAGRAPHE_MAX = 40;
export const MOTS_PHRASE_MAX = 25;
export const TITRE_MAX = 60;
export const META_MAX = 155;
export const PRESENTATION_MIN_CARACTERES = 300;
export const FAQ_REPONSE_MAX_MOTS = 80;
export const FAQ_REPONSE_MIN_MOTS = 15;
export const REPONSE_COURTE_MIN_MOTS = 40;
export const REPONSE_COURTE_MAX_MOTS = 60;

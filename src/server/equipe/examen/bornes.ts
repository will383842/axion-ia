/**
 * Bornes de l'examen d'une page avant mise en ligne. Un test les fige : en changer une demande une décision.
 * Module neutre (aucun nom de la chaîne de rédaction).
 */
import { MINIMUMS_MA_PAGE_V2 } from "@/lib/equipe/donnees/questionnaires";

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
/** Les minimums du formulaire « Ma page » : une page qu'il accepte n'est jamais signalée « trop courte ». */
export const PRESENTATION_MIN_CARACTERES = MINIMUMS_MA_PAGE_V2.presentation;
export const FAQ_REPONSE_MAX_MOTS = 80;
/** Le plus petit minimum des réponses reprises dans la FAQ. */
export const FAQ_REPONSE_MIN_CARACTERES = MINIMUMS_MA_PAGE_V2.pourquoi_axion;
export const REPONSE_COURTE_MIN_MOTS = 40;
export const REPONSE_COURTE_MAX_MOTS = 60;

/**
 * « Ma page web » (lot 6) : l'anti-boucle du chef. Pas de petit plafond de coût (décision de Will : la qualité d'abord) ;
 * seulement des cycles de reprise bornés et un plafond de coût par page, haut, vérifié AVANT chaque appel.
 */
/** Nouveaux cycles complets du chef (reprise + examen), en plus des `REPRISES_MAX` internes de l'examen. */
export const CYCLES_CHEF_MAX = 2;
/** Coût maximal d'une page préparée par le chef (dollars), toutes étapes confondues. */
export const COUT_PAGE_MAX_USD = 5;
/**
 * ESTIMATION prudente (pas un maximum garanti) du coût d'une étape (rédaction, reprise ou examen avec ses reprises
 * internes), pour décider AVANT d'appeler le modèle. Le vrai garde-fou de dépense reste le coût RÉEL cumulé, relu avant
 * chaque étape, et `verifierPlafonds` (plafond par page et par mois, plafond du mois).
 */
export const COUT_ETAPE_ESTIME_USD = 1.0;
/** Une préparation « en cours » plus vieille que cela est tenue pour perdue (même ordre que `EXAMEN_PERIME_APRES_MIN`). */
export const CHEF_PERIME_APRES_MIN = 30;
/** Après ce délai sans publication, l'apporteur lit « un dernier regard de l'équipe d'Axion-IA.com ». */
export const DERNIER_REGARD_APRES_H = 48;

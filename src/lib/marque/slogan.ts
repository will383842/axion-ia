/**
 * Slogan d'Axion-IA.com : la SEULE source, en DEUX longueurs, reprise partout (pied de page, pages,
 * e-mails, données structurées, manifeste).
 * Texte seul, aucune dépendance : importable d'un composant, d'un contenu, d'un générateur ou d'un script.
 * Charte : `docs/charte/CHARTE-AXION-IA-COM.md`, § 2 « Slogan unique, le même partout (22/12/2026) ».
 * On ne recopie jamais ces phrases à la main : on importe la constante. Les apostrophes sont typographiques (’).
 */

/** Slogan COURT : là où la place manque (en-tête d'e-mail, bandeau, sous-titre). */
export const SLOGAN_AXION_COURT = "Nous transformons votre entreprise. L’IA est le moyen.";

/** Slogan LONG (pied de page, à propos, là où il y a la place) : il finit par le slogan court. */
export const SLOGAN_AXION_LONG = `Des résultats dans vos comptes, pas des promesses d’IA. ${SLOGAN_AXION_COURT}`;

/** Début de la ligne d'information, avant le lien vers les régions (espace finale comprise). */
export const LIGNE_INFO_AXION_AMORCE = "Partout en France, dans vos locaux : ";

/** Libellé du lien de la ligne d'information (mène à `/implantations`). */
export const LIGNE_INFO_AXION_LIEN = "toutes nos régions";

/** Ligne d'information placée sous le slogan. */
export const LIGNE_INFO_AXION = `${LIGNE_INFO_AXION_AMORCE}${LIGNE_INFO_AXION_LIEN}`;

/** Slogan court en anglais. */
export const SLOGAN_AXION_COURT_EN = "We transform your business. AI is the means.";

/** Slogan long en anglais : il finit par le slogan court. */
export const SLOGAN_AXION_LONG_EN = `Results in your accounts, not AI promises. ${SLOGAN_AXION_COURT_EN}`;

/** Début de la ligne d'information en anglais, avant le lien (espace finale comprise). */
export const LIGNE_INFO_AXION_EN_AMORCE = "Everywhere in France, on your premises: ";

/** Libellé du lien de la ligne d'information en anglais. */
export const LIGNE_INFO_AXION_EN_LIEN = "all our regions";

/** Ligne d'information en anglais. */
export const LIGNE_INFO_AXION_EN = `${LIGNE_INFO_AXION_EN_AMORCE}${LIGNE_INFO_AXION_EN_LIEN}`;

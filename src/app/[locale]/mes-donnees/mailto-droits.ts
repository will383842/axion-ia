/**
 * Lien e-mail « exercer un droit » de « Mes données », partagé par la page actuelle et la page 2027.
 * Hors de `_v2027/` : la page actuelle ne doit jamais importer ce dossier statiquement.
 */
export const MAIL = "contact@axion-ia.com";

const OBJET = "Exercer un droit sur mes données";
const CORPS = "Bonjour,\r\n\r\nDroit demandé : \r\nNom : \r\nAdresse e-mail concernée : \r\n";

/** Message préparé pour exercer un droit (objet et corps à compléter). */
export const MAILTO_DROITS = `mailto:${MAIL}?subject=${encodeURIComponent(OBJET)}&body=${encodeURIComponent(CORPS)}`;

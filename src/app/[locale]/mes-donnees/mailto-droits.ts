/** Message préparé pour exercer un droit (objet et corps à compléter). Page actuelle et v2027. */
const OBJET = "Exercer un droit sur mes données";
const CORPS = "Bonjour,\r\n\r\nDroit demandé : \r\nNom : \r\nAdresse e-mail concernée : \r\n";

export const MAILTO_DROITS = `mailto:contact@axion-ia.com?subject=${encodeURIComponent(OBJET)}&body=${encodeURIComponent(CORPS)}`;

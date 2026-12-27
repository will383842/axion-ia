/** Textes de « Mes données » v2027 (les délais et la CNIL sont ceux de la page actuelle). */
export const MAIL = "contact@axion-ia.com";

const OBJET = "Exercer un droit sur mes données";
const CORPS = "Bonjour,\r\n\r\nDroit demandé : \r\nNom : \r\nAdresse e-mail concernée : \r\n";

/** Message préparé pour exercer un droit (objet et corps à compléter). */
export const MAILTO_DROITS = `mailto:${MAIL}?subject=${encodeURIComponent(OBJET)}&body=${encodeURIComponent(CORPS)}`;

export const DROITS: ReadonlyArray<readonly [string, string]> = [
  ["Droit d’accès", "Obtenir une copie de toutes vos données traitées."],
  ["Droit de rectification", "Corriger les données inexactes ou incomplètes."],
  ["Droit d’effacement", "Supprimer vos données (sauf obligations légales)."],
  [
    "Droit à la portabilité",
    "Recevoir vos données dans un format structuré, lisible par une machine.",
  ],
  ["Droit d’opposition", "Vous opposer au traitement à tout moment."],
  ["Droit à la limitation", "Geler le traitement le temps d’une vérification."],
];

export const ETAPES: ReadonlyArray<readonly [string, string]> = [
  [
    "Vous écrivez",
    `Pour exercer un droit, écrivez à ${MAIL} avec votre identité (copie pièce d’identité acceptée).`,
  ],
  ["Nous répondons", "Réponse sous 30 jours conformément à l’art. 12 RGPD."],
  [
    "Sinon, la CNIL",
    "En cas de réponse insatisfaisante, vous pouvez saisir la CNIL (Commission Nationale de l’Informatique et des Libertés — www.cnil.fr) ou l’autorité équivalente de votre État membre UE.",
  ],
];

export const LIENS = [
  { href: "/rgpd", label: "RGPD" },
  { href: "/politique-confidentialite", label: "Politique de confidentialité" },
  { href: "/sous-processeurs", label: "Sous-traitants" },
  { href: "/desabonnement", label: "Désabonnement" },
  { href: "/preferences-cookies", label: "Préférences cookies" },
] as const;

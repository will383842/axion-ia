/**
 * Textes de la page du robot. Chaque fait vient du code du CRM (dépôt `axion-crm-pro`) :
 * on n'ajoute rien ici qui n'y soit pas prouvé (ni rythme, ni délai de réponse, ni durée de conservation).
 */
export const MAIL = "contact@axion-ia.com";

/** En-tête `User-Agent`, valeur par défaut de `AgentCollecte` (CRM). */
export const NOM_COMPLET = "AxionCRM/1.0 (+https://axion-ia.com; contact@axion-ia.com)";

export const REFUS = "User-agent: AxionCRM\nDisallow: /";

export const USAGES: ReadonlyArray<readonly [string, string]> = [
  ["Trouver un site", "Il cherche et vérifie le site web d’une entreprise ou d’un média."],
  ["Relever des coordonnées", "Il relève les adresses e-mail et les numéros de téléphone publiés."],
  ["Préparer la prospection", "Ces informations servent à la prospection d’Axion-IA.com."],
];

export const LU: ReadonlyArray<string> = [
  "La page d’accueil.",
  "Les pages « contact » et « mentions légales ».",
  "Les pages « à propos » ou « équipe », et les noms et fonctions de dirigeants qu’elles publient.",
  "Les communiqués et les actualités.",
  "Le plan du site (sitemap).",
];

export const NON_LU: ReadonlyArray<string> = [
  "Les adresses que votre fichier robots.txt lui interdit.",
  "Votre site, si votre fichier robots.txt répond par une erreur du serveur.",
  "Les images, les vidéos et les polices de caractères.",
];

export const LIENS = [
  { href: "/politique-confidentialite", label: "Politique de confidentialité" },
  { href: "/mes-donnees", label: "Mes données" },
] as const;

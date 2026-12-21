/**
 * Contenu de « Visibilité entreprise » v2027 (maquette 51 « maquette-visibilite-entreprise », FICHE-SEO § 8). Texte public :
 * garde des valeurs interdites. Rien n'est publié sans l'accord écrit de l'entreprise (CGV, article 37.1) ; la présentation
 * fait partie des avantages de la Journée IA. Aucun logo client, aucun avis, aucune image preuve.
 */
export const CHEMIN = "/visibilite-entreprise";
export const DATE_MAJ_ISO = "2026-12-19";
export const DATE_MAJ_LISIBLE = "19 décembre 2026";

export const TITRE_META = "Votre entreprise présentée sur Axion-IA.com";
export const DESCRIPTION_META =
  "Avec la Journée IA, votre entreprise est présentée sur Axion-IA.com, avec un lien vers votre site. Sur accord écrit de votre part.";

export const SURTITRE = "Avec la Journée IA";
export const H1 = { avant: "Votre entreprise présentée ", accent: "sur Axion-IA.com" } as const;
export const APPUI = "Avec un lien vers votre site.";
export const EN_BREF =
  "Avec la Journée IA, votre entreprise est présentée sur Axion-IA.com, avec un lien vers votre site. Rien n’est publié sans votre accord écrit. La présentation fait partie des avantages de la Journée IA.";
export const PUCES = [
  "Votre entreprise présentée",
  "Un lien vers votre site",
  "Sur accord écrit",
] as const;
export const BOUTON_APPEL = "Réserver un appel";
export const BOUTON_ECRIRE = "Écrire un message";

export const FENETRE = {
  alt: "Exemple de présentation d’une entreprise sur Axion-IA.com",
  adresse: "axion-ia.com/…",
  nom: "Votre entreprise",
  sous: "Présentée sur Axion-IA.com",
  lien: "Votre site",
  exemple: "Exemple de présentation",
} as const;

export const TITRE_TROIS = { avant: "En trois ", accent: "temps" } as const;
export const ETAPES = [
  {
    titre: "Vous faites la Journée IA",
    appui: "La présentation en fait partie.",
    icone: "etincelle",
  },
  {
    titre: "Vous donnez votre accord",
    appui: "Par écrit, avant toute publication.",
    icone: "stylo",
  },
  {
    titre: "On publie",
    appui: "Votre entreprise, avec un lien vers votre site.",
    icone: "drapeau",
  },
] as const;

export const TITRE_LIENS = { avant: "Pour ", accent: "aller", apres: " plus loin" } as const;
export const TUILES = [
  {
    href: "/fr/journee-ia",
    titre: "La Journée IA",
    appui: "Audit le matin, formation l’après-midi",
    icone: "etincelle",
  },
  {
    href: "/fr/audit",
    titre: "L’audit IA",
    appui: "Où l’IA vous fait gagner du temps",
    icone: "audit",
  },
  { href: "/fr/un-a-un", titre: "Le Coaching IA", appui: "Une journée à deux", icone: "personnes" },
  {
    href: "/fr/implementation",
    titre: "La mise en place",
    appui: "L’IA branchée sur vos outils",
    icone: "engrenage",
  },
] as const;

export const TITRE_FAQ = { avant: "Vos ", accent: "questions" } as const;
export const FAQ_ID = "faq-visibilite";
export const FAQ: ReadonlyArray<{ q: string; r: string }> = [
  {
    q: "En quoi consiste la présentation de mon entreprise ?",
    r: "Votre entreprise est présentée sur Axion-IA.com, avec un lien vers votre site.",
  },
  {
    q: "Faut-il mon accord pour être présenté ?",
    r: "Oui. Rien n’est publié sans votre accord écrit (conditions générales, article 37.1).",
  },
  {
    q: "Cela fait-il partie de la Journée IA ?",
    r: "Oui : la présentation de votre entreprise fait partie des avantages de la Journée IA.",
  },
];
export const LIENS_FAQ = [
  { href: "/fr/conditions-generales", nom: "Conditions générales" },
  { href: "/fr/journee-ia", nom: "La Journée IA" },
] as const;

export const FINAL = {
  titre: "Une journée, une entreprise présentée.",
  appui: "Un échange, en visio ou par téléphone, gratuit et sans engagement.",
  bouton: "Réserver un appel",
  lien: { href: "/fr/journee-ia", nom: "Voir la Journée IA" },
} as const;

export const FIL = [
  { nom: "Accueil", href: "/" },
  { nom: "La Journée IA", href: "/journee-ia" },
  { nom: "Visibilité entreprise", href: CHEMIN },
] as const;

/**
 * Contenu du « Score IA TPE-PME » v2027 (maquette 39 « maquette-score », FICHE-SEO § 1). Texte public : garde des valeurs
 * interdites. Nom public : « Score IA TPE-PME » ; « Diagnostic IA » désigne l'appel et n'apparaît JAMAIS ici.
 * Le texte de la méthode, de l'Observatoire, de la FAQ et du retrait vient de `content/score-ia-pme/textes.ts` (source unique).
 */
export const CHEMIN = "/diagnostic";
export const NOM = "Score IA TPE-PME";
export const DATE_MAJ_ISO = "2026-12-19";
export const DATE_MAJ_LISIBLE = "19 décembre 2026";

export const TITRE_META = "Score IA TPE-PME : test de maturité IA · Axion-IA.com";
export const DESCRIPTION_META =
  "Où en est votre entreprise avec l’IA ? Le Score IA TPE-PME : 15 questions, un score sur 100 et votre niveau, calculés dans votre navigateur, sans e-mail.";

/** Titre : le gain d'abord (où gagner), puis la tâche (voir), le moyen (l'outil) reste dans la pastille. */
export const H1_AVANT = "Voyez où votre entreprise peut gagner en ";
export const H1_ACCENT = "productivité";
export const APPUI = "15 questions. Un score sur 100. Sans e-mail.";
export const LIEN_METHODE = { href: "#methode", nom: "Voir la méthode" } as const;
export const SCORE_VIDE = {
  signe: "?",
  sur: "sur 100",
  legende: "Votre score, calculé chez vous",
} as const;
export const EN_BREF =
  "Le Score IA TPE-PME est un questionnaire gratuit de 15 questions qui situe la maturité d’une entreprise face à l’IA, de zéro à cent, selon sept critères. Il se calcule dans votre navigateur, sans e-mail ni compte.";
export const PUCES = ["Sans e-mail", "Calculé chez vous", "Gratuit"] as const;
export const BOUTON = "Commencer";
export const MICRO_BOUTON = "Répondez selon votre situation d’aujourd’hui.";
export const SANS_SCRIPT =
  "Le questionnaire demande JavaScript. Sans lui, la méthode et la formule restent lisibles plus bas.";

export const TITRE_CRITERES = { avant: "Sept critères, ", accent: "cent points" } as const;
export const NOTE_CRITERES = {
  unite: "points",
  total: "Plus un critère pèse, plus il compte dans votre score.",
  lien: "Toute la formule, réponse par réponse",
} as const;
export const TITRE_NIVEAUX = { avant: "Quatre niveaux, pour savoir ", accent: "où agir" } as const;
export const APPUI_NIVEAUX =
  "Votre score vous place sur cette règle. Vous voyez ensuite où agir en premier.";

export const TITRE_COMMENT = { avant: "Comment ça ", accent: "marche" } as const;
export const ETAPES = [
  { titre: "Vous répondez", appui: "Selon votre situation d’aujourd’hui.", icone: "stylo" },
  {
    titre: "Le score se calcule",
    appui: "Dans votre navigateur, sans compte.",
    icone: "engrenage",
  },
  { titre: "Vous voyez où agir", appui: "Votre niveau, critère par critère.", icone: "drapeau" },
] as const;

export const TITRE_OBSERVATOIRE = { avant: "L’Observatoire de ", accent: "l’IA" } as const;
export const SOUS_TITRE_OBSERVATOIRE = "Facultatif. Rien ne part sans votre accord.";
export const RESUME_METHODE = "Méthode et formule";
export const RESUME_RETRAIT = "Retirer mes réponses";

export const TITRE_FAQ = { avant: "Vos ", accent: "questions" } as const;
export const FAQ_ID = "faq-score";

export const FINAL = {
  titre: { avant: "Et si on regardait ", accent: "ensemble", apres: " ?" },
  appui: "Un échange, en visio ou par téléphone, gratuit et sans engagement.",
  bouton: "Réserver un appel",
  lien: { href: "/fr/contact", nom: "Une question ? Nous écrire" },
} as const;

export const LIENS_FAQ = [
  { href: "/fr/observatoire-ia", nom: "L’Observatoire de l’IA" },
  { href: "/fr/politique-confidentialite#observatoire-ia", nom: "Politique de confidentialité" },
] as const;

export const FIL = [
  { nom: "Accueil", href: "/" },
  { nom: NOM, href: CHEMIN },
] as const;

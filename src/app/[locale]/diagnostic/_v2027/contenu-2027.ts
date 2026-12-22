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

export const H1_APRES = "Où en est votre entreprise avec l’";
export const H1_ACCENT = "IA";
export const APPUI = "15 questions. Un score de 0 à 100.";
export const EN_BREF =
  "Le Score IA TPE-PME est un questionnaire gratuit de 15 questions qui situe la maturité d’une entreprise face à l’IA, de zéro à cent, selon sept critères. Il se calcule dans votre navigateur, sans e-mail ni compte.";
export const PUCES = ["Sans e-mail", "Calculé chez vous", "Gratuit"] as const;
export const BOUTON = "Commencer";
export const MICRO_BOUTON = "Répondez selon votre situation d’aujourd’hui.";
export const SANS_SCRIPT =
  "Le questionnaire demande JavaScript. Sans lui, la méthode et la formule restent lisibles plus bas.";

export const TITRE_COMMENT = { avant: "Comment ça ", accent: "marche" } as const;
export const ETAPES = [
  { titre: "Vous répondez", icone: "stylo" },
  { titre: "Le score se calcule", icone: "engrenage" },
  { titre: "Vous voyez où agir", icone: "drapeau" },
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

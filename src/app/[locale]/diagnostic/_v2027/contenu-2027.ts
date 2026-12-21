/**
 * Contenu du « Score IA TPE-PME » v2027 (maquette 39-isolees-erreurs-landings/maquette-score.html, FICHE-SEO § 1).
 * Les textes de méthode, de formule, de FAQ et de l'Observatoire viennent de `content/score-ia-pme/textes.ts` (source
 * unique, reprise telle quelle) ; ce fichier ne porte que ce qui change de la v2027.
 * ⛔ Nom public : « Score IA TPE-PME » ; « Diagnostic IA » désigne l'appel et n'apparaît jamais ici.
 */
import { PREMIER_CONTACT } from "@/content/offre";
import { DESCRIPTION_PAGE, ECRANS, NOM_PUBLIC } from "@/content/score-ia-pme/textes";

export const CHEMIN = "/diagnostic";
export const DATE_MAJ_ISO = "2026-12-19";
export const DATE_MAJ_LISIBLE = "19 décembre 2026";

export { NOM_PUBLIC };
/** Titre qui porte déjà la marque : posé en `title.absolute`. */
export const TITRE_META = `${NOM_PUBLIC} : test de maturité IA · Axion-IA.com`;
export const DESCRIPTION_META = DESCRIPTION_PAGE;

export const H1 = {
  avant: "Où en est votre entreprise avec l’",
  accent: "IA",
  apres: " ?",
} as const;
export const APPUI = "15 questions. Un score sur 100.";
/** « En bref » citable : 40 mots au plus (norme N10). */
export const EN_BREF =
  "Le Score IA TPE-PME est un questionnaire gratuit de 15 questions qui situe la maturité d’une entreprise face à l’IA, de zéro à cent, selon sept critères. Il se calcule dans votre navigateur, sans e-mail ni compte.";
export const CHIFFRES = ["Sans e-mail", "Calculé chez vous", "Gratuit"] as const;
export const BOUTON_COMMENCER = "Commencer";
export const MICRO_COMMENCER = "Répondez selon votre situation d’aujourd’hui.";
export const SANS_SCRIPT =
  "Le questionnaire demande JavaScript. Sans lui, la méthode et la formule restent lisibles plus bas.";

export const TITRE_QUESTIONNAIRE = "Le questionnaire";
export const TITRE_COMMENT = { avant: "Comment ça ", accent: "marche" } as const;
export const ETAPES = ["Vous répondez", "Le score se calcule", "Vous voyez où agir"] as const;
export const RESUME_METHODE = "Méthode et formule";

export const TITRE_OBSERVATOIRE = { avant: "L’Observatoire de ", accent: "l’IA" } as const;
export const APPUI_OBSERVATOIRE = "Facultatif. Rien ne part sans votre accord.";
export const RESUME_RETRAIT = "Retirer mes réponses";

export const TITRE_FAQ = { avant: "Vos ", accent: "questions" } as const;
export const FAQ_ID = "faq-score";

export const FINAL = {
  titre: { avant: "Et si on regardait ", accent: "ensemble", apres: " ?" },
  appui: `${PREMIER_CONTACT.charAt(0).toUpperCase()}${PREMIER_CONTACT.slice(1)}.`,
  bouton: "Réserver un appel",
  lien: "Une question ? Nous écrire",
} as const;

/** Sorties de l'écran de résultat : mêmes que celles d'`ECRANS`, sauf l'appel (jamais « Diagnostic IA », jamais de durée). */
export const SORTIES = {
  roi: ECRANS.sorties.roi,
  journee: ECRANS.sorties.journee,
  appel: {
    titre: "Réserver un appel",
    texte: `${PREMIER_CONTACT.charAt(0).toUpperCase()}${PREMIER_CONTACT.slice(1)}.`,
  },
} as const;

export const FIL = [
  { nom: "Accueil", href: "/" },
  { nom: NOM_PUBLIC, href: CHEMIN },
] as const;

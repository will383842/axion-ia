/**
 * Contenu du « Questionnaire du Baromètre » v2027 (maquette 51, FICHE-SEO § 9). `noindex, nofollow`, aucun JSON-LD.
 * Texte public : garde des valeurs interdites, pour ce fichier. ⚠️ Volontairement NON touchés, car ils portent le
 * consentement : `TEXTE_CONSENTEMENT`, la mention d'information (`RGPD`) et les questions viennent de
 * `content/barometre-questionnaire/textes.ts` (source unique). Changer un mot du consentement impose un nouveau
 * numéro de version : décision de Williams, pas d'un habillage.
 */
export const CHEMIN = "/questionnaire-barometre-ia-2027";
export const TITRE_META = "Questionnaire du Baromètre IA 2027 · Axion-IA.com";
export const DESCRIPTION_META =
  "Questionnaire du Baromètre 2027 de l’IA dans les entreprises : 14 questions fermées et 2 questions ouvertes, 5 minutes au plus, réponses anonymes.";

export const SURTITRE = "Baromètre 2027 · 5 minutes";
export const H1 = { avant: "L’IA dans les entreprises\u00a0: ", accent: "votre avis" } as const;
export const APPUI = "14 questions fermées, 2 questions ouvertes.";
export const EN_BREF =
  "Questionnaire du Baromètre 2027 de l’IA dans les entreprises : 14 questions fermées et 2 questions ouvertes, 5 minutes au plus. Vos réponses sont anonymes : ni nom, ni entreprise, ni coordonnées. Elles servent uniquement à des statistiques. Vous pouvez les retirer à tout moment avec votre code de retrait.";
export const PUCES = ["Réponses anonymes", "5 minutes au plus", "Retrait avec un code"] as const;
export const RESUME_INFO = "Mention d’information (RGPD)";
export const TITRE_QUESTIONS = "Les questions";
export const ALERTE_FERME = "Le questionnaire n’est pas ouvert pour le moment.";

export const FIL = [
  { nom: "Accueil", href: "/" },
  { nom: "Baromètre 2027", href: "/observatoire-ia" },
  { nom: "Questionnaire", href: CHEMIN },
] as const;

/** Premier écran « le cadran » : bouton, lien discret, étiquettes du cadran, titre du bloc d'information. */
export const BOUTON = "Répondre aux questions";
export const LIEN_RETRAIT = "Retirer mes réponses";
export const CADRAN = { temps: "5 minutes au plus", nombre: "16", unite: "questions" } as const;
export const TITRE_INFO = { avant: "Ce que deviennent ", accent: "vos réponses" } as const;

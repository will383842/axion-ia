/**
 * Contenu du « Questionnaire du Baromètre » v2027 (maquette 51, FICHE-SEO § 9). `noindex, nofollow`, aucun JSON-LD.
 * Texte public : garde des valeurs interdites, pour ce fichier. ⚠️ Volontairement NON touchés, car ils portent le
 * consentement : `TEXTE_CONSENTEMENT`, la mention d'information (`RGPD`) et les questions viennent de
 * `content/barometre-questionnaire/textes.ts` (source unique). Changer un mot du consentement impose un nouveau
 * numéro de version : décision de Williams, pas d'un habillage.
 *
 * Reprise du 22/12/2026 (grille de qualité) : l'idée de la page est un baromètre dont la mesure est « en cours de
 * relevé ». Aucun résultat n'est annoncé ni chiffré : les seuls nombres sont la durée et le compte des questions,
 * déjà écrits dans `textes.ts` (`DUREE`).
 */
export const CHEMIN = "/questionnaire-barometre-ia-2027";
export const TITRE_META = "Questionnaire du Baromètre IA 2027 · Axion-IA.com";
export const DESCRIPTION_META =
  "Questionnaire du Baromètre 2027 de l’IA dans les entreprises : 14 questions fermées et 2 questions ouvertes, 5 minutes au plus, réponses anonymes.";

export const SURTITRE = "Baromètre 2027 · 5 minutes";
/**
 * Titre en trois lignes FIXES (une entrée = une ligne, jamais recoupée) : le titre garde la même hauteur avant et
 * après l'arrivée de la police, donc rien ne bouge sous lui (CLS 0).
 */
export const H1 = [
  { texte: "Cinq minutes pour" },
  { texte: "dire ", accent: "où en est l’IA" },
  { texte: "dans votre entreprise" },
] as const;
export const APPUI = "14 questions fermées, 2 questions ouvertes, réponses anonymes.";
export const EN_BREF =
  "Questionnaire du Baromètre 2027 de l’IA dans les entreprises : 14 questions fermées et 2 questions ouvertes, 5 minutes au plus. Vos réponses sont anonymes : ni nom, ni entreprise, ni coordonnées. Elles servent uniquement à des statistiques. Vous pouvez les retirer à tout moment avec votre code de retrait.";

/** Bouton du premier écran : il descend vers les questions (ancre de la page, aucun lien sortant). */
export const BOUTON = "Commencer le questionnaire";
export const BOUTON_FERME = "Voir l’ouverture";
export const LIEN_INFO = "Mention d’information (RGPD)";

/** Le cadran du premier écran : la mesure n'est pas encore faite, on ne montre aucun résultat. */
export const CADRAN = {
  alt: "Un baromètre dont l’aiguille cherche encore sa mesure, posé devant une feuille de questionnaire",
  releve: "Relevé en cours",
  etiquettes: ["Anonyme", "5 minutes au plus"],
} as const;

export const TITRE_REPERES = { avant: "Trois repères avant de ", accent: "répondre" } as const;
export const REPERES = [
  { mot: "Anonyme", appui: "Ni nom, ni entreprise, ni coordonnées.", icone: "verrou" },
  { mot: "5 minutes", appui: "14 questions fermées, 2 questions ouvertes.", icone: "horloge" },
  { mot: "Retirable", appui: "À tout moment, avec votre code de retrait.", icone: "retour" },
] as const;
export const RESUME_INFO = "Mention d’information (RGPD)";

export const TITRE_QUESTIONS = { avant: "Les ", accent: "questions" } as const;
/** Colonne graduée : les quatre parties du questionnaire (libellés lus de `textes.ts`), puis l'envoi. */
export const COLONNE = {
  titre: "Quatre parties, un envoi",
  fin: "Envoi, puis votre code de retrait",
} as const;
export const ALERTE_FERME = "Le questionnaire n’est pas ouvert pour le moment.";

export const FIL = [
  { nom: "Accueil", href: "/" },
  { nom: "Baromètre 2027", href: "/observatoire-ia" },
  { nom: "Questionnaire", href: CHEMIN },
] as const;

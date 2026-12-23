/**
 * Contenu de « Confirmation de la lettre » v2027 (maquette 39 « maquette-confirmations », type `newsletter`). Trois états lus
 * dans l'URL : à confirmer (`?token=`), réussi (`?statut=ok|deja`), erreur. Rien de personnel n'entre ni ne sort : seul le
 * jeton, déjà dans l'URL, est reposé dans le formulaire de confirmation (inchangé). Texte public : garde des valeurs interdites.
 */
import { CADENCE_LETTRE } from "@/content/guide-ia-formulaire";

export const CHEMIN = "/confirmation/newsletter";
export const TITRE_META = "Confirmation de la lettre · Axion-IA.com";
export const DESCRIPTION_META = "Confirmation de votre inscription à la lettre d’Axion-IA.com.";

const cadence = CADENCE_LETTRE.fr.charAt(0).toLowerCase() + CADENCE_LETTRE.fr.slice(1);
export const CADENCE_MINUSCULE = cadence;

export const SURTITRE = "La lettre d’Axion-IA.com";

export const ERREURS = {
  missing_token: "Lien invalide.",
  invalid_token: "Lien expiré ou déjà utilisé.",
  unsubscribed: "Cette adresse s’est désinscrite de la lettre.",
  internal: "Erreur interne : réessayez plus tard.",
} as const;
export type CodeErreur = keyof typeof ERREURS;

export const A_CONFIRMER = {
  titre: { a: "Confirmez votre", b: "inscription" },
  appui: "Un clic sur le bouton, et c’est fait.",
  bouton: "Confirmer mon inscription",
  /** Ce que la lettre engage, en deux repères (la cadence vient de `guide-ia-formulaire`). */
  reperes: [CADENCE_LETTRE.fr, "Désinscription en un clic dans chaque e-mail."],
  micro:
    "Vous n’avez rien demandé ? Fermez simplement cette page : sans ce clic, votre adresse n’est pas inscrite.",
} as const;

export const REUSSI = {
  ok: { a: "Inscription", b: "confirmée" },
  deja: { a: "Inscription", b: "déjà enregistrée" },
  appui: `Merci. Vous recevrez nos prochains envois : ${cadence}`,
} as const;

export const ERREUR = {
  titre: { a: "Cette inscription n’a pas pu être", b: "confirmée" },
  guide: "Vous veniez chercher le guide IA entreprise\u00a0? Il vous est envoyé par e-mail.",
  bouton: "Demander le guide",
  href: "/fr/guide-ia",
} as const;

export const GUIDE = {
  titre: "Votre guide IA entreprise",
  bouton: "Télécharger le guide (PDF)",
  format: "pages au format PDF",
  sujets: [
    "Usages concrets",
    "Coûts réels",
    "Retour sur investissement",
    "Gouvernance",
    "Écueils à éviter",
  ],
  conseil: "Commencez par la page 5 : l’essentiel en une page.",
} as const;

export const PRESSE = {
  titre: { avant: "Envie d’en ", accent: "parler", apres: "\u00a0?" },
  bouton: "Réserver un appel",
  href: "/fr/appel",
  micro: "Un échange, en visio ou par téléphone, gratuit et sans engagement.",
} as const;
export const TITRE_ATTENDANT = { avant: "En attendant, ", accent: "parcourez" } as const;
export const TUILES = [
  {
    href: "/fr/journee-ia",
    titre: "La Journée IA",
    appui: "Audit le matin, formation l’après-midi",
    icone: "etincelle",
  },
  { href: "/fr/faq", titre: "Questions fréquentes", appui: "Les réponses courtes", icone: "aide" },
  { href: "/fr/blog", titre: "Blog", appui: "Exemples et conseils", icone: "stylo" },
] as const;
export const RETOUR = { href: "/fr", nom: "Retour à l’accueil" } as const;
export const FIL = [{ nom: "Accueil" }, { nom: "Confirmation de la lettre" }] as const;

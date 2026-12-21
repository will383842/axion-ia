/**
 * Contenu de « Demande de devis » v2027 (maquette 39-isolees-erreurs-landings/maquette-devis.html, FICHE-SEO § 2).
 * Texte public : passe la garde des valeurs interdites. Le prix de la Journée IA vient de `offre.ts`, jamais tapé ici.
 * ⛔ Retirés de l'ancienne page : « Williams vous recontactera », « IA Custom », « packs annuels », `OrderAction` / `Order`.
 */
import type { PageRefonte } from "@/lib/refonte/pages";
import { PREMIER_CONTACT, prixJourneeIa } from "@/content/offre";

/**
 * Clé d'interrupteur, ABSENTE de `pages.ts` tant que la page est éteinte (clé inconnue = ancienne page, aperçu admin seul).
 * À l'allumage (PR à part) : ajouter `"demande-devis": "ancienne"` dans `REFONTE.pages`, puis la passer à « nouvelle ».
 */
export const CLE = "demande-devis" as unknown as PageRefonte;
export const CHEMIN = "/demande-devis";
export const DATE_MAJ_ISO = "2026-12-19";
export const DATE_MAJ_LISIBLE = "19 décembre 2026";

export const TITRE_META = "Demande de devis IA sur mesure · Axion-IA.com";
export const DESCRIPTION_META =
  "Un projet de mise en place sur mesure ? Décrivez-le en quatre champs : une personne de l’équipe Axion-IA.com vous répond par e-mail avec un devis écrit.";

export const SURTITRE = "Devis sur mesure";
export const H1 = {
  avant: "Votre projet ",
  accent: "sur mesure",
  apres: ", chiffré pour vous",
} as const;
export const APPUI = "Décrivez-le. Un spécialiste de l’équipe Axion-IA.com vous répond.";

/** « En bref » citable : 40 mots au plus (norme N10). */
export const EN_BREF =
  "Pour une mise en place sur mesure (tâches qui se font toutes seules, IA branchée sur vos outils, projet de plusieurs services), décrivez votre besoin en quatre champs. Une personne de l’équipe Axion-IA.com lit votre demande et vous répond par e-mail, puis un devis écrit est établi pour votre cas.";

export const FRISE: ReadonlyArray<{ titre: string; icone: string }> = [
  { titre: "Vous décrivez", icone: "stylo" },
  { titre: "Nous étudions", icone: "personnes" },
  { titre: "Votre proposition chiffrée", icone: "courrier" },
];

export const TITRE_FORMULAIRE = "Votre demande";
export const FORMULAIRE = {
  libelleMessage: "Votre projet",
  placeholderMessage: "Ce que vous voulez mettre en place, dans quel service.",
  titreSucces: "Demande reçue.",
  texteSucces: "Une personne de l’équipe vous répond par e-mail.",
} as const;

export const TITRE_AVANT = {
  avant: "Pas encore de projet ",
  accent: "précis",
  apres: " ?",
} as const;
export const AVANT: ReadonlyArray<{ href: string; titre: string; appui: string; icone: string }> = [
  {
    href: "/fr/journee-ia",
    titre: "La Journée IA",
    appui: "Audit le matin, formation l’après-midi",
    icone: "audit",
  },
  {
    href: "/fr/appel",
    titre: "Réserver un appel",
    appui: `${PREMIER_CONTACT.charAt(0).toUpperCase()}${PREMIER_CONTACT.slice(1)}.`,
    icone: "calendrier",
  },
  {
    href: "/fr/implementation",
    titre: "La mise en place",
    appui: "Ce que nous installons chez vous",
    icone: "engrenage",
  },
  {
    href: "/fr/contact",
    titre: "Nous écrire",
    appui: "Une question avant de décrire",
    icone: "courrier",
  },
];

export const TITRE_FAQ = { avant: "Avant de ", accent: "demander" } as const;
export const FAQ_ID = "faq-devis";
export const FAQ: ReadonlyArray<{ q: string; r: string }> = [
  {
    q: "Pour quels projets faire une demande de devis ?",
    r: "Pour une mise en place sur mesure : tâches qui se font toutes seules, IA branchée sur vos outils ou projet de plusieurs services. Chaque devis est écrit pour votre cas.",
  },
  {
    q: "Qui lit ma demande ?",
    r: "Une personne de l’équipe Axion-IA.com lit chaque demande et vous répond par e-mail, avec le contexte de votre projet, pour que vous n’ayez pas à tout répéter ensuite.",
  },
  {
    q: "Dois-je commencer par la Journée IA ?",
    r: `C’est souvent le bon point de départ : l’audit chiffre vos gains, tâche par tâche, et recommande la mise en place la plus utile. Le prix est de ${prixJourneeIa("fr")}, dans vos locaux, partout en France.`,
  },
  {
    q: "Que deviennent mes informations ?",
    r: "Elles ne servent qu’à traiter votre demande : aucune revente, aucun profilage publicitaire. Vous pouvez demander leur suppression à tout moment, depuis la page « Mes données ».",
  },
];

/** Liens sous la FAQ (la FAQ du socle est en texte seul). */
export const LIENS_FAQ: ReadonlyArray<{ href: string; nom: string }> = [
  { href: "/fr/mes-donnees", nom: "Mes données" },
  { href: "/fr/politique-confidentialite", nom: "Politique de confidentialité" },
];

export const FIL = [
  { nom: "Accueil", href: "/" },
  { nom: "Demande de devis", href: CHEMIN },
] as const;

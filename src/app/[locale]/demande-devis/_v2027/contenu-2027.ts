/**
 * Contenu de « Demande de devis » v2027 (maquette 39, FICHE-SEO § 2). Texte public : passe la garde des valeurs interdites.
 * ⛔ Retiré de l'ancienne page : « Williams vous recontactera » (une personne de l'équipe répond), « IA Custom », « packs
 * annuels » (offres non publiques), JSON-LD `OrderAction`/`Order` (aucune commande n'existe : c'est une demande).
 * Le prix de la Journée IA vient de `pricing.ts` par `prixJourneeIa` : jamais écrit ici.
 */
import { prixJourneeIa } from "@/content/offre";

export const CHEMIN = "/demande-devis";
export const DATE_MAJ_ISO = "2026-12-19";
export const DATE_MAJ_LISIBLE = "19 décembre 2026";

export const TITRE_META = "Demande de devis IA sur mesure · Axion-IA.com";
export const DESCRIPTION_META =
  "Un projet de mise en place sur mesure ? Décrivez-le : une personne de l’équipe Axion-IA.com vous répond par e-mail avec un devis écrit.";
export const NOM_JSONLD = "Demande de devis · mise en place sur mesure";

export const H1 = {
  avant: "Votre projet ",
  accent: "sur mesure",
  apres: ", chiffré pour vous",
} as const;
export const APPUI = "Décrivez-le. Un spécialiste de l’équipe Axion-IA.com vous répond.";
export const EN_BREF =
  "Pour une mise en place sur mesure (tâches qui se font toutes seules, IA branchée sur vos outils, projet de plusieurs services), décrivez votre besoin. Une personne de l’équipe Axion-IA.com lit votre demande et vous répond par e-mail, puis un devis écrit est établi pour votre cas.";
export const TITRE_FORMULAIRE = "Votre demande";

export const FRISE = [
  { titre: "Vous décrivez", icone: "stylo" },
  { titre: "Nous étudions", icone: "loupe" },
  { titre: "Votre proposition chiffrée", icone: "euro" },
] as const;

export const TITRE_AVANT = { avant: "Pas encore de projet ", accent: "précis" } as const;
export const TUILES = [
  {
    href: "/fr/journee-ia",
    titre: "La Journée IA",
    appui: "Audit le matin, formation l’après-midi",
    icone: "etincelle",
  },
  {
    href: "/fr/appel",
    titre: "Réserver un appel",
    appui: "Un échange, en visio ou par téléphone, gratuit et sans engagement",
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
] as const;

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
    r: "Elles ne servent qu’à traiter votre demande : aucune revente, aucun profilage publicitaire. Vous pouvez demander leur suppression à tout moment, depuis la page Mes données.",
  },
];
export const LIENS_FAQ = [
  { href: "/fr/mes-donnees", nom: "Mes données et leur suppression" },
  { href: "/fr/politique-confidentialite", nom: "Politique de confidentialité" },
] as const;

export const FIL = [
  { nom: "Accueil", href: "/" },
  { nom: "Demande de devis", href: CHEMIN },
] as const;

/** Confirmation (`/demande-devis/confirmation`) : `noindex, follow`, aucun JSON-LD (fiche § 5). */
export const CHEMIN_CONFIRMATION = "/demande-devis/confirmation";
export const TITRE_META_CONFIRMATION = "Demande reçue · Axion-IA.com";
export const DESCRIPTION_META_CONFIRMATION =
  "Votre demande de devis a bien été reçue par Axion-IA.com. Une personne de l’équipe vous répond par e-mail.";
export const CONFIRMATION = {
  titre: { a: "Demande", b: "reçue" },
  appui: "Une personne de l’équipe vous répond par e-mail.",
  etapes: ["Reçue", "Lue par l’équipe", "Réponse par e-mail"],
  icones: ["etincelle", "personnes", "courrier"],
  presse: {
    bouton: "Réserver un appel",
    href: "/fr/appel",
    micro: "Envie d’en parler ? Un échange, en visio ou par téléphone, gratuit et sans engagement.",
  },
  titreAttendant: { avant: "En attendant, ", accent: "parcourez" },
  tuiles: [
    {
      href: "/fr/journee-ia",
      titre: "La Journée IA",
      appui: "Audit le matin, formation l’après-midi",
      icone: "etincelle",
    },
    {
      href: "/fr/faq",
      titre: "Questions fréquentes",
      appui: "Les réponses courtes",
      icone: "aide",
    },
    { href: "/fr/blog", titre: "Blog", appui: "Exemples et conseils", icone: "stylo" },
  ],
  retour: { href: "/fr", nom: "Retour à l’accueil" },
  fil: [{ nom: "Accueil" }, { nom: "Confirmation" }],
} as const;

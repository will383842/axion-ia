/**
 * Contenu de « Nous écrire » v2027 (maquette 30-contact-recherche, FICHE-SEO § 1).
 * Texte public : passe la garde des valeurs interdites. Le premier échange est lu dans `offre.ts` (aucune durée).
 * ⛔ Retiré par rapport à l'ancienne page et à la maquette : « hébergées dans l'Union européenne » (non prouvé : la page
 * /fr/sous-processeurs liste des prestataires avec transferts encadrés) ; horaires, anglais et « EU » du JSON-LD.
 */
import { PREMIER_CONTACT } from "@/content/offre";

export const CHEMIN = "/contact";
export const DATE_MAJ_ISO = "2026-12-17";
export const DATE_MAJ_LISIBLE = "17 décembre 2026";

export const TITRE_META = "Nous contacter : écrire à l’équipe · Axion-IA.com";
export const DESCRIPTION_META =
  "Écrivez à l’équipe Axion-IA.com : une personne lit votre message et vous répond par e-mail. Vous préférez parler ? Un échange, en visio ou par téléphone, gratuit et sans engagement.";

export const SURTITRE = "Nous écrire";
export const H1 = { avant: "Contactez l’", accent: "équipe", apres: " Axion-IA.com" } as const;
export const APPUI = "Une personne vous répond.";

/** « En bref » citable : 40 mots au plus (norme N10). */
export const EN_BREF =
  "Pour nous contacter, écrivez via ce formulaire : une personne de l’équipe Axion-IA.com lit votre message et vous répond par e-mail. Vous préférez parler ? Réservez un échange, gratuit et sans engagement, en visio ou par téléphone.";

export const FRISE: ReadonlyArray<{ titre: string; icone: string }> = [
  { titre: "Vous écrivez", icone: "stylo" },
  { titre: "Une personne lit", icone: "personnes" },
  { titre: "Réponse par e-mail", icone: "courrier" },
];

export const TITRE_FORMULAIRE = "Votre message";
export const TITRE_AUTREMENT = { avant: "Ou ", accent: "autrement" } as const;
export const AUTRES: ReadonlyArray<{ href: string; titre: string; appui: string }> = [
  {
    href: "/fr/appel",
    titre: "Réserver un appel",
    appui: `${PREMIER_CONTACT.charAt(0).toUpperCase()}${PREMIER_CONTACT.slice(1)}.`,
  },
  {
    href: "mailto:contact@axion-ia.com",
    titre: "contact@axion-ia.com",
    appui: "Un e-mail, tout simplement.",
  },
];

export const TITRE_FAQ = { avant: "Avant d’", accent: "écrire" } as const;
export const FAQ_ID = "faq-contact";
export const FAQ: ReadonlyArray<{ q: string; r: string }> = [
  {
    q: "Qui lit les messages envoyés à Axion-IA.com ?",
    r: "Une personne de l’équipe Axion-IA.com lit chaque message, jamais un robot ni un standard externalisé. Elle vous répond par e-mail, avec le contexte de votre demande, pour que vous n’ayez pas à tout répéter ensuite.",
  },
  {
    q: "Le premier échange engage-t-il à quelque chose ?",
    r: "Non. Un premier échange, en visio ou par téléphone, est gratuit et sans engagement. Il sert à cadrer votre besoin et à vérifier que nous pouvons vous aider ; vous restez libre de ne pas donner suite.",
  },
  {
    q: "Que deviennent les informations envoyées par ce formulaire ?",
    r: "Elles ne servent qu’à traiter votre demande : aucune revente, aucun profilage publicitaire. Vous pouvez demander leur suppression à tout moment, par e-mail à l’adresse de contact. La liste des prestataires qui interviennent est publique.",
  },
  {
    q: "Peut-on vous joindre autrement que par ce formulaire ?",
    r: "Oui : par e-mail à contact@axion-ia.com, ou en réservant un créneau pour un échange en visio ou par téléphone. Le formulaire reste le chemin le plus direct, parce qu’il apporte déjà le contexte de votre demande.",
  },
  {
    q: "Intervenez-vous partout en France ?",
    r: "Oui, partout en France. La Journée IA se déroule dans vos locaux, sur une seule journée ; les formations et le coaching peuvent aussi se faire à distance. Écrivez-nous votre ville et votre besoin, nous vous répondons.",
  },
];

/** Liens sous la FAQ (la FAQ du socle est en texte seul : les renvois vivent ici, visibles et sortants). */
export const LIENS_FAQ: ReadonlyArray<{ href: string; nom: string }> = [
  { href: "/fr/appel", nom: "Réserver un appel" },
  { href: "/fr/journee-ia", nom: "La Journée IA, dans vos locaux" },
  { href: "/fr/sous-processeurs", nom: "Les prestataires qui traitent vos données" },
  { href: "/fr/politique-confidentialite", nom: "Politique de confidentialité" },
];

export const FIL = [
  { nom: "Accueil", href: "/" },
  { nom: "Nous contacter", href: CHEMIN },
] as const;

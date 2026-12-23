/**
 * Hub « L'équipe d'Axion-IA.com » v2027, textes. La réponse de tête, les étapes de méthode et la FAQ viennent de
 * `content/equipe/hub.ts` (une seule source pour le HTML et le JSON-LD) ; ici seulement les libellés propres à la
 * nouvelle mise en page. Aucun prix, aucune ville tapée. Mobile : phrases courtes (variantes `court`).
 */
import type { TexteAccent } from "@/components/pages-2027/socle/texte";

export const CLE_PAGE = "equipe-hub" as const;
export const CHEMIN = "/equipe";
export const RESERVATION = "/fr/appel";
export const REJOINDRE = "/fr/devenir-commercial-ia";
export const CARRIERES = "/fr/carrieres";
export const FICHE_FONDATEUR = "/fr/equipe/williams";

export const FIL = [
  { nom: "Accueil", href: "/" },
  { nom: "Équipe", href: CHEMIN },
];

export const SURTITRE = "Des visages, partout en France";
export const H1: TexteAccent = { avant: "L’", accent: "équipe", apres: " d’Axion-IA.com" };

export const LEAD_COURT =
  "Un interlocuteur Axion-IA.com qui vous répond et suit votre dossier, de la première rencontre à la mise en place.";

export const LIBELLE_APPEL = "Réserver un appel";
export const LIBELLE_CARTE = "Voir la carte";

export const CARTE = {
  titre: { avant: "Où sont les ", accent: "collaborateurs" } as TexteAccent,
  court: "Touchez un point pour découvrir une personne près de chez vous.",
};

export const PERSONNES = {
  titre: { avant: "Les ", accent: "personnes", apres: " de l’équipe" } as TexteAccent,
  court: "Prénom, rôle, ville : chaque fiche présente une personne réelle.",
};

export const DIRIGEANT = {
  titre: { avant: "Qui dirige ", accent: "Axion-IA.com" } as TexteAccent,
  etiquette: "Fondateur",
  lien: "Voir la page de Williams Jullin",
  texte:
    "Williams Jullin a fondé Axion-IA.com pour que les entreprises gagnent du temps et en rentabilité avec l’équipe qu’elles ont déjà.",
};

export const METHODE = {
  titre: { avant: "Comment l’équipe ", accent: "travaille", apres: " avec vous" } as TexteAccent,
  court: "Vous parlez de votre métier. Nous nous occupons du reste, en trois temps.",
};

export const REJOINDRE_BLOC = {
  titre: { avant: "Rejoindre ", accent: "l’équipe" } as TexteAccent,
  collaborateur: "Devenir collaborateur Axion-IA.com",
  carrieres: "Voir les offres de la page Carrières",
};

export const FAQ_ID = "faq-equipe";
export const FAQ_TITRE: TexteAccent = {
  avant: "Vos ",
  accent: "questions",
  apres: " sur l’équipe",
};

/**
 * Questions du hub v2027 (surcouche : l'ancienne page garde `HUB_FAQ`). Mêmes sujets, formulations du registre
 * (« les entreprises », jamais l'ordre « TPE et PME »). Le FAQPage est construit depuis CETTE liste.
 */
export const FAQ: ReadonlyArray<{ q: string; r: string }> = [
  {
    q: "Qui travaille chez Axion-IA.com ?",
    r: "Axion-IA.com est dirigée par son fondateur, Williams Jullin. Cette page présente les personnes de l’équipe qui ont accepté d’y figurer, et s’enrichit à mesure que de nouveaux collaborateurs la rejoignent.",
  },
  {
    q: "Qui a fondé Axion-IA.com ?",
    r: "Axion-IA.com a été fondée par Williams Jullin, qui la dirige. C’est une start-up française qui aide les entreprises à gagner en rentabilité avec l’équipe qu’elles ont déjà.",
  },
  {
    q: "Axion-IA.com intervient-elle partout en France ?",
    r: "Oui. L’équipe intervient auprès des entreprises partout en France. La Journée IA se passe toujours dans vos locaux ; les autres missions, sur place ou à distance selon le besoin.",
  },
  {
    q: "Qui sera mon interlocuteur ?",
    r: "Votre interlocuteur Axion-IA.com : la personne qui répond à votre premier échange et suit votre dossier, toujours la même, jusqu’à la mise en place. Derrière elle, l’équipe travaille sur votre dossier pour une qualité optimale.",
  },
  {
    q: "Que fait un collaborateur d’Axion-IA.com ?",
    r: "Il fait connaître Axion-IA.com à un dirigeant ; il ne vend pas, ne négocie pas et ne signe rien au nom d’Axion-IA.com. Axion-IA.com établit le devis et réalise la mission avec ses équipes.",
  },
  {
    q: "Comment rejoindre l’équipe d’Axion-IA.com ?",
    r: "Les offres ouvertes sont sur la page Carrières. Si vous connaissez des dirigeants d’entreprise, vous pouvez aussi rejoindre les collaborateurs d’Axion-IA.com.",
  },
];

export const REJOINDRE_TEXTE =
  "Vous connaissez des dirigeants d’entreprise que l’IA pourrait aider ? Des collaboratrices et collaborateurs partout en France font connaître Axion-IA.com ; Axion-IA.com établit le devis et réalise la mission.";

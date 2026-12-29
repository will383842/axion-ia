/**
 * Page « Carrières » v2027, textes. Aucun chiffre tapé : le nombre de postes vient de la base, le nombre de villes de
 * `HUB_VILLES`. Les questions de la FAQ sont celles de l'ancienne page, au mot près (le FAQPage ne change pas).
 * Vouvoiement partout (charte § 2), aucun émoji (charte § 11).
 */
import type { TexteAccent } from "@/components/pages-2027/socle/texte";
import { EMPLOYER_BRAND } from "@/content/careers/employer-brand";

import type { NomPicto } from "./pictos";

export const CHEMIN = "/carrieres";
export const FIL = [
  { nom: "Accueil", href: "/" },
  { nom: "Carrières", href: CHEMIN },
];

/** Même description que la balise de la page (`page.tsx`). */
export const DESCRIPTION_JSONLD =
  "Axion-IA.com recrute. Voyez nos métiers et rejoignez notre vivier de candidatures, ou postulez aux missions ouvertes aux indépendants.";

export const SURTITRE = "Offres d’emploi";
/** Même H1 que l'ancienne page, mot d'accent déplacé sur le verbe. */
export const H1 = {
  debut: "Emploi ",
  /** Bloc insécable : « IA : » ne se coupe jamais en fin de ligne. */
  insecable: "IA\u00a0:",
  accent: "rejoignez",
  marque: "Axion-IA.com",
};
export const HERO = {
  /** « En bref » : la même phrase au téléphone et à l'ordinateur, citable (`data-en-bref`). */
  enBref:
    "Axion-IA.com, entreprise française de l’IA, recrute dans de nombreux métiers, partout en France et en télétravail. Les postes salariés sont en vivier de candidatures. Vous postulez en ligne en quelques minutes.",
  principal: "Voir les offres",
  secondaire: "Candidature spontanée",
  badge: "Votre poste",
};

const PICTOS_POURQUOI: ReadonlyArray<NomPicto> = ["code", "cible", "diplome", "main"];

export const POURQUOI = {
  titre: { avant: "Pourquoi nous ", accent: "rejoindre", apres: " ?" } as TexteAccent,
  court:
    "Formations, coaching, audits, automatisation et sites web : nous accompagnons les entreprises sur toute la chaîne de l’IA.",
  plus: "En savoir plus sur Axion-IA.com",
  long: EMPLOYER_BRAND.aboutFr,
  cartes: EMPLOYER_BRAND.whyJoin.map((c, i): { titre: string; texte: string; picto: NomPicto } => ({
    titre: c.titleFr,
    texte: c.textFr,
    picto: PICTOS_POURQUOI[i] ?? "coche",
  })),
};

export const OFFRES = {
  titre: { avant: "Nos ", accent: "offres" } as TexteAccent,
  recherche: "Rechercher un poste…",
  rechercheAria: "Rechercher une offre",
  chercher: "Chercher",
  toutes: "Toutes",
  tousLieux: "Tous lieux",
  filtreCategorie: "Filtrer par catégorie",
  filtreMode: "Filtrer par mode de travail",
  vide: "Pas d’offre ouverte en ce moment. Écrivez-nous : nous étudions chaque candidature.",
  nouveau: "Nouveau",
};

export const FRANCE = {
  titre: { avant: "Nous recrutons ", accent: "partout", apres: " en France" } as TexteAccent,
  libelleVilles: "villes, et le télétravail",
  texte: EMPLOYER_BRAND.hqTextFr,
  vivier:
    "Nous préparons nos prochains recrutements : chaque candidature est étudiée et conservée pour le moment où le poste s’ouvrira.",
  egalite:
    "Chez Axion-IA.com, le recrutement est ouvert à toutes et tous, sans discrimination. Nos intitulés de poste sont neutres.",
  tampon: "Partout en France",
};

export const FAQ_TITRE: TexteAccent = { accent: "Questions", apres: " fréquentes" };
/** Mêmes questions et mêmes réponses que l'ancienne page (FAQPage identique). */
export const FAQ = [
  {
    q: "Faut-il un CV pour postuler ?",
    r: "Non, le CV est optionnel. Vous répondez à quelques questions et pouvez joindre un CV si vous en avez un : l'essentiel pour nous, c'est votre motivation et ce que vous savez faire. Exception : pour les missions d'intervenant (formateur), un CV de moins de 24 mois fait partie des pièces vérifiées avant toute mission.",
  },
  {
    q: "Comment se passe le recrutement ?",
    r: "Vous postulez en ligne en quelques minutes. Nous revenons vers vous rapidement, puis nous échangeons (visio ou téléphone) pour faire connaissance et vous présenter le poste et l'équipe.",
  },
  {
    q: "Le télétravail est-il possible ?",
    r: "Ça dépend de l'offre : chaque annonce précise si le poste est sur site, hybride ou 100 % remote. Vous pouvez filtrer les offres par mode de travail.",
  },
  {
    q: "Sous combien de temps avez-vous une réponse ?",
    r: "On s'engage à revenir vers chaque candidature sous quelques jours ouvrés, que la réponse soit positive ou non.",
  },
  {
    q: "Puis-je envoyer une candidature spontanée ?",
    r: "Oui : si aucune offre ne correspond, utilisez la page « Candidature spontanée » en précisant le poste qui vous intéresse. Votre dossier est suivi comme une candidature à une offre : CV, entretien, réponse.",
  },
] as const;

export const WIDGET = {
  titre: { avant: "Affichez nos offres ", accent: "sur votre site" } as TexteAccent,
  texte: "Un copier-coller suffit : les offres se mettent à jour toutes seules.",
  atouts: [
    "100 % gratuit, sans compte",
    "Par ville ou France entière",
    "Thème clair ou sombre",
    "Mises à jour automatiques",
  ],
  bouton: "Récupérer le code",
  pour: "Parfait pour",
  publics: [
    "Écoles et universités",
    "Sites d’emploi",
    "Blogs et médias",
    "Partenaires",
    "Réseaux professionnels",
    "Mairies et CCI",
  ],
};

export const DECOUVRIR = {
  titre: { avant: "Découvrir ", accent: "Axion-IA.com" } as TexteAccent,
  texte: "Les expertises sur lesquelles vous travaillerez chez nous :",
  suivre: "Suivez l’aventure",
  suivreTexte: "Nos coulisses, nos offres et notre équipe.",
  reseaux: [
    {
      nom: "LinkedIn",
      href: "https://www.linkedin.com/company/axion-ia-france/",
      aria: "LinkedIn Axion-IA.com",
    },
    { nom: "X", href: "https://x.com/AxionIAFrance", aria: "X (Twitter) Axion-IA.com" },
  ],
};

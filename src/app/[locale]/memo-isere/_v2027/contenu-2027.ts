/**
 * Contenu de « Le Mémo de l'Isère » v2027 (maquette 51 « maquette-memo-isere », FICHE-SEO § 6). Texte public : garde des
 * valeurs interdites. « Isère » = le lieu de l'annonce, jamais une zone d'intervention ni une grande ville (règle r01).
 * Aucun montant : la commission est renvoyée au contrat (la maquette n'en affiche aucune), aucun revenu n'est promis.
 */
import { DOSSIER_COMPLET_PATH } from "@/lib/commercial-application/lead-apporteur";

export const CHEMIN = "/memo-isere";
export const LANDING_MESURE = "apporteur-memo-isere";
export const DATE_MAJ_ISO = "2026-12-22";
export const DATE_MAJ_LISIBLE = "22 décembre 2026";

export const TITRE_META = "Apporteur d’affaires IA en Isère · Journée IA · Axion-IA.com";
export const DESCRIPTION_META =
  "Vu dans Le Mémo de l’Isère : présentez la Journée IA aux dirigeants que vous connaissez, nous faisons le reste. Une commission sur chaque journée payée.";
export const NOM_JSONLD = "Apporteur d’affaires IA en Isère";

export const CANAL = "Vu dans Le Mémo de l’Isère · près de chez vous";
export const H1 = { avant: "Présentez la Journée IA à vos ", accent: "contacts" } as const;
export const APPUI = "Nous faisons le reste.";
export const EN_BREF =
  "Vous avez lu notre annonce dans Le Mémo de l’Isère : Axion-IA.com recherche des apporteurs d’affaires. Vous présentez la Journée IA aux dirigeants que vous connaissez ; Axion-IA.com prend le relais, anime la journée dans leurs locaux, avec une commission sur chaque journée payée. Un dossier de 3 minutes, sans CV.";
export const BOUTON = "Compléter mon dossier";
export const HREF_DOSSIER = `/fr${DOSSIER_COMPLET_PATH}?depuis=memo-isere`;
export const MICRO = "Sans CV · sans exclusivité · 3 minutes";

export const JOURNAL = {
  titre: "Le Mémo de l’Isère",
  mention: "Annonce",
  accroche: "Présentez la Journée IA",
  appui: "Aux dirigeants que vous connaissez.",
  bouton: "Dossier de 3 minutes",
  alt: "Une annonce dans le journal Le Mémo de l’Isère",
} as const;

export const TITRE_COMMENT = { avant: "Comment ça ", accent: "marche" } as const;
export const ETAPES = [
  { titre: "Vous présentez", appui: "Un dirigeant que vous connaissez.", icone: "personnes" },
  {
    titre: "Nous prenons le relais",
    appui: "Axion-IA.com rencontre l’entreprise.",
    icone: "discussion",
  },
  { titre: "La journée a lieu", appui: "Dans les locaux de l’entreprise.", icone: "etincelle" },
  { titre: "Vous êtes payé", appui: "Une commission, une fois la journée payée.", icone: "euro" },
] as const;

export const TITRE_EN_BREF = "En bref";
export const TITRE_FAUT = { avant: "Ce qu’il ", accent: "faut" } as const;
export const COMMISSION = {
  gros: "Une commission",
  suite: "sur chaque Journée IA payée",
  detail: "Le détail figure dans le contrat, à lire avant de signer. Aucun revenu n’est promis.",
} as const;
export const FINAL = { avant: "Trois minutes, ", accent: "sans CV" } as const;
export const PUCES = ["Connaître des dirigeants", "Un SIREN actif", "Aucun CV"] as const;

export const TITRE_FAQ = { avant: "Vos ", accent: "questions" } as const;
export const FAQ_ID = "faq-memo-isere";
export const FAQ: ReadonlyArray<{ q: string; r: string }> = [
  {
    q: "Je viens de lire l’annonce du Mémo de l’Isère : par où commencer ?",
    r: "Par le dossier de 3 minutes, sans CV, une question par écran. Vous recevez ensuite un e-mail de confirmation, avec un bouton pour réserver vous-même un échange en visio.",
  },
  {
    q: "Faut-il habiter en Isère ?",
    r: "Non. Les apporteurs d’affaires d’Axion-IA.com présentent la Journée IA à des dirigeants qu’ils connaissent, partout en France ; la journée a lieu dans les locaux de l’entreprise.",
  },
  {
    q: "Faut-il connaître l’IA ?",
    r: "Non. Vous présentez ; nous nous occupons des explications, de la démonstration et de la journée elle-même.",
  },
  {
    q: "Faut-il un statut ?",
    r: "Oui : vous intervenez comme indépendant (micro-entreprise ou société) avec un SIREN actif. Vous n’êtes pas salarié d’Axion-IA.com. Sans SIREN, nous vous expliquons comment créer une micro-entreprise en quelques jours.",
  },
  {
    q: "Combien puis-je gagner ?",
    r: "Une commission est prévue sur chaque Journée IA payée par une entreprise que vous avez présentée. Le détail figure dans le contrat, à lire avant de signer. Aucun revenu n’est promis.",
  },
];
export const LIENS_FAQ = [
  { href: "/fr/devenir-commercial-ia", nom: "Devenir apporteur d’affaires" },
  { href: "/fr/journee-ia", nom: "La Journée IA en détail" },
] as const;

export const FIL = [
  { nom: "Accueil", href: "/" },
  { nom: "Apporteur d’affaires · Le Mémo de l’Isère", href: CHEMIN },
] as const;

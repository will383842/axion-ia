/**
 * Contenu de « Le Mémo de l'Isère » v2027 (maquette 51 « maquette-memo-isere », FICHE-SEO § 6). Texte public : garde des
 * valeurs interdites. « Isère » = le lieu de l'annonce, jamais une zone d'intervention ni une grande ville (règle r01).
 *
 * À qui parle la page : au lecteur du journal qui a vu l'annonce et vient compléter son dossier d'apporteur d'affaires
 * (un seul geste, le dossier de 3 minutes, sans CV). Son gain, c'est la commission.
 *
 * Reprise du 22/12/2026 (grille de qualité) : idée de la page = un mémo de poche (fiche bristol, trombone, cachet).
 * Aucun montant n'est tapé ici : la commission vient de `pricing.ts` (via `chiffres.ts`) et ne s'affiche que si
 * l'interrupteur R7 (`COMMISSIONS_PUBLIQUES_AFFICHEES`) le permet, toujours « à titre indicatif » ; le prix de la
 * Journée IA vient de `offre.ts`. Aucun revenu n'est promis.
 */
import { chiffresApporteurs } from "@/components/recrutement/landings/chiffres";
import { prixJourneeIa } from "@/content/offre";
import { DOSSIER_COMPLET_PATH } from "@/lib/commercial-application/lead-apporteur";

const chiffres = chiffresApporteurs();
/** Montant public seulement si l'interrupteur R7 le permet (même règle que la landing des apporteurs). */
export const COMMISSION_VISIBLE = chiffres.commissionPublique;
export const COMMISSION = chiffres.commission;
export const PRIX_JOURNEE = prixJourneeIa("fr");

export const CHEMIN = "/memo-isere";
export const LANDING_MESURE = "apporteur-memo-isere";
export const DATE_MAJ_ISO = "2026-12-19";
export const DATE_MAJ_LISIBLE = "19 décembre 2026";

export const TITRE_META = "Apporteur d’affaires IA en Isère · Journée IA · Axion-IA.com";
export const DESCRIPTION_META =
  "Vu dans Le Mémo de l’Isère : présentez la Journée IA aux dirigeants que vous connaissez, nous faisons le reste. Une commission sur chaque journée payée.";
export const NOM_JSONLD = "Apporteur d’affaires IA en Isère";

export const CANAL = "Vu dans Le Mémo de l’Isère · près de chez vous";
/**
 * Titre en trois lignes FIXES (une entrée = une ligne, jamais recoupée) : le titre garde la même hauteur avant et
 * après l'arrivée de la police, donc rien ne bouge sous lui (CLS 0).
 */
export const H1 = [
  { texte: "Un dirigeant présenté," },
  { texte: "", accent: "une commission" },
  { texte: "sur chaque journée payée" },
] as const;
export const APPUI = "Vous présentez la Journée IA, Axion-IA.com fait le reste.";
export const EN_BREF =
  "Vous avez lu notre annonce dans Le Mémo de l’Isère : Axion-IA.com recherche des apporteurs d’affaires. Vous présentez la Journée IA aux dirigeants que vous connaissez ; Axion-IA.com prend le relais, anime la journée dans leurs locaux, avec une commission sur chaque journée payée. Un dossier de 3 minutes, sans CV.";
export const BOUTON = "Compléter mon dossier";
export const HREF_DOSSIER = `/fr${DOSSIER_COMPLET_PATH}?depuis=memo-isere`;
export const MICRO = "Sans CV · sans exclusivité · 3 minutes";

export const SECONDAIRE = "Comment ça marche";

/** Le mémo de poche du premier écran : la fiche bristol porte le texte, l'image porte le décor. */
export const MEMO = {
  alt: "Un mémo de poche : une fiche bristol tenue par un trombone sur un sous-main, un crayon et un cachet de l’Isère",
  titre: "Mémo",
  ligne1: "1 dirigeant présenté",
  montant: COMMISSION_VISIBLE ? `${COMMISSION} HT` : "1 commission",
  ligne3: "par Journée IA payée",
  note: COMMISSION_VISIBLE ? "À titre indicatif" : "Détaillée dans votre contrat",
} as const;
export const PRUDENCE =
  "Le montant perçu dépend uniquement des Journées IA réellement payées : aucun revenu n’est promis.";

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

export const TITRE_FAUT = { avant: "Ce qu’il ", accent: "faut" } as const;
export const PUCES = ["Connaître des dirigeants", "Un SIREN actif", "Aucun CV"] as const;
/** Une ligne d'appui par condition (même ordre que `PUCES`), reprise des réponses de la FAQ. */
export const PUCES_APPUI = [
  "Partout en France : pas besoin d’habiter en Isère.",
  "Micro-entreprise ou société : vous restez indépendant.",
  "Un dossier de 3 minutes, une question par écran.",
] as const;

/** La fiche « commission » : montant lu de `pricing.ts`, jamais tapé. */
export const FICHE_COMMISSION = {
  titre: "Votre commission",
  montant: COMMISSION_VISIBLE ? `${COMMISSION} HT` : "Une commission",
  libelle: "sur chaque Journée IA payée",
  note: COMMISSION_VISIBLE
    ? "À titre indicatif, selon le contrat."
    : "Détaillée dans votre contrat, à lire avant de signer.",
  journee: `La Journée IA : ${PRIX_JOURNEE}, dans les locaux de l’entreprise.`,
} as const;

export const FINAL = {
  titre: { avant: "Trois minutes pour ", accent: "commencer" },
  appui: "Sans CV, sans exclusivité.",
} as const;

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
    r: COMMISSION_VISIBLE
      ? `À titre indicatif, ${COMMISSION} HT sur chaque Journée IA payée par une entreprise que vous avez présentée, selon le contrat, à lire avant de signer. Cela dépend des entreprises que vous présentez et de celles qui signent. Aucun revenu n’est promis.`
      : "Une commission est prévue sur chaque Journée IA payée par une entreprise que vous avez présentée. Le détail figure dans le contrat, à lire avant de signer. Aucun revenu n’est promis.",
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

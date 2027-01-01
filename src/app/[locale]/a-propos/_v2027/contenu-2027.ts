/**
 * À propos, version 2027 : TOUT le texte du nouveau corps, en un seul endroit.
 *
 * Source : maquette `23-tarifs-a-propos/maquette-a-propos.html` + `FICHE-SEO.md` (dépôt des plans).
 * Ce fichier ne lit PAS l'ancien `../page.tsx`. Les faits sont LUS dans le code, jamais retapés :
 *   · fondateur            → `FOUNDER` (`brand.ts`) ; cité dans « Qui dirige » et dans une seule réponse de FAQ ;
 *   · raison sociale       → jamais écrite ici (mentions légales seulement) ; numéro de déclaration → `NUMERO_DECLARATION_ACTIVITE` ;
 *   · cinq équipes         → `CATEGORIES` (`src/lib/equipe/categories.ts`) : libellés pluriels ;
 *   · offres et prix       → `pricing.ts` (la Journée IA) ; les autres prestations : « sur devis », jamais un montant ;
 *   · premier échange      → `PREMIER_CONTACT` (`offre.ts`), jamais une durée.
 *
 * Interdits propres (registre) : aucune date d'ancienneté, aucun nombre de personnes ou de villes, aucun client, aucun
 * avis, aucun témoignage, aucun logo ; Qualiopi jamais cité ; rien sur l'étranger ni l'outre-mer ; le fondateur ne
 * « vient » pas et n'« anime » pas la Journée IA.
 */
import { FOUNDER } from "@/lib/brand";
import { CATEGORIES } from "@/lib/equipe/categories";
import { EFFECTIF_MAX } from "@/content/formations/effectif";
import { NUMERO_DECLARATION_ACTIVITE } from "@/content/journee-ia-commun";
import { PREMIER_CONTACT } from "@/content/offre";
import { JOURNEE_IA_TIER, formatTierPrice } from "@/content/pricing";
import type { QuestionFaq } from "@/components/pages-2027/socle/Faq";

export const CLE_PAGE = "a-propos" as const;
export const CHEMIN = "/a-propos";
export const DATE_MAJ_ISO = "2026-12-16";
export const DATE_MAJ_LISIBLE = "16 décembre 2026";

/** « 1 490 € HT », lu dans `pricing.ts`. */
export const PRIX_HT: string = formatTierPrice(JOURNEE_IA_TIER, "fr");

// ── Métadonnées (FICHE-SEO) ─────────────────────────────────────────────────────────────────────────────────────────

/** Titre ABSOLU (le gabarit ne s'y ajoute pas deux fois : la marque est dans le titre). */
export const TITRE_META = "Qui est Axion-IA.com ? L’équipe, la méthode, le fondateur";

export const DESCRIPTION_META = `Axion-IA.com, entreprise française fondée par ${FOUNDER.fullName}. Une équipe vient dans vos locaux, chiffre vos gains et met l’IA au travail dans vos équipes.`;

export const OG_IMAGE_ALT =
  "Axion-IA.com transforme les entreprises : cinq équipes qui se complètent, partout en France.";

// ── Héros ───────────────────────────────────────────────────────────────────────────────────────────────────────────

export const FIL = [
  { nom: "Accueil", href: "/" },
  { nom: "À propos", href: CHEMIN },
] as const;

export const H1 = {
  avant: "Axion-IA.com transforme ",
  accent: "les entreprises",
  apres: "",
} as const;
export const APPUI = "Nous intervenons partout en France.";

/** « En bref » citable, 40 mots au plus : le fondateur n'y figure pas. */
export const EN_BREF =
  "Axion-IA.com transforme les entreprises. Nous partons de vos comptes et de votre fonctionnement réel, puis nous formons, mettons en place et accompagnons le dirigeant. L’objectif : plus de productivité, des coûts mieux maîtrisés et, pour les entreprises, de meilleures marges.";

// ── Des équipes qui se complètent : libellés lus de `CATEGORIES` ───────────────────────────────────────────────────

export const TITRE_EQUIPES = { avant: "Des équipes qui se ", accent: "complètent" } as const;

export type IconeEquipe =
  "direction" | "specialiste-ia" | "developpeur" | "collaborateur" | "partenaire";

export interface Equipe {
  icone: IconeEquipe;
  nom: string;
  role: string;
}

const ROLES: ReadonlyArray<readonly [IconeEquipe, string]> = [
  ["direction", "Fixe le cap."],
  ["specialiste-ia", "Auditent, forment."],
  ["developpeur", "Mettent l’IA en place."],
  ["collaborateur", "Présentent la Journée IA."],
  ["partenaire", "Une expertise de plus."],
];

/** Identifiant de `CATEGORIES` de chaque équipe (le « collaborateur » du public est l'`apporteur` du code). */
const ID_CATEGORIE = {
  direction: "direction",
  "specialiste-ia": "specialiste-ia",
  developpeur: "developpeur",
  collaborateur: "apporteur",
  partenaire: "partenaire",
} as const;

export const EQUIPES: ReadonlyArray<Equipe> = ROLES.map(([icone, role]) => ({
  icone,
  nom: CATEGORIES[ID_CATEGORIE[icone]].libellePluriel,
  role,
}));

// ── La carte de France (composant existant, alimenté par la source de l'équipe) ─────────────────────────────────────

export const CARTE = {
  titre: { avant: "L’équipe sur la ", accent: "carte", apres: " de France" },
  liens: [
    { libelle: "Voir toute l’équipe", href: "/equipe" },
    { libelle: "Toutes nos régions", href: "/implantations" },
  ],
} as const;

// ── Qui dirige ──────────────────────────────────────────────────────────────────────────────────────────────────────

export const DIRIGE = {
  titre: { avant: "Qui ", accent: "dirige" },
  nom: `${FOUNDER.fullName}, fondateur et CEO.`,
  role: "Il dirige Axion-IA.com et ses équipes.",
  lien: { libelle: "Son parcours", href: FOUNDER.pagePath },
  alt: `Portrait de ${FOUNDER.fullName}, fondateur d’Axion-IA.com`,
} as const;

// ── La méthode : vous validez ──────────────────────────────────────────────────────────────────────────────────────

export const METHODE = {
  titre: { avant: "L’IA prépare le travail, ", accent: "vous le validez" },
  schema: ["Votre tâche", "L’IA prépare", "Vous validez"],
  phrase: "Une personne de votre équipe valide toujours.",
  pastilles: ["Sur place", "Un rapport chiffré", "Site hébergé en Europe"],
} as const;

// ── Ce que nous faisons : six offres, la Journée IA seule porte un prix ────────────────────────────────────────────

export const TITRE_OFFRES = { avant: "Ce que nous ", accent: "faisons" } as const;

export interface Offre {
  nom: string;
  href: string;
  phrase: string;
  detail: string;
  /** Montant lu de `pricing.ts` : seulement pour la Journée IA. */
  prix?: string;
}

export const OFFRES: ReadonlyArray<Offre> = [
  {
    nom: "La Journée IA",
    href: "/journee-ia",
    phrase: "Audit et formation, sur place.",
    prix: PRIX_HT,
    detail: `Le matin, l’audit de vos tâches ; l’après-midi, la formation de vos équipes (jusqu’à ${EFFECTIF_MAX}, une attestation par personne), dans vos locaux, partout en France. Rapport chiffré, en heures et en euros. ${PRIX_HT} la journée.`,
  },
  {
    nom: "Audit IA",
    href: "/audit",
    phrase: "Savoir où l’IA vous rapporte.",
    detail:
      "Des audits sur mesure, pour savoir où l’IA vous rapporte avant d’acheter le moindre outil. Devis écrit.",
  },
  {
    nom: "Formations IA",
    href: "/formations",
    phrase: "Vos équipes, formées à l’IA.",
    detail:
      "Des formations pour vos équipes, sur leurs tâches : sur place ou à distance, lieu précisé au devis.",
  },
  {
    nom: "Mise en place de l’IA",
    href: "/implementation",
    phrase: "Des solutions sur mesure.",
    detail:
      "Automatisations et intégrations pour des tâches comme la veille, les réponses aux appels d’offres ou le tri des e-mails. Sur devis ; le délai est précisé au devis.",
  },
  {
    nom: "Coaching IA",
    href: "/un-a-un",
    phrase: "Un coaching IA, un à un.",
    detail:
      "Des séances individuelles pour prendre l’IA en main sur votre propre poste de travail, sur place ou à distance : lieu précisé au devis.",
  },
  {
    nom: "Sites web IA",
    href: "/sites-web-augmentes",
    phrase: "Un site qui s’appuie sur l’IA.",
    detail: "Des sites web augmentés par l’IA, présentés sur devis.",
  },
];

// ── Rejoindre ───────────────────────────────────────────────────────────────────────────────────────────────────────

export const REJOINDRE = {
  titre: { avant: "Rejoindre ", accent: "Axion-IA.com" },
  appui: "Devenez collaborateur, ou consultez nos offres d’emploi.",
  portes: [
    {
      nom: "Devenir collaborateur",
      href: "/devenir-commercial-ia",
      phrase: "Présentez la Journée IA aux dirigeants que vous connaissez.",
    },
    {
      nom: "Offres d’emploi",
      href: "/carrieres",
      phrase: "Chaque candidature est lue par un membre de l’équipe.",
    },
  ],
  pas: [
    "Vous présentez la Journée IA aux dirigeants que vous connaissez.",
    "Un membre de l’équipe vous répond et vous accompagne.",
    "Vous pouvez apparaître sur la carte, à votre ville.",
  ],
  titrePas: "Comment ça se passe",
  fin: "Chaque nouvelle personne peut ensuite apparaître sur la carte, à sa ville.",
} as const;

// ── FAQ : huit questions, texte visible = FAQPage ───────────────────────────────────────────────────────────────────

export const FAQ_TITRE = { avant: "Questions sur ", accent: "Axion-IA.com" } as const;

export const FAQ: ReadonlyArray<QuestionFaq> = [
  {
    q: "Qu’est-ce qu’Axion-IA.com ?",
    r: "Axion-IA.com est une entreprise française qui transforme les entreprises, les associations et les collectivités. Nous partons de leurs comptes et de leur fonctionnement réel, puis nous formons, nous mettons en place et nous accompagnons le dirigeant ; l’IA est le moyen. Chaque offre peut être prise seule : audit, formation, mise en place de solutions sur mesure, coaching et sites web augmentés. Vous pouvez commencer par la Journée IA.",
  },
  {
    q: "Qui dirige Axion-IA.com ?",
    r: `Axion-IA.com est dirigée par son fondateur et CEO, ${FOUNDER.fullName}. Il s’appuie sur des équipes de direction, de spécialistes IA, de développeurs, de collaborateurs et de partenaires, qui interviennent partout en France.`,
  },
  {
    q: "Qui travaille chez Axion-IA.com ?",
    r: "Chez Axion-IA.com, une équipe de direction, des spécialistes IA qui auditent et forment, des développeurs qui mettent l’IA en place, des collaborateurs qui présentent la Journée IA aux dirigeants qu’ils connaissent, et des partenaires. Chaque personne publiée figure sur la carte, à sa ville.",
  },
  {
    q: "Axion-IA.com intervient-elle à distance ?",
    r: "Axion-IA.com réalise la Journée IA dans vos locaux, partout en France : elle ne se fait jamais à distance. Les formations et le coaching, eux, peuvent aussi se dérouler à distance, selon votre préférence, le lieu étant précisé au devis.",
  },
  {
    q: "Axion-IA.com est-elle une société enregistrée ?",
    r: `Oui. Axion-IA.com est une société française ; sa raison sociale et ses coordonnées légales figurent dans les mentions légales. En tant qu’organisme de formation, elle est enregistrée sous le numéro ${NUMERO_DECLARATION_ACTIVITE}. Cet enregistrement ne vaut pas agrément de l’État.`,
  },
  {
    q: "Où Axion-IA.com héberge-t-elle mes données ?",
    r: "Le site d’Axion-IA.com et ses données sont hébergés dans l’Union européenne, en Allemagne (Hetzner). Certains prestataires sont situés hors de l’Union : chacun figure, avec son pays, dans la liste des sous-traitants. Le détail du traitement est dans la politique de confidentialité.",
  },
  {
    q: "Qui répond aux messages envoyés à Axion-IA.com ?",
    r: `Chaque message envoyé à Axion-IA.com est lu et traité par un membre de l’équipe, jamais par un robot. Le plus simple est de réserver un appel : ${PREMIER_CONTACT}. Vous pouvez aussi nous écrire, et une personne vous répondra.`,
  },
  {
    q: "Comment rejoindre Axion-IA.com ?",
    r: "Pour rejoindre Axion-IA.com, vous pouvez devenir collaborateur et présenter la Journée IA aux dirigeants que vous connaissez, ou consulter nos offres d’emploi. Chaque candidature est lue par un membre de l’équipe, et chaque nouvelle personne peut ensuite apparaître sur la carte, à sa ville.",
  },
];

/** Liens de fin de FAQ (les réponses sont du texte brut, identique au JSON-LD). */
export const FAQ_LIENS = [
  { libelle: "Mentions légales", href: "/mentions-legales" },
  { libelle: "Sous-traitants", href: "/sous-processeurs" },
  { libelle: "Politique de confidentialité", href: "/politique-confidentialite" },
  { libelle: "Nous écrire", href: "/contact" },
] as const;

// ── Appel final ─────────────────────────────────────────────────────────────────────────────────────────────────────

export const APPEL_FINAL = {
  titre: { avant: "Des heures rendues chaque semaine\u00a0? ", accent: "Parlons-en." },
  ecrire: { libelle: "Nous écrire", href: "/contact" },
  pastilles: ["Un échange gratuit", "Sans engagement", "En visio ou par téléphone"],
} as const;

/** Texte alternatif du visuel du héros (maquette 23) : la marque au centre de ses cinq équipes. */
export const VISUEL_HERO_ALT =
  "Axion-IA.com au centre de ses cinq équipes : direction, spécialistes IA, développeurs, collaborateurs et partenaires";

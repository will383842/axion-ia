/** Les trois textes de la rémunération (plan 12, B.1), construits avec les chiffres lus. Mot pour mot. */
import { COMMISSION_QUALITATIVE } from "@/content/recrutement/commission-publique";

import { PARRAINAGE_BPS, PARRAINAGE_MOIS } from "@/features/apporteurs-reseau/regles";

import { APERCU_CARTE_AFFICHE } from "./apercus/mots";
import type { ChiffresPages } from "./chiffres";
import type { CleFlyerMetier } from "./types";

export const PHRASE_SANS_MONTANT = `Une commission sur chaque Journée IA payée, détaillée dans votre contrat.`;

export function formuleLongue(c: ChiffresPages): string {
  if (!c.affiches) return PHRASE_SANS_MONTANT;
  return `À titre indicatif, selon le contrat\u00a0: ${c.commission}\u00a0HT par Journée IA payée par le client, et ${c.taux} du montant HT des frais de mise en service payés par le client.`;
}

export function formuleCourte(c: ChiffresPages): string {
  if (!c.affiches) return PHRASE_SANS_MONTANT;
  return `${c.commission}\u00a0HT par Journée IA payée et ${c.taux} des frais de mise en service payés, à titre indicatif, selon le contrat.`;
}

/** Étiquettes des deux cartes de la formule : deux commissions, jamais un total. */
export const ETIQUETTES_FORMULE = [
  "Pour chaque Journée IA payée",
  "Pour chaque mise en service payée",
] as const;

/** Article 4.6 du contrat. Phrase constante, chiffres lus dans les règles ; refusée dans les contenus. */
export function ligneParrainage(): string {
  return `Parrainage\u00a0: vous recevez ${PARRAINAGE_BPS / 100}\u00a0% des commissions de votre filleul, commandes signées sous ${PARRAINAGE_MOIS} mois. Un seul niveau, à titre indicatif, selon le contrat.`;
}

/** Deux paragraphes (40 mots au plus chacun). Le détail (avoir, remise) est dans le contrat, pas ici (Will, 27/12/2026). */
export function conditions(c: ChiffresPages): readonly string[] {
  if (!c.affiches) return [COMMISSION_QUALITATIVE.prudence];
  return [
    "Commission due quand le client a payé toute sa facture. Conditions au contrat, à lire avant de signer.",
    "Montants hors taxes, avant cotisations, Journée IA au prix public. SIREN actif demandé.",
  ];
}

/** Sous les pastilles du haut de page. */
export function mentionReperes(c: ChiffresPages): string {
  return c.affiches ? "À titre indicatif, selon le contrat." : "Selon le contrat.";
}

/** Les trois temps d'un challenge, écrits sur le dessin. Seule partie commune du bloc « challenges ». */
export const TEMPS_DU_CHALLENGE = [
  "Le règlement s'ouvre",
  "Vos Journées IA sont payées",
  "Une prime peut s'ajouter",
] as const;

/** Les flyers remis aux apporteurs, dans l'ordre de lecture (`public/images/apporteurs/guide-flyers`). */
export const FLYERS = [
  {
    fichier: "la-journee-ia",
    alt: "Flyer « La Journée IA » : trouver où gagner plus et mettre les équipes à l'IA, en une journée",
  },
  {
    fichier: "formations-ia",
    alt: "Flyer « Formez vos équipes à l'IA » : une équipe en formation",
  },
  {
    fichier: "automatisations",
    alt: "Flyer « Confiez les tâches répétitives à l'IA » : planning, alerte de stock et demande d'un client sur un téléphone",
  },
  {
    fichier: "toutes-nos-offres",
    alt: "Flyer « Mettez votre entreprise à l'IA » : un grand interrupteur et toutes les offres",
  },
] as const;

/** Les flyers de métier (même dossier d'images), choisis page par page dans `flyersMetier`. */
export const FLYERS_METIER: Readonly<Record<CleFlyerMetier, { fichier: string; alt: string }>> = {
  "apport-ia": {
    fichier: "ce-que-l-ia-apporte",
    alt: "Flyer « L'IA : que peut-elle vous rapporter ? » : marges, charges de personnel, chiffre d'affaires, productivité et rentabilité dans un carnet",
  },
  audit: {
    fichier: "audit",
    alt: "Flyer « L'audit IA approfondi » : une loupe posée sur le service comptabilité d'une entreprise",
  },
  dirigeants: {
    fichier: "dirigeants",
    alt: "Flyer « Dirigeants : l'IA en tête-à-tête » : deux personnes en discussion autour d'un bureau",
  },
  "loi-ia": {
    fichier: "loi-ia",
    alt: "Flyer « La loi européenne sur l'IA, en clair » : quatre bons réflexes au centre d'un cercle d'étoiles",
  },
};

export const ETAPES_DU_FLYER = [
  "Imprimez vos flyers",
  "Remettez-les en main propre",
  "Déclarez l'entreprise qui dit oui",
] as const;

export const NOTE_DES_FLYERS = `Contrat signé, ${
  APERCU_CARTE_AFFICHE ? "vos fiches et votre carte portent" : "vos fiches portent"
} votre nom.`;

/** Sous le montant d'un palier : la condition fait partie de la phrase. */
export function textePalier(nombre: number): string {
  return nombre === 1
    ? "pour 1 Journée IA payée par le client"
    : `pour ${nombre} Journées IA payées par les clients`;
}

/** La seconde commission, sous les paliers : annoncée « à part », jamais ajoutée au montant. */
export function debutPalierTaux(c: ChiffresPages): string {
  return `Et, à part\u00a0: ${c.taux}`;
}

export function mentionPaliers(): string {
  return "des frais de mise en service payés par le client. À titre indicatif, selon le contrat.";
}

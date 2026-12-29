/** Les trois textes de la rémunération (plan 12, B.1), construits avec les chiffres lus. Mot pour mot. */
import { COMMISSION_QUALITATIVE } from "@/content/recrutement/commission-publique";

import { PARRAINAGE_BPS, PARRAINAGE_MOIS } from "@/features/apporteurs-reseau/regles";

import { APERCU_CARTE_AFFICHE } from "./apercus/mots";
import type { ChiffresPages } from "./chiffres";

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

/** Les flyers remis aux apporteurs, dans l'ordre de lecture (`public/images/apporteurs/supports/miniatures`). */
export const FLYERS = [
  {
    fichier: "services",
    alt: "Flyer « Tous nos services, en une page » : La Journée IA, audit, formation, mise en place et dirigeants",
  },
  {
    fichier: "formation",
    alt: "Flyer « Former vos équipes à l'IA » : trois niveaux, des durées, les métiers et les secteurs concernés",
  },
  {
    fichier: "audit",
    alt: "Flyer « L'audit IA de votre entreprise » : audit ciblé ou stratégique et le déroulé en trois temps",
  },
  {
    fichier: "mise-en-place",
    alt: "Flyer « Mettre l'IA au travail » : assistants, chatbot, CRM, documents, intégrations et formats de mission",
  },
] as const;

export const ETAPES_DU_FLYER = [
  "Imprimez vos flyers",
  "Remettez-les en main propre",
  "Déclarez l'entreprise qui dit oui",
] as const;

export const NOTE_DES_FLYERS = `Noms fictifs. Contrat signé, ${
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

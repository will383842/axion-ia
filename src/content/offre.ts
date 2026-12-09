// L'offre d'Axion-IA, en source unique : La Journée IA et le rendez-vous gratuit qui y mène.
//
// Ce fichier rassemble les FAITS de l'offre (prix, déroulé, cible, durée du rendez-vous,
// mention de l'article 4, garantie) pour que les textes publics, les prompts de génération,
// le chatbot et les e-mails les IMPORTENT au lieu de les recopier. Le test
// `src/content/__tests__/offre-source-unique.spec.ts` rougit si un texte diverge.
//
// 🔑 Rien n'est réinventé ici :
//   · le prix est LU dans `pricing.ts` (`JOURNEE_IA_TIER`) — aucun montant écrit, ce fichier
//     est balayé par `no-hardcoded-prices.spec.ts` ;
//   · la garantie, sa condition et ses délais sont ceux de `journee-ia-commun.ts` et de l'art.
//     47.10 des CGV : rien n'est écrit ici, tout est lu.
//
// ⚠️ `journee-ia-commun.ts` ne doit jamais importer ce fichier (sens unique, pas de cycle).

import {
  CONDITION_GARANTIE,
  DELAI_DEMANDE_REMBOURSEMENT_JOURS,
  DELAI_RAPPORT_JOURS_OUVRES,
  DELAI_REPONSE_REMBOURSEMENT_JOURS,
  DELAI_VIREMENT_REMBOURSEMENT_JOURS,
  GARANTIE_PHRASE,
  MULTIPLE_GARANTIE,
  RAPPORT_COMPLET,
} from "@/content/journee-ia-commun";
import { AU_DELA_EFFECTIF_FR, ZONE_INTERVENTION_FR } from "@/content/faits-reference";
import { JOURNEE_IA_TIER, formatTierPrice } from "@/content/pricing";

/** Le rendez-vous gratuit, UNIQUE, qui ouvre toute relation (décision de Williams, 08/11/2026). */
export interface RendezVousGratuit {
  readonly nom: "Diagnostic IA";
  readonly dureeMinutes: 45;
  readonly gratuit: true;
  readonly sansEngagement: true;
  readonly formats: readonly ["visio", "téléphone"];
}

/** La cible : les entreprises et les organisations, bornes d'effectif incluses. */
export interface CibleOffre {
  readonly libelle: "Entreprises et organisations";
  readonly effectifMin: 2;
  readonly effectifMax: 250;
  /** Au-delà de l'effectif maximal (W 09/12 soir, « Publics »). */
  readonly pourPlusGrand: typeof AU_DELA_EFFECTIF_FR;
}

/** Le déroulé de la journée, dans les locaux de l'entreprise. */
export interface DerouleJournee {
  readonly lieu: typeof ZONE_INTERVENTION_FR;
  readonly matin: "audit";
  readonly apresMidi: "formation";
  readonly heuresFormationApresMidi: 4;
  /** Heures d'audit : CGV et devis seulement, jamais affichées au public (W Q7 bis). */
  readonly heuresAuditMin: 2;
  readonly heuresAuditMax: 4;
  readonly rapportJoursOuvres: typeof DELAI_RAPPORT_JOURS_OUVRES;
  readonly planActionJours: 90;
}

export interface OffreJourneeIa {
  readonly nom: "La Journée IA";
  /** Le montant HT, LU dans `pricing.ts` : seul prix affiché au public. */
  readonly prixHtEur: number;
  readonly deroule: DerouleJournee;
  readonly cible: CibleOffre;
  readonly rendezVous: RendezVousGratuit;
  /**
   * Mention PRUDENTE de l'article 4 du règlement européen sur l'IA. Le texte dit que les
   * entreprises « prennent des mesures pour favoriser » la maîtrise de l'IA : jamais
   * « obligation de former ».
   */
  readonly mentionArticle4: string;
  /** La garantie, mot pour mot depuis `journee-ia-commun.ts` et l'art. 47.10 des CGV. */
  readonly garantie: {
    readonly phrase: string;
    readonly condition: string;
    /** Multiple du prix HT sous lequel le remboursement peut être demandé. */
    readonly multiplePrixHt: number;
    /** Délai, après la remise du rapport, pour demander par écrit (jours). */
    readonly delaiDemandeJours: number;
    /** Délai de réponse écrite d'Axion-IA (jours). */
    readonly delaiReponseJours: number;
    /** Délai du virement après acceptation (jours). */
    readonly delaiVirementJours: number;
    readonly uneFoisParEntreprise: true;
    readonly dirigeantPresentExige: true;
    readonly declarationClient: false;
    /** La déduction sur un devis de projet ne se cumule pas avec le remboursement. */
    readonly cumulAvecDeduction: false;
  };
  readonly rapport: string;
}

export const OFFRE_JOURNEE_IA: OffreJourneeIa = {
  nom: "La Journée IA",
  prixHtEur: JOURNEE_IA_TIER.priceFlat ?? Number.NaN,
  deroule: {
    lieu: ZONE_INTERVENTION_FR,
    matin: "audit",
    apresMidi: "formation",
    heuresFormationApresMidi: 4,
    heuresAuditMin: 2,
    heuresAuditMax: 4,
    rapportJoursOuvres: DELAI_RAPPORT_JOURS_OUVRES,
    planActionJours: 90,
  },
  cible: {
    libelle: "Entreprises et organisations",
    effectifMin: 2,
    effectifMax: 250,
    pourPlusGrand: AU_DELA_EFFECTIF_FR,
  },
  rendezVous: {
    nom: "Diagnostic IA",
    dureeMinutes: 45,
    gratuit: true,
    sansEngagement: true,
    formats: ["visio", "téléphone"],
  },
  mentionArticle4:
    "L’article 4 du règlement européen sur l’IA prévoit que les entreprises qui utilisent des systèmes d’IA prennent des mesures pour favoriser la maîtrise de l’IA de leur personnel.",
  garantie: {
    phrase: GARANTIE_PHRASE,
    condition: CONDITION_GARANTIE,
    multiplePrixHt: MULTIPLE_GARANTIE,
    delaiDemandeJours: DELAI_DEMANDE_REMBOURSEMENT_JOURS,
    delaiReponseJours: DELAI_REPONSE_REMBOURSEMENT_JOURS,
    delaiVirementJours: DELAI_VIREMENT_REMBOURSEMENT_JOURS,
    uneFoisParEntreprise: true,
    dirigeantPresentExige: true,
    declarationClient: false,
    cumulAvecDeduction: false,
  },
  rapport: RAPPORT_COMPLET,
} as const;

/** « 1 490 € HT » (ou « 1 490 € excl. VAT ») — formaté par `pricing.ts`, jamais écrit à la main. */
export function prixJourneeIa(locale: "fr" | "en" = "fr"): string {
  return formatTierPrice(JOURNEE_IA_TIER, locale);
}

/** « 45 minutes » */
export const DUREE_RDV = `${OFFRE_JOURNEE_IA.rendezVous.dureeMinutes} minutes`;

/** « 45 min » */
export const DUREE_RDV_COURTE = `${OFFRE_JOURNEE_IA.rendezVous.dureeMinutes} min`;

/** « de 2 à 250 salariés » */
export const EFFECTIF_CIBLE = `de ${OFFRE_JOURNEE_IA.cible.effectifMin} à ${OFFRE_JOURNEE_IA.cible.effectifMax} salariés`;

/** « Diagnostic IA · 45 minutes · gratuit et facultatif · en visio ou par téléphone · sans engagement » */
export const MICRO_TEXTE_RDV = `${OFFRE_JOURNEE_IA.rendezVous.nom} · ${DUREE_RDV} · gratuit et facultatif · en visio ou par téléphone · sans engagement`;

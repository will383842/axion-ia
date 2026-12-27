/** Les seuls chiffres des pages, lus dans `pricing.ts`. Aucun montant ne se tape ailleurs. Module pur. */
import {
  COMMISSION_FORMATION_PAR_JOURNEE_EUR,
  JOURNEE_IA_TIER,
  getCommissionById,
} from "@/content/pricing";
import { COMMISSIONS_PUBLIQUES_AFFICHEES } from "@/content/recrutement/commission-publique";

import { contrat2_13Actif } from "@/features/apporteurs-reseau/interrupteur-contrat-2-13";

import { MONTANTS_AFFICHES } from "./interrupteurs";

/** Base de l'exemple écrit à l'annexe 1 (A1.5) du contrat ; le résultat est calculé avec le taux lu. */
export const EXEMPLE_CONTRAT_BASE_EUR = 6000; // price-exempt : exemple du contrat, vérifié par un test sur `contrat-v2.ts`

export const NOMBRES_DU_TABLEAU = [1, 2, 3, 6, 10] as const;
export const NOMBRES_DU_SIMULATEUR = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

const NBSP = "\u00a0";

export function euros(montant: number): string {
  return `${montant.toLocaleString("fr-FR").replace(/[\u202f\s]/g, NBSP)}${NBSP}€`;
}

export interface ChiffresPages {
  commissionEur: number;
  tauxPourcent: number;
  prixEur: number;
  commission: string;
  taux: string;
  prix: string;
  exempleBase: string;
  exempleResultat: string;
  /** Se place entre « au plus tard » et l'encaissement ; suit la version du contrat proposée aux nouveaux apporteurs. */
  echeance: string;
  /** Faux : aucun montant, aucun tableau, aucun simulateur. */
  affiches: boolean;
}

/** Contrat 2.11, articles 4.2, 4.3 et 5.3 ; contrat 2.13, article 5.3 (un virement par mois). */
export const ECHEANCES = {
  trenteJours: "30 jours après",
  mensuelle: "le 10 du mois qui suit",
} as const;

export function chiffresPages(
  affiches: boolean = COMMISSIONS_PUBLIQUES_AFFICHEES && MONTANTS_AFFICHES,
  versementMensuel: boolean = contrat2_13Actif(),
): ChiffresPages {
  const commissionEur = COMMISSION_FORMATION_PAR_JOURNEE_EUR;
  const tauxPourcent = getCommissionById("com-integration").percent;
  const prixEur = JOURNEE_IA_TIER.priceFlat;
  if (tauxPourcent === undefined || prixEur === undefined || prixEur === null) {
    throw new Error("pricing.ts : taux d'intégration ou prix de la Journée IA introuvable");
  }
  return {
    commissionEur,
    tauxPourcent,
    prixEur,
    commission: euros(commissionEur),
    taux: `${tauxPourcent}${NBSP}%`,
    prix: euros(prixEur),
    exempleBase: euros(EXEMPLE_CONTRAT_BASE_EUR),
    exempleResultat: euros((EXEMPLE_CONTRAT_BASE_EUR * tauxPourcent) / 100),
    echeance: versementMensuel ? ECHEANCES.mensuelle : ECHEANCES.trenteJours,
    affiches,
  };
}

export function lignesTableau(c: ChiffresPages) {
  return NOMBRES_DU_TABLEAU.map((n) => ({
    nombre: n,
    calcul: `${n}${NBSP}× ${c.commission}${NBSP}HT`,
    total: `${euros(n * c.commissionEur)}${NBSP}HT`,
  }));
}

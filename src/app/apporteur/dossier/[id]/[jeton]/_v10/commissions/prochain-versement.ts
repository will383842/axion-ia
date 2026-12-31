// LE calcul du « prochain versement », lu par l'accueil ET par « Mes commissions » : les deux écrans ne
// peuvent plus dire deux montants. Module PUR : rien n'est recalculé, la vue est seulement relue.
import type {
  CommissionVue,
  EspaceCommissionsVue,
  VirementAVenirVue,
} from "@/features/apporteurs-reseau/espace-commissions-assemblage";
import { argentEnAttente } from "@/features/apporteurs-reseau/gel-affichage";

import {
  dateAffichable,
  dateLongue,
  echeancePassee,
  TEXTES_COMMISSIONS_V10 as T,
  TEXTES_VERSEMENT_AU_DIX as D,
} from "../textes-v10/commissions";
import { TEXTES_ACCUEIL_V10 } from "../textes-v10/accueil";

export interface ProchainVersement {
  /** Hors taxes ; `null` : montant en vérification. */
  htCents: number | null;
  quand: string;
}

export const virementsParEcheance = (
  vue: Pick<EspaceCommissionsVue, "virements">,
): VirementAVenirVue[] =>
  [...vue.virements].sort((a, b) => a.echeanceLe.getTime() - b.echeanceLe.getTime());

/** « Au plus tard », sauf une prime (date du règlement) ; rien de daté au-delà de la limite. */
function quandPour(v: VirementAVenirVue, maintenant: Date, auDix: boolean): string {
  if (v.prime) return T.virementPrime;
  const max = dateAffichable(v.echeanceLe, v.factureLe);
  if (max && echeancePassee(max, maintenant)) return T.sansDateDeVersement;
  return max
    ? TEXTES_ACCUEIL_V10.versementAuPlusTardLe(dateLongue(max))
    : auDix
      ? D.virementGroupe
      : T.virementGroupe;
}

/** `null` : aucun versement à annoncer (rien à venir, liste indisponible). */
export function prochainVersement(
  vue: Pick<EspaceCommissionsVue, "virements" | "versementMensuel">,
  maintenant: Date,
): ProchainVersement | null {
  const premier = virementsParEcheance(vue)[0];
  if (!premier) return null;
  // Versement mensuel allumé : le total du mois et son moment, selon le contrat.
  const mois = vue.versementMensuel?.prochain;
  if (mois) return { htCents: mois.htCents, quand: mois.quand };
  return {
    htCents: premier.montants?.htCents ?? null,
    quand: quandPour(premier, maintenant, !!vue.versementMensuel?.auDix),
  };
}

/**
 * La date en feuille de calendrier, lue de la pièce, seulement quand la phrase dit « au plus tard le … » :
 * jamais quand le total du mois est affiché, jamais pour une prime ni une date passée, et jamais pendant un
 * gel (la vue passée par `sansDatesSiGel` n'a plus de virement).
 */
export function feuilleDuVersement(
  vue: Pick<EspaceCommissionsVue, "virements" | "versementMensuel">,
  maintenant: Date,
): { jour: string; mois: string } | null {
  const v = vue.versementMensuel?.prochain ? undefined : virementsParEcheance(vue)[0];
  const max = !v || v.prime ? null : dateAffichable(v.echeanceLe, v.factureLe);
  if (!max || echeancePassee(max, maintenant)) return null;
  const [jour = "", ...reste] = dateLongue(max).split(" ");
  return { jour, mois: reste.join(" ") };
}

/**
 * Commissions dues sans facture encore faite (état « due » de « Mes commissions »), hors taxes : les
 * montants enregistrés, tels que lus. `null` : aucune.
 */
export function duEnPreparation(
  vue: Pick<EspaceCommissionsVue, "entreprises" | "horsEntreprise">,
): number | null {
  const dues = [...vue.entreprises.flatMap((e) => e.commissions), ...vue.horsEntreprise].filter(
    (c) => c.etat === "due" && c.montantCents !== null,
  );
  return dues.length === 0 ? null : dues.reduce((n, c) => n + (c.montantCents ?? 0), 0);
}

export { argentEnAttente };

const originales = new WeakMap<CommissionVue, CommissionVue>();

/** La ligne telle que lue : l'origine et la prime (lot 5-E8) se retrouvent par l'objet de la vue. */
export const commissionLue = (c: CommissionVue): CommissionVue => originales.get(c) ?? c;

/**
 * Virements gelés (changement de compte), ou gel illisible : plus aucune date de versement ni virement annoncé. Les
 * commissions restent. Sans gel, la vue est rendue telle quelle.
 */
export function sansDatesSiGel(vue: EspaceCommissionsVue): EspaceCommissionsVue {
  if (!vue.virementsGeles && !vue.gelIllisible) return vue;
  const sans = (c: CommissionVue): CommissionVue => {
    if (c.etat === "versee") return c;
    const copie: CommissionVue = {
      ...c,
      versementSansDate: true,
      ...(c.verification?.phase === "en_cours"
        ? { verification: { phase: "en_cours" as const, avantLe: null } }
        : {}),
    };
    originales.set(copie, c);
    return copie;
  };
  return {
    ...vue,
    ...(vue.versementMensuel
      ? { versementMensuel: { auDix: vue.versementMensuel.auDix, resume: [], prochain: null } }
      : {}),
    virements: [],
    entreprises: vue.entreprises.map((e) => ({ ...e, commissions: e.commissions.map(sans) })),
    horsEntreprise: vue.horsEntreprise.map(sans),
  };
}

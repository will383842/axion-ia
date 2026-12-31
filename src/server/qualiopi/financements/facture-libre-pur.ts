/**
 * Hub facturation — logique métier PURE (aucun import runtime lourd : testable
 * sans DB, sans react-pdf, sans next). Consommée par facture-libre.ts.
 *
 * Règle TVA centrale : l'exonération 261-4-4° CGI ne couvre QUE la formation
 * professionnelle continue. En régime `exoneration_261`, les lignes d'une
 * activité hors champ (un_a_un/audit/implementation/site_web) sont taxées au
 * taux standard, sauf taux explicite par ligne. `franchise_293b` et
 * `assujetti` s'appliquent au niveau de l'entité (aucun forçage par activité).
 */

import type { ActiviteFacturation } from "../../../../prisma/generated/client";
import {
  clampTauxLigneCreation,
  computeTotauxFacture,
  htLigneCents,
} from "@/server/qualiopi/legal/tva";
import { activitesDansPerimetreQualiopi } from "@/server/qualiopi/perimetre";
import { eurosFr } from "@/server/qualiopi/financements/euros-fr";
import type { RegimeTva } from "@/server/qualiopi/legal/tva";
import type { LigneFacture } from "@/server/qualiopi/documents/templates/facture";

/**
 * Activités couvertes par l'exonération 261-4-4° (formation pro continue).
 *
 * 🔴 DÉRIVÉE du périmètre Qualiopi (`perimetre.ts`) depuis le 2026-08-10 — ne
 * plus JAMAIS redéclarer une liste en dur ici. L'ancienne liste littérale
 * `["formation", "un_a_un"]` était restée sur la doctrine AFEST abandonnée le
 * 2026-07-17 : en régime `exoneration_261`, un devis, une facture libre ou un
 * plan récurrent 1-to-1 serait sorti exonéré de TVA — avec la mention
 * « Prestations de formation professionnelle continue » imprimée sur le PDF —
 * pour une prestation de CONSEIL. Exonération ⇔ périmètre formation : une
 * seule table de vérité.
 */
export const ACTIVITES_EXONERABLES: ReadonlyArray<ActiviteFacturation> =
  activitesDansPerimetreQualiopi();

/** Libellés d'affichage des activités (PDF, admin). */
export const ACTIVITE_LABELS: Record<ActiviteFacturation, string> = {
  formation: "Formation",
  un_a_un: "Accompagnement individuel (1-to-1)",
  audit: "Audit IA",
  implementation: "Implémentation IA",
  site_web: "Site web augmenté",
};

/**
 * Applique la règle « exonération = formation uniquement » : en régime
 * `exoneration_261`, une activité hors champ voit ses lignes sans taux
 * explicite taxées au taux standard.
 */
export function normaliserLignesPourActivite(
  lignes: LigneFacture[],
  activite: ActiviteFacturation,
  regimeTva: RegimeTva,
  tauxStandard: number,
): LigneFacture[] {
  // 🔴 VERROU TVA (ADR 0050) — la moitié DISCRÈTE, et la plus dangereuse.
  //
  // Le régime est visible : config, écran, audit. Un `tauxTvaPercent: 0` posé
  // sur une ligne ne l'est pas — et c'est une SAISIE UTILISATEUR
  // (`FactureLibreForm`, champ « TVA % » par ligne). Il court-circuitait le
  // régime, le défaut et toute lecture d'écran : une exonération de fait, ligne
  // par ligne, que rien ne montrait.
  //
  // ⚠️ Le clamp est ICI, au moment où l'on CRÉE les lignes, et pas dans
  // `tauxTvaLigne` : cette dernière sert aussi à re-rendre une facture déjà
  // émise, et l'y verrouiller falsifierait une pièce opposable.
  //
  // Il ne borne que vers le BAS : un taux supérieur au standard passe. Le verrou
  // existe pour ne jamais SOUS-facturer la TVA, pas pour figer un taux.
  const bornees = lignes.map((l) =>
    l.tauxTvaPercent === undefined
      ? l
      : { ...l, tauxTvaPercent: clampTauxLigneCreation(l.tauxTvaPercent, tauxStandard) },
  );

  if (regimeTva !== "exoneration_261") return bornees;
  if (ACTIVITES_EXONERABLES.includes(activite)) return bornees;
  return bornees.map((l) =>
    l.tauxTvaPercent === undefined ? { ...l, tauxTvaPercent: tauxStandard } : l,
  );
}

/**
 * Construit les lignes d'un avoir : négation intégrale des lignes d'origine,
 * ou ligne unique partielle (HT) si `montantPartielHtCents` est fourni.
 * Les taux de TVA d'origine sont conservés (l'avoir rectifie la même TVA).
 */
export function construireLignesAvoir(
  lignesOrigine: LigneFacture[],
  montantPartielHtCents: number | undefined,
  motif: string,
  tauxUniformePercent?: number,
): LigneFacture[] {
  if (montantPartielHtCents === undefined) {
    return lignesOrigine.map((l) => ({
      ...l,
      designation: `Avoir — ${l.designation}`,
      prixUnitaireHtCents: -l.prixUnitaireHtCents,
    }));
  }
  return [
    {
      designation: `Avoir partiel — ${motif}`,
      quantite: 1,
      prixUnitaireHtCents: -Math.abs(montantPartielHtCents),
      ...(tauxUniformePercent !== undefined ? { tauxTvaPercent: tauxUniformePercent } : {}),
    },
  ];
}

/**
 * Avance une date de N mois en conservant le jour (clampé à la fin du mois
 * cible : 31 janv. + 1 mois → 28/29 févr., jamais de dérive vers mars).
 * Utilisé par les plans récurrents (Phase 5).
 */
export function calculerProchaineGeneration(
  depuis: Date,
  periodiciteMois: number,
  jourAncre?: number | null,
): Date {
  const d = new Date(depuis);
  // 🔴 Jour d'ANCRAGE : sans lui, 31 janv. → 28 févr. → 28 mars → … le jour dérive à la baisse
  // après le premier mois court. Avec l'ancre posée à la création du plan, on retombe au 31 mars.
  const jour = Math.max(d.getUTCDate(), jourAncre ?? 0);
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + periodiciteMois);
  const dernierJourDuMois = new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0),
  ).getUTCDate();
  d.setUTCDate(Math.min(jour, dernierJourDuMois));
  return d;
}

/**
 * Une date de départ strictement antérieure au jour courant (UTC) est refusée : le cron
 * génèrerait aussitôt un brouillon de rattrapage pour une période qui n'a pas lieu d'être.
 */
export function dateDepartDansLePasse(depart: Date, maintenant: Date = new Date()): boolean {
  const debutDuJour = Date.UTC(
    maintenant.getUTCFullYear(),
    maintenant.getUTCMonth(),
    maintenant.getUTCDate(),
  );
  return depart.getTime() < debutDuJour;
}

/** Statut d'encaissement d'une facture d'après le total encaissé (centimes). */
export function calculerStatutEncaissement(
  montantDuCents: number,
  totalEncaisseCents: number,
): "emise" | "partiellement_payee" | "payee" {
  if (totalEncaisseCents <= 0) return "emise";
  if (totalEncaisseCents >= montantDuCents) return "payee";
  return "partiellement_payee";
}

/**
 * Date à laquelle une facture a été SOLDÉE : paiements triés par date, première date où le
 * cumul atteint le dû. `null` si les paiements DATÉS n'y suffisent pas. L'ordre de saisie ne
 * compte pas ; un paiement sans date ne peut rien dater.
 */
export function dateDeSolde(
  paiements: ReadonlyArray<{ paidAt: Date | null; amountCents: number }>,
  duCents: number,
): Date | null {
  const dates = paiements
    .filter((p): p is { paidAt: Date; amountCents: number } => p.paidAt !== null)
    .sort((a, b) => a.paidAt.getTime() - b.paidAt.getTime());
  let cumul = 0;
  for (const p of dates) {
    cumul += p.amountCents;
    if (cumul >= duCents) return p.paidAt;
  }
  return null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Facturation d'un devis : acompte / solde / totalité (planificateur PUR)
// ─────────────────────────────────────────────────────────────────────────────

/** Résumé d'une facture déjà émise sur un devis (pour le calcul du solde). */
export interface FactureLieeResume {
  numero: string;
  montantHtCents: number;
  /** Taux de TVA effectivement FACTURÉ (dérivé de montantTva/montantHt). */
  tauxEffectifPercent: number;
  /** Libellé de la déduction sur le solde. Absent = « Acompte déjà facturé ». */
  libelle?: string;
}

export type PlanFacturationDevis =
  { ok: true; lignes: LigneFacture[]; estAcompte: boolean } | { ok: false; erreur: string };

/** Désignation de la ligne unique d'un acompte ; `estAcompteDeDevis` la relit. */
const designationAcompte = (percent: number, devisNumero: string): string =>
  `Acompte de ${percent} % — devis ${devisNumero}`;

/**
 * La facture en base est-elle un ACOMPTE de ce devis ? Aucune colonne ne le dit : on reconnaît la
 * ligne unique que `planifierFacturationDevis` écrit, au caractère près. Au moindre doute : non.
 */
export function estAcompteDeDevis(
  lignes: ReadonlyArray<{ designation: string }>,
  devisNumero: string | undefined,
): boolean {
  const [ligne, ...autres] = lignes;
  if (ligne === undefined || autres.length > 0 || devisNumero === undefined) return false;
  const percent = /^Acompte de (\d+(?:\.\d+)?) % /.exec(ligne.designation)?.[1];
  if (percent === undefined) return false;
  return ligne.designation === designationAcompte(Number(percent), devisNumero);
}

/**
 * Décide des LIGNES de la prochaine facture d'un devis (règle fiscale : la
 * facture d'acompte est un document séparé émis à la commande ; la facture de
 * solde reprend les lignes du devis et DÉDUIT les acomptes déjà facturés, au
 * taux auquel ils ont été facturés).
 *
 * - `acomptePercent` fourni → facture d'ACOMPTE (ligne unique). Refusée sur un
 *   devis multi-taux (taux ambigu — même garde que les avoirs partiels M6) ou
 *   si elle dépasserait le restant à facturer.
 * - Sans `acomptePercent` → SOLDE : lignes du devis + une ligne négative par
 *   acompte facturé. Refusé si le devis est déjà entièrement facturé.
 *
 * Les taux explicites du devis sont conservés ; une ligne sans taux reste sans
 * taux (la normalisation par activité s'applique en aval, à l'émission).
 */
export function planifierFacturationDevis(input: {
  lignesDevis: LigneFacture[];
  facturesLiees: FactureLieeResume[];
  devisNumero: string;
  acomptePercent?: number;
  /**
   * Devis à formules : montant HT de l'acompte IMPOSÉ par l'échéancier du devis
   * (`echeancierPhases`, floor + dernier palier au reste). Absent = `round(total × % / 100)`,
   * comportement historique INCHANGÉ. Sans cela, l'acompte facturé pourrait différer d'un
   * centime du palier imprimé sur le devis.
   */
  montantAcompteHtCents?: number;
}): PlanFacturationDevis {
  const totalDevisHtCents = input.lignesDevis.reduce((acc, l) => acc + htLigneCents(l), 0);
  if (totalDevisHtCents <= 0) {
    return { ok: false, erreur: "Devis sans montant facturable." };
  }
  const dejaFactureHtCents = input.facturesLiees.reduce((acc, f) => acc + f.montantHtCents, 0);
  const restantHtCents = totalDevisHtCents - dejaFactureHtCents;

  // Taux explicites du devis : uniformité requise pour un acompte.
  const tauxExplicites = new Set(input.lignesDevis.map((l) => l.tauxTvaPercent));
  const tauxUniforme = tauxExplicites.size === 1 ? [...tauxExplicites][0] : undefined;

  if (input.acomptePercent !== undefined) {
    if (tauxExplicites.size > 1) {
      return {
        ok: false,
        erreur:
          "Acompte impossible sur un devis multi-taux (le taux de l'acompte serait ambigu) — facturer la totalité, ou scinder le devis.",
      };
    }
    const montantAcompteHtCents =
      input.montantAcompteHtCents ?? Math.round((totalDevisHtCents * input.acomptePercent) / 100);
    if (montantAcompteHtCents <= 0) {
      return { ok: false, erreur: "Montant d'acompte nul." };
    }
    if (montantAcompteHtCents > restantHtCents) {
      return {
        ok: false,
        erreur: `Acompte de ${input.acomptePercent} % (${eurosFr(montantAcompteHtCents)} HT) supérieur au restant à facturer (${eurosFr(restantHtCents)} HT).`,
      };
    }
    return {
      ok: true,
      estAcompte: true,
      lignes: [
        {
          designation: designationAcompte(input.acomptePercent, input.devisNumero),
          quantite: 1,
          prixUnitaireHtCents: montantAcompteHtCents,
          ...(tauxUniforme !== undefined ? { tauxTvaPercent: tauxUniforme } : {}),
        },
      ],
    };
  }

  // Solde / totalité.
  if (restantHtCents <= 0) {
    return {
      ok: false,
      erreur: "Devis déjà entièrement facturé (émettre un avoir pour rectifier).",
    };
  }
  const deductions: LigneFacture[] = input.facturesLiees.map((f) => ({
    designation: f.libelle ?? `Acompte déjà facturé — facture ${f.numero}`,
    quantite: 1,
    prixUnitaireHtCents: -f.montantHtCents,
    // Déduit au taux FACTURÉ à l'époque (le régime a pu changer entre-temps).
    tauxTvaPercent: f.tauxEffectifPercent,
  }));
  return { ok: true, estAcompte: false, lignes: [...input.lignesDevis, ...deductions] };
}

/**
 * HT d'un avoir pour rendre EXACTEMENT `ttcCents` (centimes, > 0) — garantie Journée IA : le montant
 * remboursé au client est un TTC. On ne divise pas à la main : on essaie les HT voisins de
 * TTC/(1+taux) et on retient celui dont les totaux de l'avoir (même `computeTotauxFacture` que
 * l'émission) valent exactement -TTC. Un TTC inatteignable au taux (ex. 0,03 € à 20 %) est refusé
 * avec les deux montants voisins, jamais arrondi en silence.
 */
export function htPourTtcAvoir(
  ttcCents: number,
  regime: RegimeTva,
  tauxLigneEffectifPercent: number,
  tauxStandard: number,
): { ok: true; htCents: number } | { ok: false; message: string } {
  if (!Number.isInteger(ttcCents) || ttcCents <= 0)
    return { ok: false, message: "Montant TTC invalide." };
  const h0 = Math.round((ttcCents * 100) / (100 + tauxLigneEffectifPercent));
  for (const h of [h0, h0 - 1, h0 + 1]) {
    if (h <= 0) continue;
    const t = computeTotauxFacture(
      construireLignesAvoir([], h, "", tauxLigneEffectifPercent),
      regime,
      tauxStandard,
    );
    if (t.totalTtcCents === -ttcCents) return { ok: true, htCents: h };
  }
  const euros = (c: number) => (c / 100).toFixed(2).replace(".", ",");
  return {
    ok: false,
    message: `Montant TTC impossible au taux de ${tauxLigneEffectifPercent} % : saisir ${euros(ttcCents - 1)} € ou ${euros(ttcCents + 1)} €.`,
  };
}

/** Taux essayés après le taux standard pour retrouver celui d'une facture sans lignes. */
const TAUX_TVA_CONNUS = [20, 10, 5.5, 2.1] as const;

/**
 * Taux de TVA d'une facture SANS lignes (reprise d'historique : seuls HT et TVA sont connus).
 * Premier taux (le standard d'abord) dont la TVA arrondie est à 1 centime au plus de la TVA
 * facturée. TVA à zéro : 0 hors régime `assujetti`, refus sinon (TVA non renseignée).
 */
export function tauxDeFactureSansLignes(
  montantHtCents: number,
  montantTvaCents: number,
  regime: RegimeTva,
  tauxStandard: number,
): { ok: true; tauxPercent: number } | { ok: false; message: string } {
  if (montantTvaCents === 0) {
    if (regime !== "assujetti") return { ok: true, tauxPercent: 0 };
    return {
      ok: false,
      message:
        "Avoir impossible : la TVA n'est pas renseignée sur la facture d'origine (reprise d'historique).",
    };
  }
  const tauxPercent = [tauxStandard, ...TAUX_TVA_CONNUS].find(
    (t) => Math.abs(Math.round((montantHtCents * t) / 100) - montantTvaCents) <= 1,
  );
  if (tauxPercent !== undefined) return { ok: true, tauxPercent };
  return {
    ok: false,
    message:
      "Avoir impossible : taux de TVA non déterminable à partir de la facture d'origine (sans lignes).",
  };
}

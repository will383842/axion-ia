/**
 * Qualiopi — une facture est-elle encore VIVANTE ? Module PUR.
 *
 * Vivante = elle réclame encore quelque chose, ou s'apprête à le faire : ni
 * annulée, ni entièrement rectifiée par ses avoirs non annulés. Un BROUILLON est
 * vivant — il est déjà « la facture de cette prestation », à émettre.
 *
 * 🔑 Une seule définition, lue par trois consommateurs qui doivent répondre la
 * même chose (2026-09-15, relecture A09 de la PR 1097) :
 *   - le point d'émission (`facture-formation-emission.ts`), qui refuse une
 *     seconde facture vivante pour la même prestation — bouton ET automate ;
 *   - la décision de l'automate (`facture-auto-regles.ts`) ;
 *   - l'alerte `session_realisee_non_facturee`, qui ne voyait pas qu'une facture
 *     entièrement annulée par avoir laisse la session NON facturée.
 */

export interface FactureVivanteInput {
  statut: string;
  /** HT de la facture d'origine (positif). Absent = inconnu. */
  montantHtCents?: number | null;
  /** Avoirs émis sur cette facture (montants négatifs en base). Absent = aucun. */
  avoirs?: ReadonlyArray<{ statut: string; montantHtCents: number }> | null;
}

export function factureVivante(f: FactureVivanteInput): boolean {
  if (f.statut === "annulee") return false;
  const avoirs = (f.avoirs ?? []).filter((a) => a.statut !== "annulee");
  // ⚠️ Sans avoir, rien à comparer : un appelant qui ne sélectionne ni les
  // avoirs ni le montant garde le comportement « émise = vivante ».
  if (avoirs.length === 0) return true;
  const rectifie = avoirs.reduce((somme, a) => somme + Math.abs(a.montantHtCents), 0);
  return typeof f.montantHtCents === "number" ? rectifie < f.montantHtCents : true;
}

export interface FactureEteinteInput {
  statut?: string;
  montantHtCents: number;
  avoirs?: ReadonlyArray<{
    statut: string;
    montantHtCents: number;
    gesteCommercial?: boolean | null;
  }> | null;
  payments?: ReadonlyArray<{ status: string }> | null;
}

/**
 * Facture NON payée et entièrement annulée par ses avoirs : elle ne compte plus
 * comme « déjà facturée » sur son devis (le solde peut être refait).
 *
 * Prudente par construction : un champ absent, un encaissement réussi (même
 * partiel), un reste d'un seul centime ou un avoir qui ne rectifie rien
 * (annulé, brouillon, geste commercial) donnent `false`.
 */
export function factureEteinteSansPaiement(f: FactureEteinteInput): boolean {
  if (f.statut === undefined || f.statut === "payee" || f.statut === "annulee") return false;
  if (!f.avoirs || !f.payments) return false;
  if (f.payments.some((p) => p.status === "succeeded")) return false;
  const actifs = f.avoirs.filter(
    (a) => a.statut !== "annulee" && a.statut !== "brouillon" && a.gesteCommercial !== true,
  );
  if (actifs.length === 0) return false;
  return f.montantHtCents + actifs.reduce((somme, a) => somme + a.montantHtCents, 0) <= 0;
}

/** Lecture des factures d'un devis, partagée par l'action et la page du devis. */
export const SELECT_FACTURE_LIEE_DEVIS = {
  id: true,
  numero: true,
  montantHtCents: true,
  montantTvaCents: true,
  statut: true,
  avoirs: { select: { statut: true, montantHtCents: true, gesteCommercial: true } },
  payments: { select: { status: true } },
} as const;

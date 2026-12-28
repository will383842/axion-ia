/**
 * Qualiopi — une facture est-elle encore VIVANTE ? Module PUR.
 *
 * Vivante = elle réclame encore quelque chose, ou s'apprête à le faire : ni
 * annulée, ni entièrement rectifiée par ses avoirs non annulés. Un BROUILLON est
 * vivant — il est déjà « la facture de cette prestation », à émettre.
 *
 * Un avoir de geste commercial (`gesteCommercial`) rend de l'argent sans annuler la vente : seul, il
 * n'éteint rien. Dès qu'un avoir d'annulation existe, il compte dans la somme : le plafond d'un avoir
 * déduit les gestes déjà accordés, donc l'annulation du reste ne peut jamais atteindre seule le
 * montant d'origine.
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
  avoirs?: ReadonlyArray<{
    statut: string;
    montantHtCents: number;
    gesteCommercial?: boolean | null;
  }> | null;
}

export function factureVivante(f: FactureVivanteInput): boolean {
  if (f.statut === "annulee") return false;
  const avoirs = (f.avoirs ?? []).filter((a) => a.statut !== "annulee");
  // ⚠️ Sans avoir d'annulation, rien à comparer : un appelant qui ne sélectionne
  // ni les avoirs ni le montant garde le comportement « émise = vivante ».
  if (avoirs.every((a) => a.gesteCommercial === true)) return true;
  const rectifie = avoirs.reduce((somme, a) => somme + Math.abs(a.montantHtCents), 0);
  return typeof f.montantHtCents === "number" ? rectifie < f.montantHtCents : true;
}

/**
 * HT encore facturé : le montant d'origine moins ses avoirs d'annulation non annulés. Un geste
 * commercial rend de l'argent sans annuler la vente : il ne libère aucun montant à refacturer.
 */
export function htFactureNetCents(
  f: Pick<FactureVivanteInput, "avoirs"> & { montantHtCents: number },
): number {
  return (f.avoirs ?? [])
    .filter((a) => a.statut !== "annulee" && a.gesteCommercial !== true)
    .reduce((reste, a) => reste - Math.abs(a.montantHtCents), f.montantHtCents);
}

/** De l'argent a été reçu : statut `payee`, ou encaissement réussi. Encaissements non lus : oui. */
export function factureEncaissee(f: {
  statut?: string;
  payments?: ReadonlyArray<{ status: string }> | null;
}): boolean {
  return f.statut === "payee" || !f.payments || f.payments.some((p) => p.status === "succeeded");
}

/**
 * HT qui compte comme déjà facturé sur le devis. Facture encaissée, même en partie : le brut, quel que
 * soit l'avoir. L'avoir rembourse alors une somme reçue : elle ne redevient jamais facturable, et le
 * plafond d'acompte d'un particulier vise les sommes reçues. Sans encaissement : le net des avoirs
 * d'annulation (le brut si rien n'en reste : `factureEteinteSansPaiement` écarte déjà ces factures).
 */
export function htCompteSurDevisCents(
  f: Parameters<typeof htFactureNetCents>[0] & Parameters<typeof factureEncaissee>[0],
): number {
  if (factureEncaissee(f)) return f.montantHtCents;
  const net = htFactureNetCents(f);
  return net > 0 ? net : f.montantHtCents;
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

/** TTC d'une pièce ; non renseigné (pièces anciennes) : HT + TVA. */
export function ttcCents(piece: {
  montantTtcCents?: number | null;
  montantHtCents: number;
  montantTvaCents?: number | null;
}): number {
  return piece.montantTtcCents ?? piece.montantHtCents + (piece.montantTvaCents ?? 0);
}

type Montants = Parameters<typeof ttcCents>[0];

/**
 * Éteinte par avoir : au moins un avoir non annulé ET TTC net OU HT net nul. Elle n'attend plus
 * aucun encaissement. La TVA est arrondie pièce par pièce : des avoirs qui annulent tout le HT
 * peuvent laisser 1 centime de TTC.
 */
export function factureEteinteParAvoir(
  f: Montants & { avoirs: ReadonlyArray<Montants & { statut?: string }> },
): boolean {
  const avoirs = f.avoirs.filter((a) => a.statut !== "annulee");
  if (avoirs.length === 0) return false;
  const ttcNet = avoirs.reduce((somme, a) => somme + ttcCents(a), ttcCents(f));
  const htNet = avoirs.reduce((somme, a) => somme + a.montantHtCents, f.montantHtCents);
  return ttcNet <= 0 || htNet <= 0;
}

/**
 * Reste à réclamer : TTC + avoirs non annulés (négatifs) − encaissements réussis ;
 * 0 pour une facture éteinte par avoir. Une facture ouverte n'est « à réclamer » que
 * s'il est strictement positif. Un paiement sans `status` est supposé déjà filtré.
 */
export function resteReclamableCents(
  f: Parameters<typeof factureEteinteParAvoir>[0] & {
    payments: ReadonlyArray<{ amountCents: number; status?: string }>;
  },
): number {
  if (factureEteinteParAvoir(f)) return 0;
  const encaisse = f.payments
    .filter((p) => p.status === undefined || p.status === "succeeded")
    .reduce((acc, p) => acc + p.amountCents, 0);
  return (
    f.avoirs
      .filter((a) => a.statut !== "annulee")
      .reduce((acc, a) => acc + ttcCents(a), ttcCents(f)) - encaisse
  );
}

/**
 * HT que la facture engage encore envers son payeur : le net des avoirs d'annulation, plus la part de
 * ces avoirs qui REMBOURSE une somme encaissée. Facture de 1 000 € : 600 € reçus puis avoir de 400 €,
 * elle engage 600 € ; 1 000 € reçus puis avoir de 100 €, elle engage toujours 1 000 €. Le remboursé se
 * lit en TTC (ce qui a été reçu au-delà de ce qui reste dû), puis se ramène en HT au prorata ; 1 centime
 * d'écart par avoir vient de l'arrondi de TVA. Un geste commercial postérieur au dernier avoir
 * d'annulation rend de l'argent sans rien annuler : il ne compte pas dans ce qui restait dû. Facture
 * `payee` sans encaissement lu : reçue en entier.
 */
export function htEngageCents(
  f: Montants &
    Omit<Parameters<typeof htFactureNetCents>[0], "avoirs" | "payments"> & {
      statut?: string;
      avoirs?: ReadonlyArray<
        Montants & { statut: string; gesteCommercial?: boolean | null; createdAt?: Date }
      > | null;
      payments?: ReadonlyArray<{ status: string; amountCents: number }> | null;
    },
): number {
  const net = htFactureNetCents(f);
  const ttc = ttcCents(f);
  if (net >= f.montantHtCents || ttc <= 0 || !f.payments) return net;
  const recus = f.payments.filter((p) => p.status === "succeeded");
  if (recus.length === 0) return f.statut === "payee" ? f.montantHtCents : net;
  const emis = (f.avoirs ?? []).filter((a) => a.statut !== "annulee");
  const annulations = emis.filter((a) => !a.gesteCommercial);
  const derniere = Math.max(...annulations.map((a) => a.createdAt?.getTime() ?? Infinity));
  const du = emis
    .filter((a) => !a.gesteCommercial || (a.createdAt?.getTime() ?? 0) <= derniere)
    .reduce((reste, a) => reste - Math.abs(ttcCents(a)), ttc);
  const rembourse = recus.reduce((somme, p) => somme + p.amountCents, 0) - du;
  const arrondi = annulations.length;
  if (rembourse <= arrondi) return net;
  const engage = net + Math.round((rembourse * f.montantHtCents) / ttc);
  return engage >= f.montantHtCents - arrondi ? f.montantHtCents : engage;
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

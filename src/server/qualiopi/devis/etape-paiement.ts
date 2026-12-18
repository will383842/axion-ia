/**
 * Étape de paiement d'un devis accepté — fonction PURE.
 *
 * CGV 6.2 inchangées (le devis se contresigne normalement) ; CGV 6.5 : aucun
 * travail avant réception de l'acompte. La confirmation de date et le
 * démarrage de l'intervention sont donc bloqués tant que l'étape n'est pas
 * `reserve` (ou `sans_acompte`).
 *
 * Une facture d'acompte = facture liée au devis, non annulée, dont le libellé
 * commence par « Acompte » (même règle que `facture-libre-pur.ts`).
 *
 * Aucun champ `acompte_pct` n'existe sur `Devis` (seul `Client.tauxAcomptePct`
 * existe, et il n'est pas porté par le devis). Règle documentée : sans
 * information explicite (`acomptePrevu` absent), un devis accepté sans facture
 * d'acompte est `acompte_a_facturer` — on bloque par prudence. Un appelant qui
 * SAIT qu'aucun acompte n'est dû passe `acomptePrevu: false` → `sans_acompte`.
 */

export type EtapePaiementDevis =
  "sans_acompte" | "acompte_a_facturer" | "acompte_attendu" | "reserve";

export interface DevisPourPaiement {
  /** `false` = aucun acompte prévu. Absent = acompte présumé dû. */
  acomptePrevu?: boolean;
}

export interface FacturePourPaiement {
  libelle: string;
  statut: string;
}

export function estFactureAcompte(f: FacturePourPaiement): boolean {
  return f.statut !== "annulee" && f.libelle.trim().startsWith("Acompte");
}

export function etapePaiementDevis(
  devis: DevisPourPaiement,
  factures: readonly FacturePourPaiement[],
): EtapePaiementDevis {
  const acomptes = factures.filter(estFactureAcompte);
  if (acomptes.some((f) => f.statut === "payee")) return "reserve";
  if (acomptes.length > 0) return "acompte_attendu";
  if (devis.acomptePrevu === false) return "sans_acompte";
  return "acompte_a_facturer";
}

export function livraisonAutorisee(etape: EtapePaiementDevis): boolean {
  return etape === "reserve" || etape === "sans_acompte";
}

export const MESSAGE_ATTENTE_ACOMPTE = "En attente du virement d'acompte";

export const LIBELLE_ETAPE_PAIEMENT: Record<EtapePaiementDevis, string> = {
  sans_acompte: "Aucun acompte prévu",
  acompte_a_facturer: "Acompte à facturer",
  acompte_attendu: "Acompte facturé — virement attendu",
  reserve: "Acompte reçu — date réservée",
};

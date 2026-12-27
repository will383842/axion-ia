/**
 * Encaissement client rejeté (3-G3) : ce que lisent plusieurs modules. PUR (aucun import), pour
 * ne créer aucun cycle entre `facturation`, `litige` et `avoir-client`.
 */

/** Début du `litigeMotif` posé quand la banque a annulé l'encaissement du client. */
export const PREFIXE_MOTIF_ENCAISSEMENT_REJETE = "[encaissement rejeté]";

export function suspenduePourRejet(l: { litigeMotif?: string | null }): boolean {
  return (l.litigeMotif ?? "").startsWith(PREFIXE_MOTIF_ENCAISSEMENT_REJETE);
}

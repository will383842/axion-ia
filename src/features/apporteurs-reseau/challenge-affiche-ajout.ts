/**
 * Challenges d'apporteurs — fiche B6 : les cartes « propres » d'un challenge DÉJÀ publié, posées
 * après coup. Module pur (ni base, ni horloge) : les conditions et le contrôle contre le règlement.
 *
 * Le geste ne touche NI au règlement NI à son empreinte SHA-256 : les cartes ajoutées sont marquées
 * `horsEmpreinte` (voir `afficheCanonique`). Il se pose une seule fois.
 */
import { validerAffiche, type Affiche } from "./challenge-affiche-cartes";
import type { CodeErreur } from "./challenge-messages";

/**
 * Un challenge publié AVANT cette date n'a pas pu cocher de cartes à la publication : seul lui peut
 * en recevoir après coup. Écrite en constante (aucune migration).
 */
export const DATE_FONCTION_CARTES = "2026-12-07T00:00:00.000Z";

/**
 * Les cartes que le geste ajoute : le délai de virement du calendrier (« Sous 30 jours »), compté
 * depuis le paiement de la Journée qui atteint le seuil, comme l'article 5 du règlement.
 */
export const CARTES_AJOUT_B6: Affiche = {
  cartes: [{ cle: "virement", params: { jours: 30, repere: "seuil" } }],
};

export type ResultatAjout = { ok: true; valeur: Affiche } | { ok: false; code: CodeErreur };

export function verifierAjoutCartes(c: {
  statut: string;
  publieAt: Date | null;
  /** Colonne `affiche` telle que lue en base. */
  afficheBrute: unknown;
  reglement: string;
}): ResultatAjout {
  if (c.statut !== "publie" || c.publieAt == null) return { ok: false, code: "cartes_pas_publie" };
  if (new Date(c.publieAt).getTime() >= Date.parse(DATE_FONCTION_CARTES))
    return { ok: false, code: "cartes_trop_recent" };
  const brute = c.afficheBrute as { cartes?: unknown } | null;
  if (
    brute !== null &&
    brute !== undefined &&
    Array.isArray(brute.cartes) &&
    brute.cartes.length > 0
  )
    return { ok: false, code: "cartes_deja" };
  // Même contrôle que le règlement à la publication : chaque carte retrouve son motif.
  const r = validerAffiche(CARTES_AJOUT_B6, c.reglement);
  if (!r.ok || !r.valeur) return { ok: false, code: "cartes_reglement" };
  return { ok: true, valeur: r.valeur };
}

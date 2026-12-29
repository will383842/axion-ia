// Où en est la vente d'une entreprise déclarée, lue de ce qui est ENREGISTRÉ (état, rendez-vous, commissions).
// Calculée côté serveur : l'écran ne fait que la placer. « Signée » n'existe pas ici : aucune donnée ne relie une
// commande signée à une déclaration avant la facture réglée.
import type { EtatDeclaration } from "./declaration-libelles";

export const ETAPES_VENTE = ["declaree", "rendez_vous", "payee", "versee"] as const;
export type EtapeVente = (typeof ETAPES_VENTE)[number];

/** Une commission « à venir » : la facture est réglée, rien n'est encore versé. */
const A_VENIR = new Set(["a_qualifier", "due", "en_attente_vigilance"]);
const OUVERTS = new Set<EtatDeclaration>([
  "a_l_etude",
  "sans_reponse",
  "reservee",
  "confirmee",
  "validee",
]);

/**
 * `null` : l'entreprise n'est pas sur le chemin (expirée, terminée sans versement, en attente, non disponible).
 * Commission suspendue (contestation, paiement du client rejeté) : elle ne prouve plus le paiement. Close à 0 € :
 * le client a payé, rien n'est versé. « Confirmée » seule ne prouve pas un rendez-vous (réponse de l'entreprise, anciens contrats) : « Déclarée ».
 */
export function etapeDeVente(
  etat: EtatDeclaration,
  rendezVous: boolean,
  commissions: ReadonlyArray<{ statut: string; montantCents?: number | null; suspendue?: true }>,
): EtapeVente | null {
  if (commissions.some((c) => A_VENIR.has(c.statut) && !c.suspendue)) return "payee";
  const versees = commissions.filter((c) => c.statut === "versee");
  if (versees.length > 0) return versees.some((c) => c.montantCents !== 0) ? "versee" : "payee";
  if (!OUVERTS.has(etat)) return null;
  return rendezVous || etat === "validee" ? "rendez_vous" : "declaree";
}
